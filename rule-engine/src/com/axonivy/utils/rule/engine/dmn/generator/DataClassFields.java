package com.axonivy.utils.rule.engine.dmn.generator;

import java.io.IOException;
import java.io.Serializable;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Stream;

import com.axonivy.utils.rule.engine.client.internal.JsonConverter;
import com.axonivy.utils.rule.engine.dmn.ProjectDmnFiles;
import com.axonivy.utils.rule.engine.mapping.DmnType;

import ch.ivyteam.ivy.application.project.Project;
import ch.ivyteam.ivy.environment.Ivy;
import tools.jackson.databind.JsonNode;

/**
 * The fields of the data classes of a project and of the projects it requires: what New DMN Rule offers as inputs and
 * outputs. They are read from the .d.json files of the dataclass folders, so a new data class is there before it is
 * built. A field of a type that is not supported is listed too, see {@link DmnType}: it cannot become an input or an
 * output.
 */
public final class DataClassFields {

  private static final String FOLDER = "dataclass";
  private static final String EXTENSION = ".d.json";
  /** The type of a field that declares none. */
  private static final String DEFAULT_TYPE = "String";

  /**
   * @param id the field among all fields: its project, its data class and its name
   * @param dataClass the simple name of its data class
   * @param namespace the package of its data class
   * @param type the declared type without packages, e.g. <code>List&lt;Address&gt;</code>
   * @param dmnType the DMN type of the field; null if its type is not supported
   */
  public record Field(String id, String name, String dataClass, String namespace, String project, String type,
      DmnType dmnType) implements Serializable {

    public boolean isSupported() {
      return dmnType != null;
    }
  }

  private DataClassFields() {}

  /** @return the fields of the data classes of the project, then of the projects it requires */
  public static List<Field> of(Project project) {
    if (project == null) {
      return List.of();
    }
    var fields = new ArrayList<Field>();
    Stream.concat(Stream.of(project), project.allRequiredProjects())
        .forEach(source -> fields.addAll(of(source.name(), source.directory())));
    return fields;
  }

  /**
   * @param project the name of the project
   * @param directory where its files are: its folder, or its .iar file
   * @return the fields of the data classes of that one project, in the order of their files
   */
  public static List<Field> of(String project, Path directory) {
    Path root = ProjectDmnFiles.root(directory);
    Path folder = root == null ? null : root.resolve(FOLDER);
    if (folder == null || !Files.isDirectory(folder)) {
      return List.of();
    }
    var fields = new ArrayList<Field>();
    try (Stream<Path> paths = Files.walk(folder)) {
      paths.filter(path -> path.getFileName() != null && path.getFileName().toString().endsWith(EXTENSION))
          .filter(Files::isRegularFile)
          .sorted()
          .forEach(file -> fields.addAll(read(project, file)));
    } catch (IOException | RuntimeException ex) {
      Ivy.log().warn("Cannot list the data classes of project " + project, ex);
    }
    return fields;
  }

  private static List<Field> read(String project, Path file) {
    try {
      return parse(project, Files.readString(file, StandardCharsets.UTF_8));
    } catch (IOException | RuntimeException ex) {
      Ivy.log().warn("Cannot read the data class " + file, ex);
      return List.of();
    }
  }

  /**
   * @param json the content of a .d.json file
   * @return the fields of its data class; none if the file names no data class
   */
  public static List<Field> parse(String project, String json) {
    JsonNode content = JsonConverter.mapper().readTree(json);
    String simpleName = text(content, "simpleName");
    if (simpleName.isEmpty()) {
      return List.of();
    }
    String namespace = text(content, "namespace");
    String qualifiedName = namespace.isEmpty() ? simpleName : namespace + "." + simpleName;
    var fields = new ArrayList<Field>();
    JsonNode declared = content.get("fields");
    if (declared != null) {
      for (JsonNode field : declared) {
        String name = text(field, "name");
        if (!name.isEmpty()) {
          String type = text(field, "type").isEmpty() ? DEFAULT_TYPE : text(field, "type");
          fields.add(new Field(project + ":" + qualifiedName + "." + name, name, simpleName, namespace, project,
              displayType(type), DmnType.ofName(type).orElse(null)));
        }
      }
    }
    return fields;
  }

  /** @return the declared type without packages, e.g. List&lt;Address&gt; for java.util.List&lt;com.acme.Address&gt; */
  static String displayType(String declared) {
    var display = new StringBuilder();
    var name = new StringBuilder();
    for (char character : declared.toCharArray()) {
      if (isTypeNameCharacter(character)) {
        name.append(character);
      } else {
        display.append(simpleName(name)).append(character);
        name.setLength(0);
      }
    }
    return display.append(simpleName(name)).toString();
  }

  private static boolean isTypeNameCharacter(char character) {
    return (character >= 'a' && character <= 'z') || (character >= 'A' && character <= 'Z')
        || (character >= '0' && character <= '9') || character == '_' || character == '$' || character == '.';
  }

  private static String simpleName(CharSequence qualifiedName) {
    String name = qualifiedName.toString();
    return name.substring(name.lastIndexOf('.') + 1);
  }

  private static String text(JsonNode node, String property) {
    JsonNode value = node.get(property);
    return value == null || !value.isString() ? "" : value.asString().strip();
  }
}
