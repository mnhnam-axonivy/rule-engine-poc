package com.axonivy.utils.rule.engine.evaluation;

import java.util.LinkedHashMap;
import java.util.List;

import com.axonivy.utils.rule.engine.engine.DmnResult;
import com.axonivy.utils.rule.engine.engine.RuleEngineClient;
import com.axonivy.utils.rule.engine.engine.entity.Message;
import com.axonivy.utils.rule.engine.engine.exception.RuleEngineApiException;
import com.axonivy.utils.rule.engine.evaluation.entity.EvaluateRequest;
import com.axonivy.utils.rule.engine.evaluation.entity.EvaluateResponse;
import com.axonivy.utils.rule.engine.version.VersionStore;
import com.axonivy.utils.rule.engine.version.entity.ModelVersion;

/**
 * Evaluates a stored version: the DMN engine gets the file of the version with each evaluation.
 */
public final class Evaluator {

  private interface Errors {
    String DECISION_NOT_FOUND = "Version %d of model '%s' has no decision '%s'. Its decisions are: %s";
    String EVALUATION_FAILED = "Evaluation of version %d of model '%s' failed: %s";
    String UNKNOWN_ERROR = "unknown error";
  }

  private Evaluator() {}

  /**
   * @throws RuleEngineApiException DECISION_NOT_FOUND, or EVALUATION_FAILED with the findings of the DMN engine
   */
  public static EvaluateResponse evaluate(RuleEngineClient client, VersionStore store, ModelVersion version,
      EvaluateRequest request) {
    var result = client.evaluate(store.content(version.model(), version.version()), request.input());
    var decision = decisionName(request.decision());
    return decision == null ? all(version, result) : one(version, decision, result);
  }

  private static EvaluateResponse all(ModelVersion version, DmnResult result) {
    requireNoErrors(version, result.messages());
    return response(version, null, null, result);
  }

  /** Only the asked decision counts: the engine evaluates the others too, and they may lack inputs. */
  private static EvaluateResponse one(ModelVersion version, String name, DmnResult result) {
    var decision = result.decision(name).orElseThrow(() -> RuleEngineApiException.notFound(
        RuleEngineApiException.DECISION_NOT_FOUND,
        Errors.DECISION_NOT_FOUND.formatted(version.version(), version.model(), name, result.decisionNames())));
    if (!decision.succeeded()) {
      throw failed(version, decision.messages());
    }
    return response(version, name, decision.result(), new DmnResult(List.of(decision), decision.messages()));
  }

  private static EvaluateResponse response(ModelVersion version, String decision, Object result, DmnResult evaluated) {
    var results = new LinkedHashMap<String, Object>();
    evaluated.decisions().stream()
        .filter(DmnResult.Decision::succeeded)
        .forEach(each -> results.put(each.name(), each.result()));
    var messages = evaluated.messages();
    return new EvaluateResponse(version.model(), version.version(), decision, result, results,
        messages.isEmpty() ? null : messages);
  }

  private static void requireNoErrors(ModelVersion version, List<Message> messages) {
    if (messages.stream().anyMatch(Message::isError)) {
      throw failed(version, messages);
    }
  }

  private static RuleEngineApiException failed(ModelVersion version, List<Message> messages) {
    String first = messages.stream().filter(Message::isError).map(Message::message).findFirst().orElse(Errors.UNKNOWN_ERROR);
    return RuleEngineApiException.unprocessable(RuleEngineApiException.EVALUATION_FAILED,
        Errors.EVALUATION_FAILED.formatted(version.version(), version.model(), first), messages);
  }

  private static String decisionName(String decision) {
    return decision == null || decision.isBlank() ? null : decision.trim();
  }
}
