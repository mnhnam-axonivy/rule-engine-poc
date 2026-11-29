package com.axonivy.utils.rule.engine;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.axonivy.utils.rule.engine.dmn.DmnModelInfo;
import com.axonivy.utils.rule.engine.dmn.ProjectDmnFiles;
import com.axonivy.utils.rule.engine.editor.NewDmnRuleController;
import com.axonivy.utils.rule.engine.editor.NewDmnRuleController.Option;
import com.axonivy.utils.rule.engine.editor.RuleEditorController.Notice;

import ch.ivyteam.ivy.application.project.Project;
import ch.ivyteam.ivy.bpm.exec.client.IvyProcessTest;
import ch.ivyteam.ivy.environment.Ivy;

/**
 * The dialog NewDmnRule of rule-engine-editor without its page: what it offers, what it refuses and the file it
 * creates in the project. The Designer opens its process start with the project of the menu New DMN Rule was chosen
 * in. {@link NewDmnRuleWebIT} opens the page itself on a real engine.
 */
@IvyProcessTest(enableWebServer = true)
class TestNewDmnRuleDialog {

  private static final String MODEL = "zz-new-rule-of-a-dialog-test";

  /** The name of this project, and the ids of the fields of its data classes TestData and Customer. */
  private String project;
  private String testData;
  private String customer;
  private Path file;

  @BeforeEach
  void noFileOfAnEarlierRun() throws IOException {
    project = Project.current().name();
    testData = project + ":com.axonivy.utils.rule.engine.test.TestData.";
    customer = project + ":com.axonivy.utils.rule.engine.test.Customer.";
    file = Project.current().directory().resolve("dmn/" + MODEL + ".dmn");
    Files.deleteIfExists(file);
  }

  @AfterEach
  void removeTheFile() throws IOException {
    Files.deleteIfExists(file);
    ProjectDmnFiles.refresh();
  }

  @Test
  void offersTheFieldsOfTheProject_andMarksTheOnesOfAnotherType() {
    var rule = NewDmnRuleController.open(project);

    assertThat(rule.getProjects()).as("the projects of the Designer").contains(project);
    assertThat(rule.getProject()).isEqualTo(project);
    assertThat(rule.getNotices()).isEmpty();
    assertThat(rule.getOptions()).contains(
        new Option(testData + "amount", "TestData.amount · Number", true),
        new Option(customer + "vip", "Customer.vip · Boolean", true),
        new Option(testData + "orderDate", "(unsupported type) TestData.orderDate · Date", false),
        new Option(testData + "positions", "(unsupported type) TestData.positions · List<Address>", false));
    assertThat(rule.getOptions()).extracting(Option::label).as("a data class of the required project rule-engine-demo")
        .contains("Invoice.orderAmount · BigDecimal");
  }

  @Test
  void projectThatIsNotInTheDesigner_leavesTheChoiceToTheDialog() {
    var rule = NewDmnRuleController.open("no-such-project");

    assertThat(rule.getProjects()).doesNotContain("no-such-project");
    if (rule.getProjects().size() > 1) {
      assertThat(rule.getProject()).isNull();
      assertThat(rule.getOptions()).isEmpty();
      rule.setName(MODEL);
      rule.createEmpty();
      assertThat(rule.getNotices()).extracting(Notice::text).containsExactly("Choose the project that gets the rule.");
    }
    assertThat(file).doesNotExist();
  }

  @Test
  void createsTheFileWithATableForTheChosenFields() {
    var rule = NewDmnRuleController.open(project);
    rule.setName(MODEL + ".dmn");
    rule.setInputs(List.of(testData + "amount", customer + "vip"));
    rule.setOutputs(List.of(testData + "discount", testData + "nextStep"));

    rule.create();

    assertThat(rule.getNotices()).singleElement().satisfies(notice -> {
      assertThat(notice.severity()).isEqualTo("info");
      assertThat(notice.text()).isEqualTo("Created dmn/" + MODEL + ".dmn in project " + project
          + ", with the decision zz_new_rule_of_a_dialog_test. Open the file to write its rules, then select its "
          + "decision in a Business Rule Task and map it.");
    });
    assertThat(file).exists();
    DmnModelInfo info = ProjectDmnFiles.load(ProjectDmnFiles.find(Project.current(), MODEL).orElseThrow()).info();
    assertThat(info.describeInputs(info.decisions().get(0))).isEqualTo("amount (number), vip (boolean)");
    assertThat(DmnModelInfo.describeOutputs(info.decisions().get(0))).isEqualTo("discount (number), nextStep (string)");
    assertThat(file).content().contains("Created with New DMN Rule. Inputs: TestData.amount, Customer.vip. "
        + "Outputs: TestData.discount, TestData.nextStep.");
    assertThat(rule.getName()).as("ready for the next rule").isNull();
    assertThat(rule.getInputs()).isEmpty();
  }

  @Test
  void emptyTable_hasOneInputAndOneOutputToRename() {
    var rule = NewDmnRuleController.open(project);
    rule.setName(MODEL);

    rule.createEmpty();

    assertThat(rule.getNotices()).extracting(Notice::severity).containsExactly("info");
    DmnModelInfo info = ProjectDmnFiles.load(ProjectDmnFiles.find(Project.current(), MODEL).orElseThrow()).info();
    assertThat(info.inputTypes()).containsExactly(org.assertj.core.api.Assertions.entry("input", "string"));
    assertThat(info.decisions()).extracting(DmnModelInfo.Decision::name).containsExactly("output");
  }

  @Test
  void refusesANameThatIsNotValidOrTaken_andFieldsThatMakeNoTable() {
    var rule = NewDmnRuleController.open(project);
    rule.setInputs(List.of(testData + "amount"));
    rule.setOutputs(List.of(testData + "discount"));

    rule.setName("new rule");
    rule.create();
    assertThat(texts(rule)).singleElement().asString().startsWith("Enter a name for the rule");

    rule.setName("discount");
    rule.create();
    assertThat(texts(rule)).containsExactly("A DMN rule named discount exists already: discount.dmn in project "
        + project + ". Choose another name, the Business Rule Task sees only one of them.");

    rule.setName(MODEL);
    rule.setOutputs(List.of());
    rule.create();
    assertThat(texts(rule)).containsExactly("Choose at least one input and one output field.");

    rule.setOutputs(List.of(testData + "orderDate"));
    rule.create();
    assertThat(texts(rule)).as("a field of another type is no output").containsExactly("Choose at least one input and one output field.");

    rule.setOutputs(List.of(testData + "amount"));
    rule.create();
    assertThat(texts(rule)).containsExactly("TestData.amount is chosen as input and as output. Choose it on one side only.");
    assertThat(file).doesNotExist();
  }

  /** The extension of the Designer opens this link: the project, the id of the process and the name of its start. */
  @Test
  void processStart_hasTheLinkTheDesignerOpens() {
    String link = Ivy.wf().findProcessStartsBySignature("newDmnRule(String)").stream().findFirst().orElseThrow()
        .getLink().getRelative();

    assertThat(link).endsWith("/pro/rule-engine-editor/19AD5F5ADD0C0001/newDmnRule.ivp");
  }

  private static List<String> texts(NewDmnRuleController rule) {
    return rule.getNotices().stream().map(Notice::text).toList();
  }
}
