package com.axonivy.utils.rule.engine.mapping;

import java.util.Set;

/**
 * Turns field names into names that are safe in FEEL expressions, and back. New DMN Rule names an input like its
 * field; a Business Rule Task that maps nothing yet finds the field by the name of the input.
 */
public final class FeelNames {

  /** Words of the FEEL grammar. A variable with one of these names cannot be referenced in an expression. */
  private static final Set<String> KEYWORDS = Set.of(
      "and", "between", "else", "every", "external", "false", "for", "function", "if", "in", "instance",
      "not", "null", "of", "or", "return", "satisfies", "some", "then", "true");

  /** Suffix that makes a reserved word a usable name, e.g. <code>function</code> becomes <code>function_</code>. */
  public static final String RESERVED_SUFFIX = "_";

  private FeelNames() {}

  public static boolean isReserved(String name) {
    return name != null && KEYWORDS.contains(name);
  }

  /**
   * A FEEL name starts with a letter or "_" and goes on with letters, digits and "_".
   *
   * @return a valid FEEL name for the field name: a reserved word gets a suffix, a digit at the start gets a "_" in
   *         front, every other illegal character becomes "_"
   */
  public static String toFeelName(String fieldName) {
    if (fieldName == null || fieldName.isBlank()) {
      return "_";
    }
    var name = new StringBuilder();
    fieldName.codePoints().forEach(character -> {
      boolean isStart = name.isEmpty();
      if (Character.isLetter(character) || character == '_' || (!isStart && Character.isDigit(character))) {
        name.appendCodePoint(character);
      } else if (isStart && Character.isDigit(character)) {
        name.append('_').appendCodePoint(character);
      } else {
        name.append('_');
      }
    });
    var result = name.toString();
    return isReserved(result) ? result + RESERVED_SUFFIX : result;
  }

  /**
   * @return the field name a FEEL name was derived from, e.g. <code>function</code> for <code>function_</code>
   */
  public static String toFieldName(String feelName) {
    if (feelName != null && feelName.endsWith(RESERVED_SUFFIX)) {
      var stripped = feelName.substring(0, feelName.length() - RESERVED_SUFFIX.length());
      if (isReserved(stripped)) {
        return stripped;
      }
    }
    return feelName;
  }
}
