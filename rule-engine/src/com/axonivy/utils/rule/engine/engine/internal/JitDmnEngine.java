package com.axonivy.utils.rule.engine.engine.internal;

import java.io.StringReader;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;
import java.util.stream.Collectors;

import org.kie.dmn.api.core.DMNMessage;
import org.kie.dmn.api.core.DMNModel;
import org.kie.dmn.api.core.DMNRuntime;
import org.kie.dmn.core.compiler.profiles.ExtendedDMNProfile;
import org.kie.dmn.core.internal.utils.DMNRuntimeBuilder;
import org.kie.dmn.core.internal.utils.DynamicDMNContextBuilder;
import org.kie.dmn.validation.DMNValidator;
import org.kie.dmn.validation.DMNValidator.Validation;
import org.kie.dmn.validation.DMNValidatorFactory;
import org.kie.internal.io.ResourceFactory;

import com.axonivy.utils.rule.engine.engine.DmnEngine;
import com.axonivy.utils.rule.engine.engine.DmnResult;
import com.axonivy.utils.rule.engine.engine.entity.Message;
import com.axonivy.utils.rule.engine.engine.exception.RuleEngineApiException;

/**
 * The DMN engine of the Kogito JIT executor (Apache KIE) in this JVM. Like the executor, it compiles the DMN file of
 * each call in memory and evaluates all its decisions, and it checks a file as its <code>/jitdmn/validate</code>
 * does.
 */
public final class JitDmnEngine implements DmnEngine {

  private interface Errors {
    String UNREADABLE_MODEL = "The DMN engine cannot read the model: %s";
  }

  private record Compiled(DMNRuntime runtime, DMNModel model) {}

  /** Created on first use, inside {@link #inEngine(Supplier)}. */
  private static final class Validator {
    static final DMNValidator INSTANCE = DMNValidatorFactory.newValidator(List.of(new ExtendedDMNProfile()));
  }

  @Override
  public List<Message> validate(String dmn) {
    return inEngine(() -> DmnMessages.of(Validator.INSTANCE.validate(new StringReader(dmn == null ? "" : dmn),
        Validation.VALIDATE_SCHEMA, Validation.VALIDATE_MODEL, Validation.VALIDATE_COMPILATION,
        Validation.ANALYZE_DECISION_TABLE)));
  }

  @Override
  public DmnResult evaluate(String dmn, Map<String, Object> input) {
    return inEngine(() -> {
      Compiled compiled = compile(dmn);
      var context = new DynamicDMNContextBuilder(compiled.runtime().newContext(), compiled.model())
          .populateContextWith(input);
      return DmnResults.of(compiled.runtime().evaluateAll(compiled.model(), context));
    });
  }

  private static Compiled compile(String dmn) {
    try {
      var resource = ResourceFactory.newReaderResource(new StringReader(dmn == null ? "" : dmn),
          StandardCharsets.UTF_8.name());
      DMNRuntime runtime = DMNRuntimeBuilder.fromDefaults().buildConfiguration().fromResources(List.of(resource))
          .getOrElseThrow(ex -> new IllegalStateException(ex.getMessage(), ex));
      DMNModel model = runtime.getModels().get(0);
      if (model.hasErrors()) {
        throw new IllegalStateException(model.getMessages(DMNMessage.Severity.ERROR).stream()
            .map(DMNMessage::getText).collect(Collectors.joining(", ")));
      }
      return new Compiled(runtime, model);
    } catch (RuntimeException ex) {
      throw RuleEngineApiException.badRequest(RuleEngineApiException.INVALID_MODEL,
          Errors.UNREADABLE_MODEL.formatted(DmnMessages.readable(ex.getMessage())), null, ex);
    }
  }

  /**
   * The DMN engine finds its services through the context class loader: the one of this project, which holds the
   * jars of the engine.
   */
  private static <T> T inEngine(Supplier<T> call) {
    var thread = Thread.currentThread();
    var previous = thread.getContextClassLoader();
    thread.setContextClassLoader(JitDmnEngine.class.getClassLoader());
    try {
      return call.get();
    } finally {
      thread.setContextClassLoader(previous);
    }
  }
}
