package com.axonivy.utils.rule.engine.client;

import java.util.List;
import java.util.Map;

import com.axonivy.utils.rule.engine.api.Message;

/**
 * Checks and evaluates DMN files. It keeps nothing: every call carries the DMN file.
 */
public interface DmnEngine {

  /** @return the findings of the check, none for a valid file */
  List<Message> validate(String dmn);

  /**
   * @throws com.axonivy.utils.rule.engine.client.exception.RuleEngineApiException INVALID_MODEL if the engine cannot
   *         read the DMN file
   */
  DmnResult evaluate(String dmn, Map<String, Object> input);
}
