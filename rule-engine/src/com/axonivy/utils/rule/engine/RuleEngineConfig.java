package com.axonivy.utils.rule.engine;

import java.time.Duration;

import com.axonivy.utils.rule.engine.utils.IvyVar;

/**
 * The settings of the rule engine connector, read from the variables <code>RuleEngine.*</code>.
 */
public record RuleEngineConfig(
    Duration timeout,
    boolean autoDeploy) {

  public interface Var {
    String TIMEOUT_SECONDS = "RuleEngine.TimeoutSeconds";
    String AUTO_DEPLOY = "RuleEngine.AutoDeploy";
  }

  private static final double DEFAULT_TIMEOUT_SECONDS = 10;
  private static final boolean DEFAULT_AUTO_DEPLOY = true;

  public static RuleEngineConfig fromVariables() {
    double timeoutSeconds = IvyVar.decimal(Var.TIMEOUT_SECONDS, DEFAULT_TIMEOUT_SECONDS);
    return new RuleEngineConfig(seconds(timeoutSeconds <= 0 ? DEFAULT_TIMEOUT_SECONDS : timeoutSeconds),
        IvyVar.bool(Var.AUTO_DEPLOY, DEFAULT_AUTO_DEPLOY));
  }

  public static Duration seconds(Number seconds) {
    return Duration.ofMillis(Math.max(1, Math.round(seconds.doubleValue() * 1000)));
  }
}
