package com.axonivy.utils.rule.engine;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;

import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.axonivy.utils.rule.engine.engine.RuleEngineClient;
import com.axonivy.utils.rule.engine.engine.entity.Message;
import com.axonivy.utils.rule.engine.engine.exception.RuleEngineApiException;
import com.axonivy.utils.rule.engine.engine.exception.RuleEngineException;
import com.axonivy.utils.rule.engine.engine.exception.RuleEngineTimeoutException;
import com.axonivy.utils.rule.engine.test.mock.MockDmnEngine;
import com.axonivy.utils.rule.engine.test.mock.TestStore;

import ch.ivyteam.ivy.bpm.exec.client.IvyProcessTest;

@IvyProcessTest(enableWebServer = true)
class TestRuleEngineClient {

  private static final String DISCOUNT = TestStore.dmn("discount", "discount", "purchaseAmount", "type");

  @BeforeEach
  void setup() {
    MockDmnEngine.reset();
  }

  private static RuleEngineClient client() {
    return client(Duration.ofSeconds(3));
  }

  private static RuleEngineClient client(Duration timeout) {
    return RuleEngine.client(new RuleEngineConfig(timeout, true));
  }

  @Test
  void evaluate_sendsTheDmnFileAndTheInput() {
    MockDmnEngine.onEvaluate(call -> """
        {"decisionResults":[{"decisionId":"_d","decisionName":"discount","result":15,"evaluationStatus":"SUCCEEDED",
          "messages":[{"severity":"WARN","message":"careful","messageType":"SOME","sourceId":"_d"}]}],
         "messages":[{"severity":"WARN","message":"careful"}]}
        """);
    var input = new LinkedHashMap<String, Object>();
    input.put("purchaseAmount", 1500);
    input.put("type", null);

    var result = client().evaluate(DISCOUNT, input);

    assertThat(result.decisionNames()).containsExactly("discount");
    var decision = result.decision("discount").orElseThrow();
    assertThat(decision.succeeded()).isTrue();
    assertThat(decision.result()).isEqualTo(15);
    assertThat(decision.messages()).extracting(Message::message).containsExactly("careful");
    var call = MockDmnEngine.calls("evaluate").get(0);
    assertThat(call.dmn()).isEqualTo(DISCOUNT);
    assertThat(call.input().get("purchaseAmount").asInt()).isEqualTo(1500);
    assertThat(call.input().get("type").isNull()).as("null inputs are sent").isTrue();
  }

  @Test
  void validate_sendsTheDmnFile_andAnswersTheFindings() {
    MockDmnEngine.onValidate(call -> """
        [{"severity":"WARN","message":"Overlapping rules","messageType":"DECISION_TABLE_HITPOLICY_RECOMMENDER"},
         {"severity":"ERROR","message":"Missing output","sourceId":"_rule3"}]""");

    var result = client().validate(DISCOUNT);

    assertThat(result.valid()).isFalse();
    assertThat(result.messages()).extracting(Message::severity, Message::message, Message::sourceId)
        .containsExactly(tuple("WARN", "Overlapping rules", null), tuple("ERROR", "Missing output", "_rule3"));
    assertThat(MockDmnEngine.calls("validate").get(0).dmn()).isEqualTo(DISCOUNT);

    MockDmnEngine.reset();
    assertThat(client().validate(DISCOUNT).valid()).as("no findings").isTrue();
  }

  @Test
  void unreadableModel_becomesApiException() {
    MockDmnEngine.onEvaluate(call -> MockDmnEngine.unreadable("local part cannot be \"null\" when creating a QName"));
    assertThatThrownBy(() -> client().evaluate("<definitions/>", Map.of()))
        .isInstanceOfSatisfying(RuleEngineApiException.class, ex -> {
          assertThat(ex.statusCode()).isEqualTo(400);
          assertThat(ex.code()).isEqualTo(RuleEngineApiException.INVALID_MODEL);
          assertThat(ex.getMessage()).contains("cannot read the model").contains("QName");
        });

  }

  @Test
  void slowEngine_becomesTimeout() {
    MockDmnEngine.onEvaluate(call -> {
      sleep(3000);
      return MockDmnEngine.results("{}");
    });
    assertThatThrownBy(() -> client(Duration.ofSeconds(1)).evaluate(DISCOUNT, Map.of()))
        .isInstanceOf(RuleEngineTimeoutException.class)
        .hasMessageContaining("1000 ms");
  }

  @Test
  void engineFailure_becomesRuleEngineException() {
    MockDmnEngine.onEvaluate(call -> {
      throw new IllegalStateException("out of memory");
    });
    assertThatThrownBy(() -> client().evaluate(DISCOUNT, Map.of()))
        .isExactlyInstanceOf(RuleEngineException.class)
        .hasMessageContaining("out of memory");
  }

  private static void sleep(long millis) {
    try {
      Thread.sleep(millis);
    } catch (InterruptedException ex) {
      Thread.currentThread().interrupt();
    }
  }
}
