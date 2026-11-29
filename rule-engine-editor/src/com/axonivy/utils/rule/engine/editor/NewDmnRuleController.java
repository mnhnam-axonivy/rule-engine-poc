package com.axonivy.utils.rule.engine.editor;

import java.io.Serializable;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.stream.Collectors;

import org.apache.commons.lang3.StringUtils;

import com.axonivy.utils.rule.engine.dmn.generator.DataClassFields;
import com.axonivy.utils.rule.engine.dmn.generator.DmnSpec;
import com.axonivy.utils.rule.engine.dmn.generator.NewDmnRule;
import com.axonivy.utils.rule.engine.editor.RuleEditorController.Notice;
import com.axonivy.utils.rule.engine.mapping.FeelNames;

import ch.ivyteam.ivy.application.app.Application;
import ch.ivyteam.ivy.application.project.Project;
import ch.ivyteam.ivy.environment.Ivy;

/**
 * The dialog NewDmnRule: a new rule for a project of the Designer. It asks for the name of the rule and for the fields
 * of the data classes that become its inputs and outputs, and writes dmn/&lt;name&gt;.dmn with a decision table for
 * them. The connector generates the file and says which types of fields it supports, see {@link NewDmnRule}.
 */
public class NewDmnRuleController implements Serializable {

  private static final long serialVersionUID = 1L;
  private static final String CMS = "/Dialogs/com/axonivy/utils/rule/engine/editor/NewDmnRule/";

  /** An entry of the lists Inputs and Outputs: a field of a data class. One of another type cannot be chosen. */
  public record Option(String id, String label, boolean supported) implements Serializable {}

  /** A chosen field with its data class, for a message. */
  private record Chosen(String label, DmnSpec.Field field) {}

  private final List<String> projects = new ArrayList<>();
  private String project;
  private String name;
  private List<DataClassFields.Field> fields = List.of();
  private List<String> inputs = new ArrayList<>();
  private List<String> outputs = new ArrayList<>();
  private final List<Notice> notices = new ArrayList<>();

  private NewDmnRuleController() {}

  /** @param project the project that gets the rule, by its name; null leaves the choice to the dialog */
  public static NewDmnRuleController open(String project) {
    var rule = new NewDmnRuleController();
    writableProjects().map(Project::name).sorted().forEach(rule.projects::add);
    if (rule.projects.isEmpty()) {
      rule.notice("warn", cms("Messages/NoProject"));
    }
    if (rule.projects.contains(project)) {
      rule.project = project;
    } else if (rule.projects.size() == 1) {
      rule.project = rule.projects.get(0);
    }
    rule.loadFields();
    return rule;
  }

  /** Another project has other data classes: its fields are listed, the chosen ones are gone. */
  public void projectChanged() {
    notices.clear();
    inputs = new ArrayList<>();
    outputs = new ArrayList<>();
    loadFields();
  }

  /** Writes the file with a decision table for the chosen fields. */
  public void create() {
    notices.clear();
    List<Chosen> chosenInputs = chosen(inputs);
    List<Chosen> chosenOutputs = chosen(outputs);
    String problem = problemOf(chosenInputs, chosenOutputs);
    if (problem != null) {
      notice("error", problem);
      return;
    }
    String description = cms("Description", labels(chosenInputs), labels(chosenOutputs));
    create(model -> new DmnSpec(model, fieldsOf(chosenInputs), fieldsOf(chosenOutputs), description));
  }

  /** Writes the file with a table of one input and one output, to rename in the DMN editor. */
  public void createEmpty() {
    notices.clear();
    create(NewDmnRule::template);
  }

  private void create(java.util.function.Function<String, DmnSpec> specOf) {
    Optional<Project> target = selectedProject();
    if (target.isEmpty()) {
      notice("error", cms("Messages/NoProjectChosen"));
      return;
    }
    String model = NewDmnRule.modelName(name);
    if (!NewDmnRule.isValidName(model)) {
      notice("error", cms("Messages/InvalidName"));
      return;
    }
    var existing = NewDmnRule.existing(target.get(), model);
    if (existing.isPresent()) {
      notice("error", cms("Messages/NameTaken", model, existing.get().project(), existing.get().path().getFileName()));
      return;
    }
    try {
      var created = NewDmnRule.create(target.get(), specOf.apply(model));
      String file = target.get().directory().relativize(created.file()).toString().replace('\\', '/');
      notice("info", cms("Messages/Created", file, target.get().name(), created.decision()));
      name = null;
      inputs = new ArrayList<>();
      outputs = new ArrayList<>();
    } catch (IllegalArgumentException | IllegalStateException ex) {
      notice("error", ex.getMessage());
    }
  }

  /** @return why the chosen fields cannot become a DMN rule, or null if they can */
  private static String problemOf(List<Chosen> inputs, List<Chosen> outputs) {
    if (inputs.isEmpty() || outputs.isEmpty()) {
      return cms("Messages/NoFields");
    }
    String input = duplicateName(inputs);
    if (input != null) {
      return cms("Messages/DuplicateInput", input);
    }
    String output = duplicateName(outputs);
    if (output != null) {
      return cms("Messages/DuplicateOutput", output);
    }
    return inputs.stream().filter(outputs::contains).findFirst()
        .map(both -> cms("Messages/InputAndOutput", both.label())).orElse(null);
  }

  /** @return a name that two of the fields have as input or output of the DMN, or null */
  private static String duplicateName(List<Chosen> chosen) {
    var names = new HashSet<String>();
    return chosen.stream().map(each -> FeelNames.toFeelName(each.field().name()))
        .filter(name -> !names.add(name)).findFirst().orElse(null);
  }

  /**
   * @return the fields with these ids, in their order: it is the order of the columns. Only a field of a supported
   *         type has a DMN type: no other one can be chosen.
   */
  private List<Chosen> chosen(List<String> ids) {
    return ids.stream().distinct()
        .flatMap(id -> fields.stream().filter(field -> field.id().equals(id) && field.isSupported()).limit(1))
        .map(field -> new Chosen(field.dataClass() + "." + field.name(), new DmnSpec.Field(field.name(), field.dmnType())))
        .toList();
  }

  private static List<DmnSpec.Field> fieldsOf(List<Chosen> chosen) {
    return chosen.stream().map(Chosen::field).toList();
  }

  private static String labels(List<Chosen> chosen) {
    return chosen.stream().map(Chosen::label).collect(Collectors.joining(", "));
  }

  private void loadFields() {
    fields = selectedProject().map(DataClassFields::of).orElse(List.of());
  }

  private Optional<Project> selectedProject() {
    return writableProjects().filter(candidate -> candidate.name().equals(project)).findFirst();
  }

  /** The projects of the application that take a new file: the ones of the Designer. */
  private static java.util.stream.Stream<Project> writableProjects() {
    return Application.current().projects().all().filter(NewDmnRule::canCreateIn);
  }

  private void notice(String severity, String text) {
    notices.add(new Notice(severity, text));
  }

  private static String cms(String key, Object... params) {
    return params.length == 0 ? Ivy.cms().co(CMS + key) : Ivy.cms().co(CMS + key, List.of(params));
  }

  /** @return the fields of the data classes of the project and of the projects it requires, as the lists show them */
  public List<Option> getOptions() {
    String unsupported = cms("UnsupportedType");
    return fields.stream().map(field -> {
      String label = field.dataClass() + "." + field.name() + " · " + field.type();
      return new Option(field.id(), field.isSupported() ? label : unsupported + " " + label, field.isSupported());
    }).toList();
  }

  public List<String> getProjects() {
    return projects;
  }

  public String getProject() {
    return project;
  }

  public void setProject(String project) {
    this.project = StringUtils.trimToNull(project);
  }

  public String getName() {
    return name;
  }

  public void setName(String name) {
    this.name = name;
  }

  public List<String> getInputs() {
    return inputs;
  }

  public void setInputs(List<String> inputs) {
    this.inputs = inputs == null ? new ArrayList<>() : new ArrayList<>(inputs);
  }

  public List<String> getOutputs() {
    return outputs;
  }

  public void setOutputs(List<String> outputs) {
    this.outputs = outputs == null ? new ArrayList<>() : new ArrayList<>(outputs);
  }

  public List<Notice> getNotices() {
    return notices;
  }
}
