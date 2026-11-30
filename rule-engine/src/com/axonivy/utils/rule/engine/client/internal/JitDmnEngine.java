package com.axonivy.utils.rule.engine.client.internal;

import java.io.StringReader;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;
import java.util.stream.Collectors;

import org.kie.dmn.api.core.DMNDecisionResult;
import org.kie.dmn.api.core.DMNMessage;
import org.kie.dmn.api.core.DMNModel;
import org.kie.dmn.api.core.DMNRuntime;
import org.kie.dmn.core.compiler.profiles.ExtendedDMNProfile;
import org.kie.dmn.core.internal.utils.DMNRuntimeBuilder;
import org.kie.dmn.core.internal.utils.DynamicDMNContextBuilder;
import org.kie.dmn.core.internal.utils.MarshallingStubUtils;
import org.kie.dmn.validation.DMNValidator;
import org.kie.dmn.validation.DMNValidator.Validation;
import org.kie.dmn.validation.DMNValidatorFactory;
import org.kie.internal.io.ResourceFactory;

import com.axonivy.utils.rule.engine.api.Message;
import com.axonivy.utils.rule.engine.client.DmnEngine;
import com.axonivy.utils.rule.engine.client.DmnResult;
import com.axonivy.utils.rule.engine.client.exception.RuleEngineApiException;

/**
 * The DMN engine of the Kogito JIT executor (Apache KIE) in this JVM. Like the executor, it compiles the DMN file of
 * each call in memory and evaluates all its decisions, and it checks a file as its <code>/jitdmn/validate</code>
 * does.
 */
public final class JitDmnEngine implements DmnEngine {

  private static final String UNREADABLE_MODEL = "The DMN engine cannot read the model: %s";
  private static final String ENGINE_PREFIX = "DMN: ";
  private static final String NO_FILE = "of DMN file: null - ";
  private static final String READABLE_NO_FILE = "of the DMN file: ";
  private static final String UTF_8 = "UTF-8";
  private static final int BAD_REQUEST = 400;

  private record Compiled(DMNRuntime runtime, DMNModel model) {}

  /** Created on first use, inside {@link #inEngine(Supplier)}. */
  private static final class Validator {
    static final DMNValidator INSTANCE = DMNValidatorFactory.newValidator(List.of(new ExtendedDMNProfile()));
  }

  @Override
  public List<Message> validate(String dmn) {
    return inEngine(() -> messages(Validator.INSTANCE.validate(new StringReader(dmn == null ? "" : dmn),
        Validation.VALIDATE_SCHEMA, Validation.VALIDATE_MODEL, Validation.VALIDATE_COMPILATION,
        Validation.ANALYZE_DECISION_TABLE)));
  }

  @Override
  public DmnResult evaluate(String dmn, Map<String, Object> input) {
    return inEngine(() -> {
      Compiled compiled = compile(dmn);
      var context = new DynamicDMNContextBuilder(compiled.runtime().newContext(), compiled.model())
          .populateContextWith(input);
      var result = compiled.runtime().evaluateAll(compiled.model(), context);
      var decisions = result.getDecisionResults().stream().map(JitDmnEngine::decision).toList();
      return new DmnResult(decisions, messages(result.getMessages()));
    });
  }

  private static Compiled compile(String dmn) {
    try {
      var resource = ResourceFactory.newReaderResource(new StringReader(dmn == null ? "" : dmn), UTF_8);
      DMNRuntime runtime = DMNRuntimeBuilder.fromDefaults().buildConfiguration().fromResources(List.of(resource))
          .getOrElseThrow(ex -> new IllegalStateException(ex.getMessage(), ex));
      DMNModel model = runtime.getModels().get(0);
      if (model.hasErrors()) {
        throw new IllegalStateException(model.getMessages(DMNMessage.Severity.ERROR).stream()
            .map(DMNMessage::getMessage).collect(Collectors.joining(", ")));
      }
      return new Compiled(runtime, model);
    } catch (RuntimeException ex) {
      throw new RuleEngineApiException(BAD_REQUEST, RuleEngineApiException.INVALID_MODEL,
          UNREADABLE_MODEL.formatted(readable(ex.getMessage())), null, ex);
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

  private static DmnResult.Decision decision(DMNDecisionResult decision) {
    return new DmnResult.Decision(decision.getDecisionName(), asJson(decision.getResult()),
        decision.getEvaluationStatus().name(), messages(decision.getMessages()));
  }

  /** @return the result as the JSON of the executor holds it, e.g. a whole number as Integer, not BigDecimal */
  private static Object asJson(Object result) {
    var stub = MarshallingStubUtils.stubDMNResult(result, String::valueOf);
    return stub == null ? null : JsonConverter.fromJson(JsonConverter.toJson(stub), Object.class);
  }

  private static List<Message> messages(List<DMNMessage> messages) {
    return messages.stream().map(JitDmnEngine::message).distinct().toList();
  }

  private static Message message(DMNMessage message) {
    return new Message(severity(message.getSeverity()), readable(message.getMessage()),
        message.getMessageType() == null ? null : message.getMessageType().name(), message.getSourceId());
  }

  private static String severity(DMNMessage.Severity severity) {
    return switch (severity) {
      case WARN -> Message.WARN;
      case INFO, TRACE -> Message.INFO;
      case null, default -> Message.ERROR;
    };
  }

  private static String readable(String text) {
    if (text == null) {
      return "";
    }
    String readable = text.strip();
    if (readable.startsWith(ENGINE_PREFIX)) {
      readable = readable.substring(ENGINE_PREFIX.length());
    }
    return readable.replace(NO_FILE, READABLE_NO_FILE);
  }
}
