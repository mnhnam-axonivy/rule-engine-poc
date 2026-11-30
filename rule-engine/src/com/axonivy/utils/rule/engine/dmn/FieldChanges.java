package com.axonivy.utils.rule.engine.dmn;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

/**
 * What a version changes in the fields that processes map: the decisions, the inputs each one needs and the results
 * each one gives, with their types, and a new input of the model that no decision needs yet. The rules of a decision table, its conditions and their results, are no fields: a
 * rule owner changes them freely. A changed field needs changed processes first: the .dmn file of the project, the
 * mapping of its Business Rule Tasks and a deployment.
 */
public final class FieldChanges {

  private static final String DECISION_ADDED = "the decision '%s' is new";
  private static final String DECISION_REMOVED = "the decision '%s' is gone";
  private static final String FIELD_ADDED = "the decision '%3$s' has the new %1$s '%2$s'";
  private static final String FIELD_REMOVED = "the decision '%3$s' no longer has the %1$s '%2$s'";
  private static final String FIELD_RETYPED = "the %1$s '%2$s' of the decision '%3$s' changes from %4$s to %5$s";
  private static final String INPUT_ADDED = "the model has the new input '%s', which no decision needs";
  private static final String INPUT = "input";
  private static final String OUTPUT = "output";
  private static final String ANY = "any";

  private record Fields(Map<String, String> inputs, Map<String, String> outputs) {}

  private FieldChanges() {}

  /** @return the changes of the fields from the file of the project to the version, in words; empty if there are none */
  public static List<String> between(DmnModelInfo project, DmnModelInfo version) {
    var changes = new ArrayList<String>();
    Map<String, Fields> before = fieldsOf(project);
    Map<String, Fields> after = fieldsOf(version);
    before.keySet().stream().filter(decision -> !after.containsKey(decision))
        .forEach(decision -> changes.add(DECISION_REMOVED.formatted(decision)));
    after.forEach((decision, fields) -> {
      Fields old = before.get(decision);
      if (old == null) {
        changes.add(DECISION_ADDED.formatted(decision));
      } else {
        compare(changes, INPUT, decision, old.inputs(), fields.inputs());
        compare(changes, OUTPUT, decision, old.outputs(), fields.outputs());
      }
    });
    unneededInputs(version).stream().filter(input -> !project.inputNames().contains(input))
        .forEach(input -> changes.add(INPUT_ADDED.formatted(input)));
    return changes;
  }

  /**
   * @return the inputs of the model that no decision needs. A Business Rule Task with all decisions of the model maps
   *         every input of the model, also these.
   */
  private static List<String> unneededInputs(DmnModelInfo info) {
    var needed = new HashSet<String>();
    info.decisions().forEach(decision -> needed.addAll(decision.requiredInputs()));
    return info.inputNames().stream().filter(input -> !needed.contains(input)).toList();
  }

  private static void compare(List<String> changes, String kind, String decision, Map<String, String> before,
      Map<String, String> after) {
    before.forEach((field, type) -> {
      if (!after.containsKey(field)) {
        changes.add(FIELD_REMOVED.formatted(kind, field, decision));
      } else if (!Objects.equals(type, after.get(field))) {
        changes.add(FIELD_RETYPED.formatted(kind, field, decision, described(type), described(after.get(field))));
      }
    });
    after.keySet().stream().filter(field -> !before.containsKey(field))
        .forEach(field -> changes.add(FIELD_ADDED.formatted(kind, field, decision)));
  }

  private static Map<String, Fields> fieldsOf(DmnModelInfo info) {
    var fields = new LinkedHashMap<String, Fields>();
    Map<String, String> types = info.inputTypes();
    for (var decision : info.decisions()) {
      var inputs = new LinkedHashMap<String, String>();
      decision.requiredInputs().forEach(input -> inputs.put(input, types.get(input)));
      var outputs = new LinkedHashMap<String, String>();
      decision.outputs().forEach(output -> outputs.put(output.name(), output.type()));
      fields.put(decision.name(), new Fields(inputs, outputs));
    }
    return fields;
  }

  private static String described(String type) {
    return type == null ? ANY : type;
  }
}
