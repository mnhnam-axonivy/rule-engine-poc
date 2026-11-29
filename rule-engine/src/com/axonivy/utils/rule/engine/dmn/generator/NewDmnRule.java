package com.axonivy.utils.rule.engine.dmn.generator;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

import org.apache.commons.lang3.StringUtils;

import com.axonivy.utils.rule.engine.dmn.ProjectDmnFiles;
import com.axonivy.utils.rule.engine.dmn.ProjectDmnFiles.DmnFile;
import com.axonivy.utils.rule.engine.mapping.DmnType;

import ch.ivyteam.ivy.application.project.Project;

/**
 * New DMN Rule: creates the .dmn file of a new rule in the dmn folder of a project, with a decision table for the
 * chosen fields. That is work of the Designer: a project that an engine keeps packed takes no file.
 */
public final class NewDmnRule {

  private static final String TEMPLATE_DESCRIPTION = "Rename the input and the output, add your rules, then map them "
      + "to process data in the Business Rule Task.";

  /**
   * @param model the name of the model: the name of its file
   * @param decision the name of its decision, as a Business Rule Task selects it
   * @param file the new file
   */
  public record Created(String model, String decision, Path file) {}

  private NewDmnRule() {}

  /** @return the name of the model for a typed name: without blanks around it and without the extension .dmn */
  public static String modelName(String typed) {
    String name = StringUtils.trimToEmpty(typed);
    boolean hasExtension = name.toLowerCase(Locale.ROOT).endsWith(ProjectDmnFiles.DMN_EXTENSION);
    return hasExtension ? name.substring(0, name.length() - ProjectDmnFiles.DMN_EXTENSION.length()) : name;
  }

  /**
   * The name of a model is the name of its file, as the Business Rule Task finds it.
   *
   * @return whether the name has only letters and digits of ASCII, ".", "_" and "-", the first of them a letter or a
   *         digit
   */
  public static boolean isValidName(String name) {
    if (name == null || name.isEmpty() || !isLetterOrDigit(name.charAt(0))) {
      return false;
    }
    return name.chars().allMatch(character -> isLetterOrDigit(character) || character == '.' || character == '_'
        || character == '-');
  }

  private static boolean isLetterOrDigit(int character) {
    return (character >= 'a' && character <= 'z') || (character >= 'A' && character <= 'Z')
        || (character >= '0' && character <= '9');
  }

  /**
   * @return a .dmn file of that name in any folder of the project or of a project it requires: the Business Rule Task
   *         sees only one model of a name
   */
  public static Optional<DmnFile> existing(Project project, String model) {
    ProjectDmnFiles.refresh();
    return ProjectDmnFiles.find(project, model);
  }

  /** @return whether the project takes a new file: it is a folder of the Designer, not a packed project of an engine */
  public static boolean canCreateIn(Project project) {
    return project != null && project.directory() != null && Files.isDirectory(project.directory());
  }

  /** @return a table with one input and one output to rename, for a rule whose fields are not chosen */
  public static DmnSpec template(String model) {
    return new DmnSpec(model, List.of(new DmnSpec.Field("input", DmnType.STRING)),
        List.of(new DmnSpec.Field("output", DmnType.STRING)), TEMPLATE_DESCRIPTION);
  }

  /**
   * @param spec the model: its name is the name of the file
   * @throws IllegalArgumentException if the name is not valid or taken, or the model cannot be generated, see
   *           {@link DmnGenerator#generate}
   * @throws IllegalStateException if the project takes no file, or the file cannot be written
   */
  public static Created create(Project project, DmnSpec spec) {
    String model = modelName(spec.modelName());
    if (!isValidName(model)) {
      throw new IllegalArgumentException("'" + model + "' is no name for a DMN rule: only letters, digits, \"-\", \"_\" "
          + "and \".\" are allowed, and it starts with a letter or a digit.");
    }
    if (!canCreateIn(project)) {
      throw new IllegalStateException("A DMN rule is created in a project of the Designer, not in a deployed project.");
    }
    var existing = existing(project, model);
    if (existing.isPresent()) {
      throw new IllegalArgumentException("A DMN rule named '" + model + "' exists already: " + existing.get().path());
    }
    DmnSpec named = DmnGenerator.normalize(new DmnSpec(model, spec.inputs(), spec.outputs(), spec.description()));
    Path file = project.directory().resolve(ProjectDmnFiles.DMN_FOLDER).resolve(model + ProjectDmnFiles.DMN_EXTENSION);
    try {
      Files.createDirectories(file.getParent());
      // never replaces a file, e.g. one that differs only in upper and lower case on Windows
      Files.writeString(file, DmnGenerator.generate(named), StandardCharsets.UTF_8, StandardOpenOption.CREATE_NEW);
    } catch (IOException | UnsupportedOperationException | SecurityException ex) {
      throw new IllegalStateException("Cannot write " + file + ": " + ex.getMessage(), ex);
    }
    ProjectDmnFiles.refresh();
    return new Created(model, DmnGenerator.decisionName(named), file);
  }
}
