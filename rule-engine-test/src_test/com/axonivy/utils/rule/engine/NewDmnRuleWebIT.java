package com.axonivy.utils.rule.engine;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.CookieManager;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpResponse.BodyHandlers;
import java.time.Duration;

import org.junit.jupiter.api.Test;

/**
 * The page of the dialog NewDmnRule on a real Axon Ivy Engine: its process start answers with the page and its texts.
 * <p>Run with {@code mvn verify -Pweb.test}: the build starts an engine of its own and deploys this project with the
 * projects it requires, rule-engine-editor among them. That engine keeps its projects packed, so no project takes a
 * new file there, and the page says so: a rule is created in the Designer. What the dialog does with a project of the
 * Designer is tested without the page, in {@link TestNewDmnRuleDialog}.</p>
 */
class NewDmnRuleWebIT {

  /** process/NewDmnRule.p.json of the project rule-engine-editor: the link the extension of the Designer opens */
  private static final String START = "/pro/rule-engine-editor/19AD5F5ADD0C0001/newDmnRule.ivp";

  private static final HttpClient HTTP = HttpClient.newBuilder()
      .cookieHandler(new CookieManager())
      .followRedirects(HttpClient.Redirect.ALWAYS)
      .connectTimeout(Duration.ofSeconds(10))
      .build();

  @Test
  void startOpensTheDialog_andAnEngineTakesNoNewRule() throws Exception {
    HttpResponse<String> page = HTTP.send(HttpRequest.newBuilder(URI.create(start() + "?project=rule-engine-test"))
        .timeout(Duration.ofSeconds(90)).GET().build(), BodyHandlers.ofString());

    assertThat(page.statusCode()).as("%s%n%s", page.uri(), page.body()).isEqualTo(200);
    assertThat(page.body()).as("the texts of the dialog, from the CMS")
        .contains("New DMN Rule")
        .contains("Fields of the types String, Number and Boolean can be chosen")
        .contains("The fields the decision reads.")
        .contains("The fields the decision fills.")
        .contains("Create decision table")
        .contains("Create empty table");
    assertThat(page.body()).as("the projects of an engine are packed")
        .contains("No project of this application takes a new file. A DMN rule is created in a project of the Designer.");
  }

  /** @return the link of the process start on the test engine */
  private static String start() {
    String url = System.getProperty("test.engine.url", "http://localhost:8080/");
    String engine = url.endsWith("/") ? url : url + "/";
    return engine + System.getProperty("test.engine.app", "rule-engine-test") + START;
  }
}
