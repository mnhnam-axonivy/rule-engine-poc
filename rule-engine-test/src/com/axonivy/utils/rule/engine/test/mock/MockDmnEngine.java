package com.axonivy.utils.rule.engine.test.mock;

import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.function.Function;

import com.axonivy.utils.rule.engine.RuleEngine;
import com.axonivy.utils.rule.engine.api.Message;
import com.axonivy.utils.rule.engine.client.DmnEngine;
import com.axonivy.utils.rule.engine.client.DmnResult;
import com.axonivy.utils.rule.engine.client.exception.RuleEngineApiException;
import com.axonivy.utils.rule.engine.dmn.DmnModelInfo;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * Stand-in for the DMN engine, answering in the JSON of the Kogito JIT executor. Like the engine, it keeps nothing:
 * every call carries the DMN file. Unless a test says otherwise, it accepts every model, and every decision of a model
 * succeeds without a result.
 */
public class MockDmnEngine implements DmnEngine {

  private static final MockDmnEngine INSTANCE = new MockDmnEngine();
  private static final ObjectMapper MAPPER = JsonMapper.builder()
      .configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false)
      .configure(DeserializationFeature.USE_BIG_DECIMAL_FOR_FLOATS, true)
      .build();
  private static final String SUCCEEDED = "SUCCEEDED";
  private static final String FAILED = "FAILED";
  private static final String UNREADABLE_MODEL = "The DMN engine cannot read the model: %s";

  /** @param input the context of an evaluation, null for a check */
  public record Call(String operation, String dmn, JsonNode input) {}

  private record Result(List<Decision> decisionResults, List<Finding> messages) {}

  private record Decision(String decisionName, Object result, List<Finding> messages, String evaluationStatus) {}

  private record Finding(String severity, String message, String messageType, String sourceId) {}

  private static final List<Call> CALLS = new CopyOnWriteArrayList<>();
  private static volatile Function<Call, String> evaluate;
  private static volatile Function<Call, String> validate;

  /** Puts the stand-in in place of the DMN engine, with its default answers and without calls. */
  public static void reset() {
    CALLS.clear();
    evaluate = call -> everyDecisionSucceeds(call.dmn());
    validate = call -> "[]";
    RuleEngine.engine(INSTANCE);
  }

  /** @param handler answers with the JSON of the result, see {@link #results(String)} and {@link #failed} */
  public static void onEvaluate(Function<Call, String> handler) {
    evaluate = handler;
  }

  /** @param handler answers with the JSON of the findings, see {@link #findings(String...)} */
  public static void onValidate(Function<Call, String> handler) {
    validate = handler;
  }

  public static List<Call> calls() {
    return List.copyOf(CALLS);
  }

  public static List<Call> calls(String operation) {
    return CALLS.stream().filter(call -> call.operation().equals(operation)).toList();
  }

  /** @param resultsJson the result of each decision by its name, e.g. <code>{"discount":15}</code> */
  public static String results(String resultsJson) {
    var answer = MAPPER.createObjectNode();
    ArrayNode decisions = answer.putArray("decisionResults");
    MAPPER.readTree(resultsJson).properties().forEach(entry -> decision(decisions, entry.getKey(), SUCCEEDED)
        .set("result", entry.getValue()));
    answer.putArray("messages");
    return MAPPER.writeValueAsString(answer);
  }

  /** The evaluation of the decision fails with this error, as when an input is missing. */
  public static String failed(String decision, String error) {
    var answer = MAPPER.createObjectNode();
    var failed = decision(answer.putArray("decisionResults"), decision, FAILED);
    failed.putNull("result");
    finding(failed.putArray("messages"), "ERROR", error);
    finding(answer.putArray("messages"), "ERROR", error);
    return MAPPER.writeValueAsString(answer);
  }

  /** The answer of a check that finds these errors. */
  public static String findings(String... errors) {
    var answer = MAPPER.createArrayNode();
    for (String error : errors) {
      finding(answer, "ERROR", error);
    }
    return MAPPER.writeValueAsString(answer);
  }

  /** What the engine does with a file it cannot read. */
  public static String unreadable(String message) {
    throw new RuleEngineApiException(400, RuleEngineApiException.INVALID_MODEL, UNREADABLE_MODEL.formatted(message),
        null, null);
  }

  @Override
  public List<Message> validate(String dmn) {
    var call = new Call("validate", dmn, null);
    CALLS.add(call);
    return messages(MAPPER.readValue(validate.apply(call), new TypeReference<List<Finding>>() {}));
  }

  @Override
  public DmnResult evaluate(String dmn, Map<String, Object> input) {
    var call = new Call("evaluate", dmn, MAPPER.readTree(MAPPER.writeValueAsString(input)));
    CALLS.add(call);
    var result = MAPPER.readValue(evaluate.apply(call), Result.class);
    var decisions = listOf(result.decisionResults()).stream()
        .map(decision -> new DmnResult.Decision(decision.decisionName(), decision.result(),
            decision.evaluationStatus(), messages(decision.messages())))
        .toList();
    return new DmnResult(decisions, messages(result.messages()));
  }

  private static String everyDecisionSucceeds(String dmn) {
    DmnModelInfo info;
    try {
      info = DmnModelInfo.parse(dmn);
    } catch (IllegalArgumentException ex) {
      return unreadable(ex.getMessage());
    }
    var answer = MAPPER.createObjectNode();
    ArrayNode decisions = answer.putArray("decisionResults");
    info.decisions().forEach(decision -> decision(decisions, decision.name(), SUCCEEDED).putNull("result"));
    answer.putArray("messages");
    return MAPPER.writeValueAsString(answer);
  }

  private static ObjectNode decision(ArrayNode decisions, String name, String status) {
    var decision = decisions.addObject();
    decision.put("decisionName", name);
    decision.put("evaluationStatus", status);
    decision.putArray("messages");
    return decision;
  }

  private static void finding(ArrayNode findings, String severity, String message) {
    var finding = findings.addObject();
    finding.put("severity", severity);
    finding.put("message", message);
  }

  private static List<Message> messages(List<Finding> findings) {
    return listOf(findings).stream()
        .map(finding -> new Message(finding.severity() == null ? Message.ERROR : finding.severity(),
            finding.message(), finding.messageType(), finding.sourceId()))
        .toList();
  }

  private static <T> List<T> listOf(List<T> list) {
    return list == null ? List.of() : list;
  }
}
