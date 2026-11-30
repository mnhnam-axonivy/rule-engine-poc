package com.axonivy.utils.rule.engine.engine.internal;

import org.kie.dmn.api.core.DMNDecisionResult;
import org.kie.dmn.api.core.DMNResult;
import org.kie.dmn.core.internal.utils.MarshallingStubUtils;

import com.axonivy.utils.rule.engine.engine.DmnResult;
import com.axonivy.utils.rule.engine.utils.JsonUtils;

/** The result of an evaluation of the DMN engine as {@link DmnResult}: every decision with its result and findings. */
public final class DmnResults {

  private DmnResults() {}

  public static DmnResult of(DMNResult result) {
    var decisions = result.getDecisionResults().stream().map(DmnResults::decision).toList();
    return new DmnResult(decisions, DmnMessages.of(result.getMessages()));
  }

  private static DmnResult.Decision decision(DMNDecisionResult decision) {
    return new DmnResult.Decision(decision.getDecisionName(), asJson(decision.getResult()),
        decision.getEvaluationStatus().name(), DmnMessages.of(decision.getMessages()));
  }

  /** @return the result as the JSON of the executor holds it, e.g. a whole number as Integer, not BigDecimal */
  private static Object asJson(Object result) {
    var stub = MarshallingStubUtils.stubDMNResult(result, String::valueOf);
    return stub == null ? null : JsonUtils.fromJson(JsonUtils.toJson(stub), Object.class);
  }
}
