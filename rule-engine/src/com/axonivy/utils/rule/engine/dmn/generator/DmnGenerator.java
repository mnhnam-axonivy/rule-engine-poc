package com.axonivy.utils.rule.engine.dmn.generator;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Predicate;

import org.apache.commons.lang3.StringUtils;

import com.axonivy.utils.rule.engine.dmn.generator.DmnSpec.Field;
import com.axonivy.utils.rule.engine.mapping.DmnType;
import com.axonivy.utils.rule.engine.mapping.FeelNames;

/**
 * Generates a ready-to-edit DMN 1.5 model from fields, so the rule author only fills in rules: one input node per
 * input field, named like the field, and one decision with a decision table, a column per input and output and one
 * placeholder rule. The Business Rule Task maps each input and result to process data in its mask.
 * <p>The types are the ones of {@link DmnType}: a string, a number or a boolean per input and output.</p>
 */
public final class DmnGenerator {

  private static final String DMN_NAMESPACE = "https://www.omg.org/spec/DMN/20230324/MODEL/";
  private static final String FEEL_NAMESPACE = "https://www.omg.org/spec/DMN/20230324/FEEL/";
  private static final String DMNDI_NAMESPACE = "https://www.omg.org/spec/DMN/20230324/DMNDI/";
  private static final String DC_NAMESPACE = "http://www.omg.org/spec/DMN/20180521/DC/";
  private static final String DI_NAMESPACE = "http://www.omg.org/spec/DMN/20180521/DI/";
  private static final String MODEL_NAMESPACE_PREFIX = "https://axonivy.com/dmn/";
  private static final String EXPORTER = "Axon Ivy Designer";

  private static final int NODE_WIDTH = 160;
  private static final int NODE_HEIGHT = 80;
  private static final int NODE_GAP = 40;
  private static final int MARGIN = 60;
  private static final int DECISION_Y = 80;
  private static final int INPUT_Y = 300;

  /** The result of the placeholder rule: a neutral value of each type. */
  private static final Map<DmnType, String> PLACEHOLDERS = Map.of(
      DmnType.STRING, "\"\"", DmnType.NUMBER, "0", DmnType.BOOLEAN, "false");

  private final DmnSpec spec;
  private final String decision;
  /** The type of the result of the decision: the type of its single output, or the name of the structure of its outputs. */
  private final String resultType;
  private final Xml xml = new Xml();
  private final Ids ids = new Ids();

  private DmnGenerator(DmnSpec spec) {
    this.spec = spec;
    this.decision = decisionName(spec);
    this.resultType = spec.outputs().size() == 1
        ? spec.outputs().get(0).type().dmnName()
        : "t" + capitalize(decision);
  }

  /**
   * @return the model as DMN XML
   * @throws IllegalArgumentException if the model has no name, no input or no output, or two inputs or two outputs
   *           have the same name
   */
  public static String generate(DmnSpec spec) {
    return new DmnGenerator(normalize(spec)).write();
  }

  /**
   * The name of the decision. With a single output it is named like the output field, which is then the name of its
   * result; with several outputs like the model, returning a structure with one entry per output field. It is never
   * named like an input, nor like an entry of its structure: the mask of the Business Rule Task needs them apart.
   *
   * @param spec a normalized model, see {@link #normalize}
   */
  public static String decisionName(DmnSpec spec) {
    boolean single = spec.outputs().size() == 1;
    String name = single ? spec.outputs().get(0).name() : FeelNames.toFeelName(decapitalize(spec.modelName()));
    Set<String> taken = new HashSet<>();
    spec.inputs().forEach(input -> taken.add(input.name()));
    if (!single) {
      spec.outputs().forEach(output -> taken.add(output.name()));
    }
    return taken.contains(name) ? firstFreeName(name + "Result", taken::contains, "") : name;
  }

  /** @return the model with a trimmed name and with fields named as FEEL allows */
  public static DmnSpec normalize(DmnSpec spec) {
    String modelName = StringUtils.trimToEmpty(spec.modelName());
    if (modelName.isEmpty()) {
      throw new IllegalArgumentException("The model needs a name");
    }
    List<Field> inputs = normalize(spec.inputs(), "input");
    List<Field> outputs = normalize(spec.outputs(), "output");
    if (inputs.isEmpty() || outputs.isEmpty()) {
      throw new IllegalArgumentException("Select at least one input and one output field for model '" + modelName + "'");
    }
    return new DmnSpec(modelName, inputs, outputs, StringUtils.trimToNull(spec.description()));
  }

  private static List<Field> normalize(List<Field> fields, String kind) {
    var names = new HashSet<String>();
    var normalized = new ArrayList<Field>();
    for (Field field : fields) {
      String name = FeelNames.toFeelName(field.name());
      if (!names.add(name)) {
        throw new IllegalArgumentException("Duplicate " + kind + " field name '" + name + "'");
      }
      normalized.add(new Field(name, field.type()));
    }
    return normalized;
  }

  private String write() {
    xml.line("<?xml version=\"1.0\" encoding=\"UTF-8\"?>");
    writeDefinitions();
    writeResultType();
    writeInputs();
    writeDecision();
    writeDiagram();
    xml.close("definitions");
    return xml.toString();
  }

  private void writeDefinitions() {
    xml.open("definitions",
        "xmlns", DMN_NAMESPACE,
        "xmlns:dmndi", DMNDI_NAMESPACE,
        "xmlns:dc", DC_NAMESPACE,
        "xmlns:di", DI_NAMESPACE,
        "id", ids.of("definitions", spec.modelName()),
        "name", spec.modelName(),
        "namespace", MODEL_NAMESPACE_PREFIX + idName(spec.modelName()),
        "expressionLanguage", FEEL_NAMESPACE,
        "typeLanguage", FEEL_NAMESPACE,
        "exporter", EXPORTER);
    if (spec.description() != null) {
      xml.text("description", spec.description());
    }
  }

  /** With several outputs the decision gives a structure with one entry per output: the file defines its type. */
  private void writeResultType() {
    if (spec.outputs().size() < 2) {
      return;
    }
    xml.open("itemDefinition", "id", ids.of("type", resultType), "name", resultType, "isCollection", false);
    for (Field output : spec.outputs()) {
      xml.open("itemComponent", "id", ids.of("type", resultType + "_" + output.name()), "name", output.name(),
          "isCollection", false);
      xml.text("typeRef", output.type().dmnName());
      xml.close("itemComponent");
    }
    xml.close("itemDefinition");
  }

  private void writeInputs() {
    for (Field input : spec.inputs()) {
      xml.open("inputData", "id", ids.of("input", input.name()), "name", input.name());
      xml.empty("variable", "id", ids.of("input_var", input.name()), "name", input.name(),
          "typeRef", input.type().dmnName());
      xml.close("inputData");
    }
  }

  private void writeDecision() {
    xml.open("decision", "id", ids.of("decision", decision), "name", decision);
    xml.empty("variable", "id", ids.of("decision_var", decision), "name", decision, "typeRef", resultType);
    for (Field input : spec.inputs()) {
      xml.open("informationRequirement", "id", ids.of("requirement", input.name()));
      xml.empty("requiredInput", "href", "#" + ids.of("input", input.name()));
      xml.close("informationRequirement");
    }
    writeDecisionTable();
    xml.close("decision");
  }

  private void writeDecisionTable() {
    xml.open("decisionTable", "id", ids.of("table", decision), "hitPolicy", "FIRST");
    for (int number = 1; number <= spec.inputs().size(); number++) {
      Field input = spec.inputs().get(number - 1);
      xml.open("input", "id", ids.of("table_input", String.valueOf(number)), "label", input.name());
      xml.open("inputExpression", "id", ids.of("table_input_expression", String.valueOf(number)),
          "typeRef", input.type().dmnName());
      xml.text("text", input.name());
      xml.close("inputExpression");
      xml.close("input");
    }
    for (Field output : spec.outputs()) {
      String id = ids.of("table_output", output.name());
      if (spec.outputs().size() > 1) {
        xml.empty("output", "id", id, "name", output.name(), "typeRef", output.type().dmnName());
      } else {
        // a single output takes its type from the decision, a type reference here is flagged by the validator
        xml.empty("output", "id", id, "label", output.name());
      }
    }
    xml.empty("annotation", "name", "Description");
    writePlaceholderRule();
    xml.close("decisionTable");
  }

  /** The one rule of a new table: it matches everything and gives a neutral value for every output. */
  private void writePlaceholderRule() {
    xml.open("rule", "id", ids.of("rule", "1"));
    for (int number = 1; number <= spec.inputs().size(); number++) {
      xml.open("inputEntry", "id", ids.of("rule_1_input", String.valueOf(number)));
      xml.text("text", "-");
      xml.close("inputEntry");
    }
    for (Field output : spec.outputs()) {
      xml.open("outputEntry", "id", ids.of("rule_1_output", output.name()));
      xml.text("text", PLACEHOLDERS.get(output.type()));
      xml.close("outputEntry");
    }
    xml.open("annotationEntry");
    xml.text("text", "Placeholder: matches everything. Add your rules above this one.");
    xml.close("annotationEntry");
    xml.close("rule");
  }

  /** The diagram: the decision on top, its inputs in a row below it, each with an edge to the decision. */
  private void writeDiagram() {
    int inputs = spec.inputs().size();
    int totalWidth = inputs * NODE_WIDTH + (inputs - 1) * NODE_GAP;
    int decisionX = MARGIN + (totalWidth - NODE_WIDTH) / 2;
    xml.open("dmndi:DMNDI");
    xml.open("dmndi:DMNDiagram", "id", ids.of("diagram", spec.modelName()), "name", "Default DRD",
        "useAlternativeInputDataShape", false);
    String decisionId = ids.of("decision", decision);
    writeShape(decisionId, decisionX, DECISION_Y);
    for (int index = 0; index < inputs; index++) {
      Field input = spec.inputs().get(index);
      int x = MARGIN + index * (NODE_WIDTH + NODE_GAP);
      String inputId = ids.of("input", input.name());
      writeShape(inputId, x, INPUT_Y);
      xml.open("dmndi:DMNEdge",
          "id", ids.of("edge", input.name()),
          "dmnElementRef", ids.of("requirement", input.name()),
          "sourceElement", ids.of("shape", inputId),
          "targetElement", ids.of("shape", decisionId));
      xml.empty("di:waypoint", "x", x + NODE_WIDTH / 2, "y", INPUT_Y);
      xml.empty("di:waypoint", "x", decisionX + NODE_WIDTH / 2, "y", DECISION_Y + NODE_HEIGHT);
      xml.close("dmndi:DMNEdge");
    }
    xml.close("dmndi:DMNDiagram");
    xml.close("dmndi:DMNDI");
  }

  private void writeShape(String elementId, int x, int y) {
    xml.open("dmndi:DMNShape", "id", ids.of("shape", elementId), "dmnElementRef", elementId, "isCollapsed", false,
        "isListedInputData", false);
    xml.empty("dc:Bounds", "x", x, "y", y, "width", NODE_WIDTH, "height", NODE_HEIGHT);
    xml.close("dmndi:DMNShape");
  }

  private static String capitalize(String name) {
    return name.substring(0, 1).toUpperCase(Locale.ROOT) + name.substring(1);
  }

  private static String decapitalize(String name) {
    return name.substring(0, 1).toLowerCase(Locale.ROOT) + name.substring(1);
  }

  /** @return the wanted name, or the first of wanted2, wanted3 and so on that is not taken */
  private static String firstFreeName(String wanted, Predicate<String> isTaken, String separator) {
    String name = wanted;
    for (int number = 2; isTaken.test(name); number++) {
      name = wanted + separator + number;
    }
    return name;
  }

  /** @return the name for an XML id: ASCII letters, digits, "_" and "-" stay, every other character becomes "_" */
  private static String idName(String name) {
    var idName = new StringBuilder();
    name.codePoints().forEach(character -> idName.appendCodePoint(isIdCharacter(character) ? character : '_'));
    return idName.toString();
  }

  private static boolean isIdCharacter(int character) {
    return (character >= 'a' && character <= 'z') || (character >= 'A' && character <= 'Z')
        || (character >= '0' && character <= '9') || character == '_' || character == '-';
  }

  /**
   * Stable XML ids, so generating the same model twice gives the same file. Names that become the same id, e.g. names
   * of letters outside of ASCII, get a number: every id of the file is unique.
   */
  private static final class Ids {

    private final Map<String, String> byName = new HashMap<>();
    private final Set<String> taken = new HashSet<>();

    String of(String kind, String name) {
      String key = kind + '\u0000' + name;
      String id = byName.get(key);
      if (id == null) {
        id = firstFreeName("_" + kind + "_" + idName(name), taken::contains, "_");
        taken.add(id);
        byName.put(key, id);
      }
      return id;
    }
  }

  /** Writes indented XML. Attributes are given as pairs of a name and a value, and written in that order. */
  private static final class Xml {

    private final StringBuilder out = new StringBuilder();
    private int level;

    void line(String line) {
      out.append(line).append('\n');
    }

    void open(String element, Object... attributes) {
      indent().append('<').append(element).append(attributes(attributes)).append(">\n");
      level++;
    }

    void empty(String element, Object... attributes) {
      indent().append('<').append(element).append(attributes(attributes)).append("/>\n");
    }

    void text(String element, String text) {
      indent().append('<').append(element).append('>').append(escape(text)).append("</").append(element).append(">\n");
    }

    void close(String element) {
      level--;
      indent().append("</").append(element).append(">\n");
    }

    @Override
    public String toString() {
      return out.toString();
    }

    private StringBuilder indent() {
      return out.append("  ".repeat(level));
    }

    private static String attributes(Object... namesAndValues) {
      var attributes = new StringBuilder();
      for (int i = 0; i < namesAndValues.length; i += 2) {
        attributes.append(' ').append(namesAndValues[i]).append("=\"").append(escape(String.valueOf(namesAndValues[i + 1])))
            .append('"');
      }
      return attributes.toString();
    }

    private static String escape(String value) {
      return value.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;");
    }
  }
}
