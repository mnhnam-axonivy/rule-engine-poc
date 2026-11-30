package com.axonivy.utils.rule.engine.program.internal;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import com.axonivy.utils.rule.engine.dmn.DmnModelInfo;
import com.axonivy.utils.rule.engine.mapping.DmnType;

/**
 * The mapping fields of the mask, for every choice of the decision dropdown: the inputs it reads and the results it
 * gives. The inscription view shows those of the first selected choice.
 */
final class MappingFields {

  /**
   * A mapping field: the name of an input or result, its type as tooltip, and the Ivy type the field requires, if the
   * DMN type has one.
   */
  record Field(String key, String name, String help, Class<?> ivyType) {

    static Field of(String key, String name, String type) {
      return new Field(key, name, typeHelp(type), MappingFields.ivyType(type));
    }
  }

  /** What a choice of the decision dropdown maps: the inputs it reads and the results it gives. */
  record Choice(List<Field> inputs, List<Field> outputs) {}

  private MappingFields() {}

  /** @return the same choices as the dropdown: each decision, and all decisions of a model with several */
  static List<Choice> of(List<ProjectModel> models) {
    var choices = new ArrayList<Choice>();
    for (var model : models) {
      DmnModelInfo info = model.info();
      if (info == null) {
        continue;
      }
      info.decisions().forEach(decision -> choices.add(decisionChoice(model.name(), decision, info.inputTypes())));
      if (info.decisions().size() > 1) {
        choices.add(allDecisionsChoice(model.name(), info));
      }
    }
    return choices;
  }

  /** @return the type as the tooltip of a row shows it: a type that is not supported says so, also no type at all */
  static String typeHelp(String type) {
    if (DmnType.ofDmn(type).isPresent()) {
      return type;
    }
    return (type == null ? EditorTexts.NO_TYPE : type) + EditorTexts.PART_SEPARATOR + EditorTexts.NOT_SUPPORTED;
  }

  /** @return null for a type that is not supported: the field requires no type of its process data */
  static Class<?> ivyType(String dmnType) {
    return DmnType.ofDmn(dmnType).map(DmnType::ivyType).orElse(null);
  }

  private static Choice decisionChoice(String model, DmnModelInfo.Decision decision, Map<String, String> inputTypes) {
    String choice = Conf.choice(model, decision.name());
    var inputs = decision.requiredInputs().stream()
        .map(input -> Field.of(Conf.inputKey(choice, input), input, inputTypes.get(input)))
        .toList();
    var outputs = decision.outputs().stream()
        .map(output -> Field.of(Conf.outputKey(choice, decision.name(), output.name()), output.name(), output.type()))
        .toList();
    return new Choice(inputs, outputs);
  }

  /** Every input of the model; every result, its decision named in the tooltip. */
  private static Choice allDecisionsChoice(String model, DmnModelInfo info) {
    var inputs = info.inputs().stream()
        .map(input -> Field.of(Conf.inputKey(model, input.name()), input.name(), input.type()))
        .toList();
    var outputs = info.decisions().stream()
        .flatMap(decision -> decision.outputs().stream()
            .map(output -> new Field(Conf.outputKey(model, decision.name(), output.name()), output.name(),
                typeHelp(output.type()) + EditorTexts.PART_SEPARATOR + decision.name(), ivyType(output.type()))))
        .toList();
    return new Choice(inputs, outputs);
  }
}
