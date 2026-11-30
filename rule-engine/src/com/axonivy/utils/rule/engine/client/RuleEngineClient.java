package com.axonivy.utils.rule.engine.client;

import java.time.Duration;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

import org.apache.commons.lang3.StringUtils;

import com.axonivy.utils.rule.engine.api.Message;
import com.axonivy.utils.rule.engine.api.ValidationResult;
import com.axonivy.utils.rule.engine.client.exception.RuleEngineException;
import com.axonivy.utils.rule.engine.client.exception.RuleEngineTimeoutException;
import com.axonivy.utils.rule.engine.client.internal.JitDmnEngine;

/**
 * Checks and evaluates DMN files with a {@link DmnEngine}, by default the DMN engine of the Kogito JIT executor, in
 * this JVM. A call that takes longer than the timeout fails with a {@link RuleEngineTimeoutException}.
 */
public class RuleEngineClient {

  private static final Duration DEFAULT_TIMEOUT = Duration.ofSeconds(10);
  private static final String TIMEOUT = "The DMN engine did not answer within %d ms.";
  private static final String ABORTED = "The call to the DMN engine was aborted.";
  private static final String FAILED = "The DMN engine failed: %s";
  private static final ExecutorService CALLS = Executors.newCachedThreadPool(Thread.ofPlatform()
      .name("rule-engine-dmn-", 1)
      .daemon()
      .factory());

  private final DmnEngine engine;
  private final Duration timeout;

  private RuleEngineClient(Builder builder) {
    this.engine = builder.engine == null ? new JitDmnEngine() : builder.engine;
    this.timeout = builder.timeout == null ? DEFAULT_TIMEOUT : builder.timeout;
  }

  public static Builder builder() {
    return new Builder();
  }

  public ValidationResult validate(String dmn) {
    var messages = call(() -> engine.validate(dmn == null ? "" : dmn));
    return new ValidationResult(messages.stream().noneMatch(Message::isError), messages);
  }

  /**
   * @throws com.axonivy.utils.rule.engine.client.exception.RuleEngineApiException INVALID_MODEL if the engine cannot
   *         read the DMN file
   */
  public DmnResult evaluate(String dmn, Map<String, Object> input) {
    return call(() -> engine.evaluate(dmn, input == null ? Map.of() : input));
  }

  private <T> T call(Callable<T> call) {
    Future<T> future = CALLS.submit(call);
    try {
      return future.get(timeout.toMillis(), TimeUnit.MILLISECONDS);
    } catch (TimeoutException ex) {
      future.cancel(true);
      throw new RuleEngineTimeoutException(TIMEOUT.formatted(timeout.toMillis()), ex);
    } catch (InterruptedException ex) {
      future.cancel(true);
      Thread.currentThread().interrupt();
      throw new RuleEngineTimeoutException(ABORTED, ex);
    } catch (ExecutionException ex) {
      if (ex.getCause() instanceof RuleEngineException known) {
        throw known;
      }
      Throwable cause = ex.getCause();
      throw new RuleEngineException(FAILED.formatted(StringUtils.defaultIfBlank(cause.getMessage(), cause.toString())),
          cause);
    }
  }

  public static final class Builder {

    private DmnEngine engine;
    private Duration timeout;

    private Builder() {}

    /** @param engine null for the DMN engine of the Kogito JIT executor */
    public Builder engine(DmnEngine engine) {
      this.engine = engine;
      return this;
    }

    public Builder timeout(Duration timeout) {
      this.timeout = timeout;
      return this;
    }

    public RuleEngineClient build() {
      return new RuleEngineClient(this);
    }
  }
}
