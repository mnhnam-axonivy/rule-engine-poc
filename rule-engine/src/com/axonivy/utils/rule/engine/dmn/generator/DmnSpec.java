package com.axonivy.utils.rule.engine.dmn.generator;

import java.util.List;

import com.axonivy.utils.rule.engine.mapping.DmnType;

/**
 * What a new DMN model is generated from: its name and the fields that become its inputs and outputs.
 *
 * @param modelName the name of the model, which is the name of its file
 * @param description what the file says about itself, e.g. the fields it was created from; may be null
 */
public record DmnSpec(String modelName, List<Field> inputs, List<Field> outputs, String description) {

  /**
   * @param name the name of the field: the input or output is named like it
   * @param type one of the supported types, see {@link DmnType}
   */
  public record Field(String name, DmnType type) {}
}
