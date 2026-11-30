package com.axonivy.utils.rule.engine.program.internal;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import com.axonivy.utils.rule.engine.mapping.DmnType;

/** The inputs of a decision, read from the process data the mapping of the element chooses for each. */
final class InputMapping {

  private interface Errors {
    String UNMAPPED = "No process data for the input(s) %s of %s. Choose the process data of each input in the "
        + "section Input of the Business Rule Task '%s', e.g. in.order.amount.";
    String WRONG_INPUT = "The input '%s' of %s has the type %s, but %s gives a value of the type %s. Choose process "
        + "data of that type in the section Input of the Business Rule Task '%s'.";
  }

  private final RuleTaskElement element;
  private final RuleSelection selection;

  InputMapping(RuleTaskElement element, RuleSelection selection) {
    this.element = element;
    this.selection = selection;
  }

  /** @return whether the element maps one of the inputs */
  boolean mapsAny(List<String> inputs) {
    return inputs.stream().anyMatch(input -> element.mapping(selection.inputKey(input)) != null);
  }

  /**
   * @param types the type the model declares for each input, by its name
   * @return the value of every input: the process data chosen in the mapping, a field or a calculation
   */
  Map<String, Object> read(List<String> inputs, Map<String, String> types, ProcessData data) {
    var values = new LinkedHashMap<String, Object>();
    var unmapped = new ArrayList<String>();
    for (String input : inputs) {
      String chosen = element.mapping(selection.inputKey(input));
      if (chosen == null) {
        unmapped.add(input);
      } else {
        Object value = data.json(chosen);
        refuseAnotherType(input, types.get(input), chosen, value);
        values.put(input, value);
      }
    }
    if (!unmapped.isEmpty()) {
      throw RuleErrors.mapping(Errors.UNMAPPED.formatted(unmapped, selection.described(), element.name()));
    }
    return values;
  }

  /** The model declares a type for the input, the process data has another one: a text for a number, for example. */
  private void refuseAnotherType(String input, String declared, String chosen, Object value) {
    var expected = DmnType.ofDmn(declared);
    var actual = DmnType.ofValue(value);
    if (actual.isPresent() && !actual.equals(expected)) {
      throw RuleErrors.mapping(Errors.WRONG_INPUT.formatted(input, selection.described(), declared, chosen,
          value.getClass().getSimpleName(), element.name()));
    }
  }
}
