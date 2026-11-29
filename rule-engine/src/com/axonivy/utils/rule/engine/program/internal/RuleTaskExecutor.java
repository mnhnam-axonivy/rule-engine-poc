package com.axonivy.utils.rule.engine.program.internal;

import java.lang.reflect.Type;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.apache.commons.lang3.StringUtils;

import com.axonivy.utils.rule.engine.RuleEngine;
import com.axonivy.utils.rule.engine.RuleEngineConfig;
import com.axonivy.utils.rule.engine.api.EvaluateRequest;
import com.axonivy.utils.rule.engine.api.EvaluateResponse;
import com.axonivy.utils.rule.engine.api.ModelVersion;
import com.axonivy.utils.rule.engine.client.RuleEngineClient;
import com.axonivy.utils.rule.engine.client.exception.RuleEngineException;
import com.axonivy.utils.rule.engine.deploy.Evaluator;
import com.axonivy.utils.rule.engine.deploy.ModelDeployer;
import com.axonivy.utils.rule.engine.dmn.DmnModelInfo;
import com.axonivy.utils.rule.engine.dmn.ProjectDmnFiles;
import com.axonivy.utils.rule.engine.dmn.UnsupportedTypes;
import com.axonivy.utils.rule.engine.mapping.DmnType;
import com.axonivy.utils.rule.engine.version.VersionStore;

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
 * <p>Inputs and results are texts, numbers and truth values, see {@link DmnType}. A decision with another type is not
 * evaluated, and process data of another type is not mapped: both are a mapping error.</p>
 */
public class RuleTaskExecutor {

  /** Prefix of the case custom field that stores the model version that produced the result. */
  public static final String VERSION_FIELD_PREFIX = "ruleVersion_";

  private static final String UNREADABLE = "Version %d of model '%s' cannot be read as DMN.";
  private static final String NO_DECISION = "Version %d of model '%s' has no decision '%s'. Its decisions are: %s";
  private static final String NO_FIELD = "The result '%s' of decision '%s' goes to '%s', which is no field of the "
      + "process data. Choose a field in the section Output of the Business Rule Task '%s', e.g. in.order.discount.";
  private static final String UNMAPPED = "No process data for the input(s) %s of %s. Choose the process data of each "
      + "input in the section Input of the Business Rule Task '%s', e.g. in.order.amount.";
  private static final String BY_NAME = "The Business Rule Task '%s' maps none of the inputs and results of %s: it "
      + "finds them by name in the process data, as before. Map them in its mask.";
  private static final String NOT_ONE_ROW = "The decision '%s' has the output columns %s, but its result is not one "
      + "row of them: %s. The Business Rule Task '%s' cannot fill a field per column from it.";
  private static final String NOTHING_WRITTEN = "The Business Rule Task '%s' maps no result of %s to a field: the "
      + "decision was evaluated, nothing was written. Choose the fields in the section Output of its mask.";
  private static final String UNSUPPORTED = "%s The Business Rule Task '%s' cannot evaluate it.";
  private static final String WRONG_INPUT = "The input '%s' of %s has the type %s, but %s gives a value of the type "
      + "%s. Choose process data of that type in the section Input of the Business Rule Task '%s'.";
  /** The value of the decision dropdown that asked for a generated file, before files were created in the menu. */
  private static final String NEW_DMN = "#create";
  private static final String NEW_DMN_GONE = "The Business Rule Task '%s' asks for 'New DMN...', which is no longer "
      + "offered. Create the .dmn file with Axon Ivy > New > DMN Rule in the menu of the project and select its decision.";

  private record Selection(String model, String decision) {

    String choice() {
      return Conf.choice(model, decision);
    }

    /** @return what the element evaluates, for a message */
    String described() {
      return decision == null ? "the model '" + model + "'" : "the decision '" + decision + "' in model '" + model + "'";
    }
  }

  private record Result(Selection selection, String decision, String name) {

    String key() {
      return Conf.outputKey(selection.choice(), decision, name);
    }
  }

  private final ProgramContext context;

  public RuleTaskExecutor(ProgramContext context) {
    this.context = context;
  }

  public void execute() {
    try {
      var data = new ProcessData(context);
      Selection selection = selection();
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

  private void evaluate(Selection selection, ProcessData data) {
    RuleEngineConfig config = RuleEngineConfig.fromVariables();
    RuleEngineClient client = RuleEngine.client(config);
    VersionStore store = VersionStore.current();
    if (config.autoDeploy()) {
      ProjectDmnFiles.find(Project.current(), selection.model()).map(ProjectDmnFiles::load)
          .ifPresent(dmn -> ModelDeployer.ensureRegistered(client, store, selection.model(), dmn));
    }
    ModelVersion active = store.active(selection.model());
    DmnModelInfo info = describe(store, active, selection);
    List<String> names = inputNames(selection, active, info);
    refuseUnsupportedTypes(selection, info, names);
    boolean byName = mapsNothing(selection, names, info);
    if (byName) {
      Ivy.log().warn(BY_NAME.formatted(elementName(), selection.described()));
    }
    var input = byName ? NameMapping.input(names, data, selection.described(), elementName())
        : input(names, info.inputTypes(), selection, data);
    EvaluateResponse response = Evaluator.evaluate(client, store, active, request(selection, input));
    if (data.type() != null) {
      var results = results(response, selection);
      if (byName) {
        NameMapping.results(results, data);
      } else {
        mapResults(results, selection, info, data);
      }
    }
    rememberVersion(selection.model(), response.version());
  }

  private static EvaluateRequest request(Selection selection, Map<String, Object> input) {
    return EvaluateRequest.builder().decision(selection.decision()).input(input).build();
  }

  /**
   * A model is checked when it is stored. A version that was stored before that, or without it, is refused here: the
   * inputs the selection needs and the results it gives are of the supported types.
   */
  private void refuseUnsupportedTypes(Selection selection, DmnModelInfo info, List<String> inputs) {
    List<String> findings = UnsupportedTypes.of(info, inputs, decisions(selection, info));
    if (!findings.isEmpty()) {
      String summary = UnsupportedTypes.summary(StringUtils.capitalize(selection.described()), findings);
      throw RuleErrors.mapping(UNSUPPORTED.formatted(summary, elementName()));
    }
  }

  /**
   * @param types the type the model declares for each input, by its name
   * @return the value of every input: the process data chosen in the mapping, a field or a calculation
   */
  private Map<String, Object> input(List<String> names, Map<String, String> types, Selection selection, ProcessData data) {
    var input = new LinkedHashMap<String, Object>();
    var unmapped = new ArrayList<String>();
    for (String name : names) {
      String chosen = mapping(Conf.inputKey(selection.choice(), name));
      if (chosen == null) {
        unmapped.add(name);
      } else {
        Object value = data.json(chosen);
        refuseAnotherType(name, types.get(name), chosen, value, selection);
        input.put(name, value);
      }
    }
    if (!unmapped.isEmpty()) {
      throw RuleErrors.mapping(UNMAPPED.formatted(unmapped, selection.described(), elementName()));
    }
    return input;
  }

  /** The model declares a type for the input, the process data has another one: a text for a number, for example. */
  private void refuseAnotherType(String input, String declared, String chosen, Object value, Selection selection) {
    var expected = DmnType.ofDmn(declared);
    var actual = DmnType.ofValue(value);
    if (actual.isPresent() && !actual.equals(expected)) {
      throw RuleErrors.mapping(WRONG_INPUT.formatted(input, selection.described(), declared, chosen,
          value.getClass().getSimpleName(), elementName()));
    }
  }

  /** @return whether the element maps none of the inputs and results of the selection, e.g. saved before it could */
  private boolean mapsNothing(Selection selection, List<String> names, DmnModelInfo info) {
    boolean input = names.stream().anyMatch(name -> mapping(Conf.inputKey(selection.choice(), name)) != null);
    boolean output = decisions(selection, info).stream()
        .flatMap(decision -> decision.outputs().stream().map(out -> new Result(selection, decision.name(), out.name())))
        .anyMatch(result -> mapping(result.key()) != null);
    return !input && !output;
  }

  private static List<DmnModelInfo.Decision> decisions(Selection selection, DmnModelInfo info) {
    return selection.decision() == null ? info.decisions() : info.decision(selection.decision()).map(List::of).orElse(List.of());
  }

  /** @return the results of the evaluated decisions by their names: only the selected one, or all of the model */
  private static Map<String, Object> results(EvaluateResponse response, Selection selection) {
    if (selection.decision() == null) {
      return response.results();
    }
    var result = new LinkedHashMap<String, Object>();
    result.put(selection.decision(), response.results().get(selection.decision()));
    return result;
  }

  /**
   * A decision with several output columns gives a structure: each entry goes to the field chosen for its column. Any
   * other decision gives one result, which goes to the field chosen for it. The model says which is which, not the
   * mapping: a column may be named like its decision.
   */
  private void mapResults(Map<String, Object> results, Selection selection, DmnModelInfo info, ProcessData data) {
    int written = 0;
    for (var result : results.entrySet()) {
      String decision = result.getKey();
      List<String> columns = columns(info, decision);
      if (columns.isEmpty()) {
        written += write(new Result(selection, decision, decision), result.getValue(), data);
      } else {
        Map<?, ?> structure = row(decision, columns, result.getValue());
        for (String column : columns) {
          written += write(new Result(selection, decision, column), structure.get(column), data);
        }
      }
    }
    if (written == 0) {
      Ivy.log().warn(NOTHING_WRITTEN.formatted(elementName(), selection.described()));
    }
  }

  /** @return the entries of the one row a decision with several output columns gives; none if no rule matched */
  private Map<?, ?> row(String decision, List<String> columns, Object value) {
    if (value == null) {
      return Map.of();
    }
    if (value instanceof Map<?, ?> entries) {
      return entries;
    }
    throw RuleErrors.mapping(NOT_ONE_ROW.formatted(decision, columns, value, elementName()));
  }

  /** @return the output columns of a decision that has several, empty if it gives a single result */
  private static List<String> columns(DmnModelInfo info, String decision) {
    var outputs = info.decision(decision).map(DmnModelInfo.Decision::outputs).orElse(List.of());
    return outputs.size() > 1 ? outputs.stream().map(DmnModelInfo.Output::name).toList() : List.of();
  }

  /** @return 1 if the result went to the field chosen for it, 0 if no field is chosen */
  private int write(Result result, Object value, ProcessData data) {
    String target = mapping(result.key());
    if (target == null) {
      return 0;
    }
    Type type = data.fieldType(target).orElseThrow(
        () -> RuleErrors.mapping(NO_FIELD.formatted(result.name(), result.decision(), target, elementName())));
    data.write(target, value, type);
    return 1;
  }

  private String elementName() {
    return StringUtils.normalizeSpace(context.element().name());
  }

  /** @return what the mapping of the element says for the key, or null if it is left empty */
  private String mapping(String key) {
    return StringUtils.trimToNull(context.config().get(key));
  }

  private Selection selection() {
    List<String> selected = context.config().getList(Conf.DECISION);
    String value = selected.isEmpty() ? "" : StringUtils.trimToEmpty(selected.get(0));
    if (value.isEmpty()) {
      throw RuleErrors.mapping("No decision selected. Choose a decision of a .dmn file in the Business Rule Task '"
          + elementName() + "'.");
    }
    if (selected.size() > 1) {
      Ivy.log().warn("Only one decision is evaluated. Using " + value + " and ignoring the others of " + selected);
    }
    if (NEW_DMN.equals(value)) {
      throw RuleErrors.mapping(NEW_DMN_GONE.formatted(elementName()));
    }
    int separator = value.indexOf(Conf.SEPARATOR);
    String model = separator < 0 ? value : value.substring(0, separator);
    String decision = separator < 0 ? null : StringUtils.trimToNull(value.substring(separator + 1));
    return new Selection(model.trim(), decision);
  }

  private static DmnModelInfo describe(VersionStore store, ModelVersion version, Selection selection) {
    DmnModelInfo info = store.describe(version);
    if (info == null) {
      throw new IllegalArgumentException(UNREADABLE.formatted(version.version(), selection.model()));
    }
    return info;
  }

  /**
   * @return the inputs the decision needs in the active version. That version may not be the file of the project: a
   *         version that a rule owner activated in the Portal stays active, and may need other inputs.
   */
  private static List<String> inputNames(Selection selection, ModelVersion version, DmnModelInfo info) {
    if (selection.decision() == null) {
      return info.inputNames();
    }
    return info.decision(selection.decision())
        .map(DmnModelInfo.Decision::requiredInputs)
        .orElseThrow(() -> new IllegalArgumentException(NO_DECISION.formatted(version.version(), selection.model(),
            selection.decision(), info.decisions().stream().map(DmnModelInfo.Decision::name).toList())));
  }

  /**
   * Traceability: the case remembers which version of the model made the decision.
   */
  private static void rememberVersion(String model, int version) {
    try {
      var wfCase = Ivy.wfCase();
      if (wfCase != null) {
        wfCase.customFields().stringField(VERSION_FIELD_PREFIX + model).set(String.valueOf(version));
      }
    } catch (RuntimeException ex) {
      Ivy.log().debug("Rule engine: version " + version + " of model '" + model + "' not stored on the case: "
          + ex.getMessage());
    }
  }
}
