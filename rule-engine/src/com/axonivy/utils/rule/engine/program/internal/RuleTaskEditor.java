package com.axonivy.utils.rule.engine.program.internal;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import com.axonivy.utils.rule.engine.dmn.DmnModelInfo;
import com.axonivy.utils.rule.engine.dmn.ProjectDmnFiles;
import com.axonivy.utils.rule.engine.dmn.UnsupportedTypes;
import com.axonivy.utils.rule.engine.mapping.DmnType;

import ch.ivyteam.ivy.application.project.Project;
import ch.ivyteam.ivy.process.program.ui.ProgramGroupBuilder;
import ch.ivyteam.ivy.process.program.ui.ProgramUiBuilder;
import ch.ivyteam.ivy.process.program.ui.ProgramWidget;
import ch.ivyteam.ivy.process.program.ui.select.SelectItem;

/**
 * The inscription mask of the Business Rule Task: the decision, the process data its inputs read and the fields its
 * results fill.
 * <p>The inscription API builds the mask without the configuration of the element, so the groups Input and Output
 * hold the fields of every choice of the dropdown. Their keys name the choice they belong to (see {@link Conf}): the
 * inscription view of the Designer shows the fields of the first selected decision only, each as a row with the name,
 * the type below it and the script field beside them. The field requires the Ivy type of the DMN type: the Designer
 * marks process data of another type.</p>
 * <p>The types are a text, a number and a truth value, see {@link DmnType}. An input or a result of another type says
 * so below its name, and its decision in the dropdown: the Business Rule Task does not evaluate it.</p>
 */
public class RuleTaskEditor {

  /** The inscription view of the Designer shows the icon of each group: a rule, data going in, results going out. */
  public static final String DECISION_GROUP = "Decision";
  public static final String INPUT_GROUP = "Input";
  public static final String OUTPUT_GROUP = "Output";
  public static final String DECISION_HELP = String.join("\n",
      "A decision of a .dmn file of this project.",
      "New file: Axon Ivy > New > DMN Rule in the menu of the project.");
  public static final String INPUT_HELP = String.join("\n",
      "The process data each input reads, e.g. in.order.amount.",
      "Every input needs one.");
  public static final String OUTPUT_HELP = String.join("\n",
      "The field each result fills, e.g. in.order.discount: a field, not a calculation.",
      "Empty: the result is not written.");
  /** Below the name of an input or a result of a type that is not supported, behind its type. */
  public static final String NOT_SUPPORTED = "not supported: use " + DmnType.DMN_NAMES;
  private static final String NO_TYPE = "no type";

  private record Model(ProjectDmnFiles.DmnFile file, String location, DmnModelInfo info, String parseError) {

    String name() {
      return file.model();
    }
  }

  /**
   * A mapping field of the mask: the name of an input or result, its type shown below the name, and the Ivy type the
   * field requires, if the DMN type has one.
   */
  private record Row(String key, String name, String help, Class<?> ivyType) {

    static Row of(String key, String name, String type) {
      return new Row(key, name, typeHelp(type), RuleTaskEditor.ivyType(type));
    }
  }

  /** What a choice of the decision dropdown maps: the inputs it reads and the results it gives. */
  private record Choice(List<Row> inputs, List<Row> outputs) {}

  public void editor(ProgramUiBuilder ui) {
    Project project = currentProject();
    List<Model> models = models(project);

    ui.group(DECISION_GROUP)
        .add(ui.multiSelect(Conf.DECISION)
            .label("DMN decision:")
            .items(decisions(models))
            .create())
        .add(ui.label(DECISION_HELP).multiline().create())
        .create();
    List<Choice> choices = models.stream().filter(model -> model.info() != null)
        .flatMap(model -> choices(model.name(), model.info()).stream()).toList();
    if (!choices.isEmpty()) {
      group(ui, INPUT_GROUP, INPUT_HELP, choices.stream().flatMap(choice -> choice.inputs().stream()).toList());
      group(ui, OUTPUT_GROUP, OUTPUT_HELP, choices.stream().flatMap(choice -> choice.outputs().stream()).toList());
    }
  }

  /** The same choices as the dropdown: each decision, and all decisions of a model with several. */
  private static List<Choice> choices(String model, DmnModelInfo info) {
    var choices = new ArrayList<Choice>();
    Map<String, String> inputTypes = info.inputTypes();
    for (var decision : info.decisions()) {
      String choice = Conf.choice(model, decision.name());
      choices.add(new Choice(
          decision.requiredInputs().stream()
              .map(input -> Row.of(Conf.inputKey(choice, input), input, inputTypes.get(input))).toList(),
          decision.outputs().stream()
              .map(output -> Row.of(Conf.outputKey(choice, decision.name(), output.name()), output.name(), output.type()))
              .toList()));
    }
    if (info.decisions().size() > 1) {
      choices.add(new Choice(
          info.inputs().stream()
              .map(input -> Row.of(Conf.inputKey(model, input.name()), input.name(), input.type())).toList(),
          info.decisions().stream().flatMap(decision -> decision.outputs().stream()
              .map(output -> new Row(Conf.outputKey(model, decision.name(), output.name()), output.name(),
                  typeHelp(output.type()) + " · " + decision.name(), ivyType(output.type()))))
              .toList()));
    }
    return choices;
  }

  private static void group(ProgramUiBuilder ui, String name, String help, List<Row> rows) {
    ProgramGroupBuilder group = ui.group(name).add(ui.label(help).multiline().create());
    rows.forEach(row -> group.add(field(ui, row)));
    group.create();
  }

  /** A field named like the input or result; its type is the help, which the Designer shows below the name. */
  private static ProgramWidget field(ProgramUiBuilder ui, Row row) {
    var field = ui.scriptField(row.key()).label(row.name());
    if (row.help() != null) {
      field.help(row.help());
    }
    if (row.ivyType() != null) {
      field.requireType(row.ivyType());
    }
    return field.create();
  }

  /** @return the type as a row shows it below the name: a type that is not supported says so, also no type at all */
  private static String typeHelp(String type) {
    if (DmnType.ofDmn(type).isPresent()) {
      return type;
    }
    return (type == null ? NO_TYPE : type) + " · " + NOT_SUPPORTED;
  }

  /** @return null for a type that is not supported: the field requires no type of its process data */
  private static Class<?> ivyType(String dmnType) {
    return DmnType.ofDmn(dmnType).map(DmnType::ivyType).orElse(null);
  }

  private static List<Model> models(Project project) {
    var models = new ArrayList<Model>();
    try {
      for (var file : ProjectDmnFiles.list(project)) {
        var dmn = ProjectDmnFiles.load(file);
        models.add(new Model(file, location(project, file), dmn.info(), dmn.parseError()));
      }
    } catch (RuntimeException ex) {
      // the editor must open, even if the files of the project cannot be listed
    }
    return models;
  }

  private static List<SelectItem> decisions(List<Model> models) {
    var items = new ArrayList<SelectItem>();
    for (var model : models) {
      String name = model.name();
      DmnModelInfo info = model.info();
      if (info == null) {
        items.add(SelectItem.of(name, name + " (cannot be read)", "⚠️", model.location() + " · " + model.parseError()));
        continue;
      }
      for (var decision : info.decisions()) {
        boolean supported = UnsupportedTypes.of(info, decision.requiredInputs(), List.of(decision)).isEmpty();
        items.add(SelectItem.of(name + Conf.SEPARATOR + decision.name(), name + " › " + decision.name(),
            supported ? "📋" : "⚠️",
            model.location() + remark(supported) + " · in: " + info.describeInputs(decision) + " · out: "
                + DmnModelInfo.describeOutputs(decision)));
      }
      if (info.decisions().size() > 1) {
        boolean supported = UnsupportedTypes.of(info).isEmpty();
        items.add(SelectItem.of(name, name + " › all decisions", supported ? "🗂️" : "⚠️",
            model.location() + remark(supported) + " · evaluates every decision of the model · in: "
                + DmnModelInfo.describe(info.inputNames(), info.inputTypes()) + " · out: "
                + info.decisions().stream().map(DmnModelInfo::describeOutputs).collect(Collectors.joining(", "))));
      }
    }
    return items;
  }

  /** @return what the dropdown says about a choice with a type that is not supported; nothing about any other */
  private static String remark(boolean supported) {
    return supported ? "" : " · has types that are " + NOT_SUPPORTED;
  }

  private static String location(Project project, ProjectDmnFiles.DmnFile file) {
    try {
      if (project != null && file.path().startsWith(project.directory())) {
        return file.relativePath(project.directory());
      }
    } catch (RuntimeException ex) {
      // fall through
    }
    return file.project() + "/" + file.path().getFileName();
  }

  private static Project currentProject() {
    try {
      return Project.current();
    } catch (RuntimeException ex) {
      return null;
    }
  }
}
