package com.axonivy.utils.rule.engine.program.internal;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.apache.commons.lang3.StringUtils;

import com.axonivy.utils.rule.engine.RuleEngine;
import com.axonivy.utils.rule.engine.RuleEngineConfig;
import com.axonivy.utils.rule.engine.dmn.DmnModelInfo;
import com.axonivy.utils.rule.engine.dmn.ProjectDmnFiles;
import com.axonivy.utils.rule.engine.dmn.UnsupportedTypes;
import com.axonivy.utils.rule.engine.engine.RuleEngineClient;
import com.axonivy.utils.rule.engine.engine.exception.RuleEngineException;
import com.axonivy.utils.rule.engine.evaluation.Evaluator;
import com.axonivy.utils.rule.engine.evaluation.entity.EvaluateRequest;
import com.axonivy.utils.rule.engine.evaluation.entity.EvaluateResponse;
import com.axonivy.utils.rule.engine.version.ModelDeployer;
import com.axonivy.utils.rule.engine.version.VersionStore;
import com.axonivy.utils.rule.engine.version.entity.ModelVersion;

import ch.ivyteam.ivy.application.project.Project;
import ch.ivyteam.ivy.bpm.error.BpmError;
import ch.ivyteam.ivy.environment.Ivy;
import ch.ivyteam.ivy.process.program.exec.ProgramContext;

/**
 * Runs a Business Rule Task: maps process data to the inputs of the decision, lets the DMN engine evaluate the
 * active version of the model and writes the results back to the process data. Inputs and results go where the
 * mapping of the element says: every input needs process data, a result without a field is not written. An element
 * that maps nothing of its decision, e.g. one saved before its mask had a mapping, finds the fields by name as before
 * (see {@link NameMapping}). The versions are stored in the file area of the application; a changed .dmn file of the
 * project is stored as a new version first.
 * <p>Inputs and results are texts, numbers and truth values, see {@link com.axonivy.utils.rule.engine.mapping.DmnType}. A decision with another type is not
 * evaluated, and process data of another type is not mapped: both are a mapping error.</p>
 */
public class RuleTaskExecutor {

  /** Prefix of the case custom field that stores the model version that produced the result. */
  public static final String VERSION_FIELD_PREFIX = "ruleVersion_";

  private interface Errors {
    String UNREADABLE = "Version %d of model '%s' cannot be read as DMN.";
    String UNSUPPORTED = "%s The Business Rule Task '%s' cannot evaluate it.";
  }

  private interface Logs {
    String BY_NAME = "The Business Rule Task '%s' maps none of the inputs and results of %s: it finds them by name in "
        + "the process data, as before. Map them in its mask.";
    String VERSION_NOT_REMEMBERED = "Rule engine: version %d of model '%s' not stored on the case: %s";
  }

  private final ProgramContext context;
  private final RuleTaskElement element;

  public RuleTaskExecutor(ProgramContext context) {
    this.context = context;
    this.element = new RuleTaskElement(context);
  }

  public void execute() {
    try {
      var data = new ProcessData(context);
      RuleSelection selection = RuleSelection.of(element);
      try {
        evaluate(selection, data);
      } catch (RuleEngineException ex) {
        throw RuleErrors.of(ex, selection.model());
      }
    } catch (BpmError error) {
      throw error;
    } catch (RuleEngineException ex) {
      throw RuleErrors.of(ex, null);
    } catch (IllegalArgumentException | IllegalStateException ex) {
      throw RuleErrors.mapping(ex.getMessage(), ex);
    }
  }

  private void evaluate(RuleSelection selection, ProcessData data) {
    RuleEngineConfig config = RuleEngineConfig.fromVariables();
    RuleEngineClient client = RuleEngine.client(config);
    VersionStore store = VersionStore.current();
    if (config.autoDeploy()) {
      registerProjectFile(client, store, selection.model());
    }
    ModelVersion active = store.active(selection.model());
    DmnModelInfo info = describe(store, active);
    List<String> inputs = selection.inputNames(active, info);
    refuseUnsupportedTypes(selection, info, inputs);
    var inputMapping = new InputMapping(element, selection);
    var resultMapping = new ResultMapping(element, selection, info);
    boolean byName = !inputMapping.mapsAny(inputs) && !resultMapping.mapsAny();
    if (byName) {
      Ivy.log().warn(Logs.BY_NAME.formatted(element.name(), selection.described()));
    }
    var input = byName ? NameMapping.input(inputs, data, selection.described(), element.name())
        : inputMapping.read(inputs, info.inputTypes(), data);
    EvaluateResponse response = Evaluator.evaluate(client, store, active, request(selection, input));
    if (data.type() != null) {
      var results = selectedResults(response, selection);
      if (byName) {
        NameMapping.results(results, data);
      } else {
        resultMapping.write(results, data);
      }
    }
    rememberVersion(selection.model(), response.version());
  }

  /** A changed .dmn file of the project is stored as a new version before it is evaluated. */
  private static void registerProjectFile(RuleEngineClient client, VersionStore store, String model) {
    ProjectDmnFiles.find(Project.current(), model).map(ProjectDmnFiles::load)
        .ifPresent(dmn -> ModelDeployer.ensureRegistered(client, store, model, dmn));
  }

  private static EvaluateRequest request(RuleSelection selection, Map<String, Object> input) {
    return EvaluateRequest.builder().decision(selection.decision()).input(input).build();
  }

  /**
   * A model is checked when it is stored. A version that was stored before that, or without it, is refused here: the
   * inputs the selection needs and the results it gives are of the supported types.
   */
  private void refuseUnsupportedTypes(RuleSelection selection, DmnModelInfo info, List<String> inputs) {
    List<String> findings = UnsupportedTypes.of(info, inputs, selection.decisions(info));
    if (!findings.isEmpty()) {
      String summary = UnsupportedTypes.summary(StringUtils.capitalize(selection.described()), findings);
      throw RuleErrors.mapping(Errors.UNSUPPORTED.formatted(summary, element.name()));
    }
  }

  /** @return the results of the evaluated decisions by their names: only the selected one, or all of the model */
  private static Map<String, Object> selectedResults(EvaluateResponse response, RuleSelection selection) {
    if (selection.decision() == null) {
      return response.results();
    }
    var results = new LinkedHashMap<String, Object>();
    results.put(selection.decision(), response.results().get(selection.decision()));
    return results;
  }

  private static DmnModelInfo describe(VersionStore store, ModelVersion version) {
    DmnModelInfo info = store.describe(version);
    if (info == null) {
      throw new IllegalArgumentException(Errors.UNREADABLE.formatted(version.version(), version.model()));
    }
    return info;
  }

  /** Traceability: the case remembers which version of the model made the decision. */
  private static void rememberVersion(String model, int version) {
    try {
      var wfCase = Ivy.wfCase();
      if (wfCase != null) {
        wfCase.customFields().stringField(VERSION_FIELD_PREFIX + model).set(String.valueOf(version));
      }
    } catch (RuntimeException ex) {
      Ivy.log().debug(Logs.VERSION_NOT_REMEMBERED.formatted(version, model, ex.getMessage()));
    }
  }
}
