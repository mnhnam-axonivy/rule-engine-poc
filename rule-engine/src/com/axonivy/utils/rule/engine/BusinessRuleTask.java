package com.axonivy.utils.rule.engine;

import java.net.URI;

import com.axonivy.utils.rule.engine.program.internal.RuleTaskEditor;
import com.axonivy.utils.rule.engine.program.internal.RuleTaskExecutor;
import com.axonivy.utils.rule.engine.version.ModelDeployer;
import com.axonivy.utils.rule.engine.version.VersionStore;

import ch.ivyteam.ivy.application.project.Project;
import ch.ivyteam.ivy.environment.Ivy;
import ch.ivyteam.ivy.process.program.activity.AbortableExecution;
import ch.ivyteam.ivy.process.program.activity.ProgramExecutor;
import ch.ivyteam.ivy.process.program.element.ProgramIconDecorator;
import ch.ivyteam.ivy.process.program.exec.ProgramContext;
import ch.ivyteam.ivy.process.program.ui.ProgramEditorUi;
import ch.ivyteam.ivy.process.program.ui.ProgramUiBuilder;

/**
 * Business Rule Task: evaluates a DMN decision with process data, without code.
 * <p>The decision is evaluated by the DMN engine of the Kogito JIT executor, in this JVM. Each input reads the
 * process data chosen in the mapping, each result fills the field chosen there. An input without process data raises
 * a BPMN error, a result without a field is not written. DMN errors and timeouts raise BPMN errors.</p>
 */
public class BusinessRuleTask implements ProgramExecutor, ProgramEditorUi, ProgramIconDecorator {

  private interface Logs {
    String REGISTERED_LATER = "Rule engine: models are registered with the first evaluation: %s";
  }

  @Override
  public AbortableExecution newExecution() {
    return new AbortableExecution() {

      private volatile Thread worker;

      @Override
      public void execute(ProgramContext context) {
        worker = Thread.currentThread();
        try {
          new RuleTaskExecutor(context).execute();
        } finally {
          worker = null;
        }
      }

      @Override
      public void abort() {
        Thread running = worker;
        if (running != null) {
          running.interrupt();
        }
      }
    };
  }

  /**
   * On project start, e.g. after a deployment: the .dmn files of the project are stored as versions.
   * If they cannot be stored now, they are stored with the first evaluation.
   */
  @Override
  public void start() {
    try {
      Project project = Project.current();
      var config = RuleEngineConfig.fromVariables();
      if (project == null || !config.autoDeploy()) {
        return;
      }
      ModelDeployer.deployAll(project, RuleEngine.client(config), VersionStore.current());
    } catch (RuntimeException ex) {
      Ivy.log().debug(Logs.REGISTERED_LATER.formatted(ex.getMessage()));
    }
  }

  @Override
  public void editor(ProgramUiBuilder ui) {
    new RuleTaskEditor().editor(ui);
  }

  @Override
  public URI icon() {
    return URI.create("res:/webContent/logo/business-rule-task.png");
  }
}
