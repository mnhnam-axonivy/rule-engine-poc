package com.axonivy.utils.rule.engine.program.internal;

import java.util.List;

import org.apache.commons.lang3.StringUtils;

import com.axonivy.utils.rule.engine.api.ModelVersion;
import com.axonivy.utils.rule.engine.dmn.DmnModelInfo;

import ch.ivyteam.ivy.environment.Ivy;

/**
 * What a Business Rule Task evaluates: a decision of a model, or all decisions of the model.
 *
 * @param decision null for all decisions of the model
 */
record RuleSelection(String model, String decision) {

  private static final String NOTHING_SELECTED = "No decision selected. Choose a decision of a .dmn file in the "
      + "Business Rule Task '%s'.";
  private static final String ONLY_ONE = "Only one decision is evaluated. Using %s and ignoring the others of %s";
  /** The value of the decision dropdown that asked for a generated file, before files were created in the menu. */
  private static final String NEW_DMN = "#create";
  private static final String NEW_DMN_GONE = "The Business Rule Task '%s' asks for 'New DMN...', which is no longer "
      + "offered. Create the .dmn file with Axon Ivy > New > DMN Rule in the menu of the project and select its decision.";
  private static final String NO_DECISION = "Version %d of model '%s' has no decision '%s'. Its decisions are: %s";

  /** @return the first entry selected in the decision dropdown of the element */
  static RuleSelection of(RuleTaskElement element) {
    List<String> selected = element.selectedDecisions();
    String value = selected.isEmpty() ? "" : StringUtils.trimToEmpty(selected.get(0));
    if (value.isEmpty()) {
      throw RuleErrors.mapping(NOTHING_SELECTED.formatted(element.name()));
    }
    if (selected.size() > 1) {
      Ivy.log().warn(ONLY_ONE.formatted(value, selected));
    }
    if (NEW_DMN.equals(value)) {
      throw RuleErrors.mapping(NEW_DMN_GONE.formatted(element.name()));
    }
    int separatorIndex = value.indexOf(RuleTaskConfig.SEPARATOR);
    String model = separatorIndex < 0 ? value : value.substring(0, separatorIndex);
    String decision = separatorIndex < 0 ? null : StringUtils.trimToNull(value.substring(separatorIndex + 1));
    return new RuleSelection(model.trim(), decision);
  }

  String choice() {
    return RuleTaskConfig.choice(model, decision);
  }

  String inputKey(String input) {
    return RuleTaskConfig.inputKey(choice(), input);
  }

  String outputKey(String decisionName, String output) {
    return RuleTaskConfig.outputKey(choice(), decisionName, output);
  }

  /** @return what the element evaluates, for a message */
  String described() {
    return decision == null ? "the model '" + model + "'" : "the decision '" + decision + "' in model '" + model + "'";
  }

  /** @return the selected decisions of the model: the one, or all of them */
  List<DmnModelInfo.Decision> decisions(DmnModelInfo info) {
    return decision == null ? info.decisions() : info.decision(decision).map(List::of).orElse(List.of());
  }

  /**
   * @return the inputs the selected decisions need in the version. The version may not be the file of the project: a
   *         version that a rule owner activated in the Portal stays active, and may need other inputs.
   */
  List<String> inputNames(ModelVersion version, DmnModelInfo info) {
    if (decision == null) {
      return info.inputNames();
    }
    return info.decision(decision)
        .map(DmnModelInfo.Decision::requiredInputs)
        .orElseThrow(() -> new IllegalArgumentException(
            NO_DECISION.formatted(version.version(), model, decision, info.decisionNames())));
  }
}
