package com.axonivy.utils.rule.engine.program.internal;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import com.axonivy.utils.rule.engine.mapping.FieldLocator;

/**
 * The mapping of a Business Rule Task that maps nothing yet, e.g. one saved before its mask had a mapping: inputs and
 * results go to the fields with their names, as they did then.
 */
final class NameMapping {

  private static final String UNMAPPED = "No process data field found for the input(s) %s %s. The process data needs a "
      + "field named like each input, e.g. in.%s, or map the inputs in the Business Rule Task '%s'.";

  private NameMapping() {}

  /** @param of which decision the inputs belong to, for the message if one is missing */
  static Map<String, Object> input(List<String> names, ProcessData data, String of, String element) {
    var input = new LinkedHashMap<String, Object>();
    var unmapped = new ArrayList<String>();
    for (String name : names) {
      var field = find(data, name);
      if (field.isEmpty()) {
        unmapped.add(name);
      } else {
        input.put(name, data.json(field.get().expression()));
      }
    }
    if (!unmapped.isEmpty()) {
      throw RuleErrors.mapping(UNMAPPED.formatted(unmapped, of, unmapped.get(0), element));
    }
    return input;
  }

  /**
   * A result goes to the field named like its decision. A structure without such a field is unfolded: each entry goes
   * to the field named like it, if there is one.
   */
  static void results(Map<String, Object> results, ProcessData data) {
    results.forEach((decision, value) -> {
      var field = find(data, decision);
      if (field.isPresent()) {
        data.write(field.get().expression(), value, field.get().type());
      } else if (value instanceof Map<?, ?> structure) {
        structure.forEach((key, entry) -> find(data, String.valueOf(key))
            .ifPresent(target -> data.write(target.expression(), entry, target.type())));
      }
    });
  }

  private static Optional<FieldLocator.Field> find(ProcessData data, String name) {
    return data.type() == null ? Optional.empty() : FieldLocator.findByName(data.type(), ProcessData.VARIABLE, name);
  }
}
