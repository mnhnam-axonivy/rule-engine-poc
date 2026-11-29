package com.axonivy.utils.rule.engine.mapping;

import java.lang.reflect.Type;
import java.math.BigDecimal;
import java.math.BigInteger;
import java.util.Optional;
import java.util.Set;

/**
 * The type mapping of this version: a text, a number and a truth value. Each is a type of DMN, and the types of
 * process data that are mapped to it.
 *
 * <table>
 * <caption>The supported types</caption>
 * <tr><th>DMN</th><th>Process data</th></tr>
 * <tr><td>string</td><td>String</td></tr>
 * <tr><td>boolean</td><td>Boolean, boolean</td></tr>
 * <tr><td>number</td><td>Number, Integer, Long, Short, Byte, Double, Float, BigDecimal, BigInteger and their
 * primitives</td></tr>
 * </table>
 *
 * <p>Every other type is refused: a date, a time, a duration, an enum, a data class, a list, and an input or result
 * of a model that declares no type or <code>Any</code>. The checks are in
 * {@link ValueConverter} (the values of a Business Rule Task) and in
 * {@link com.axonivy.utils.rule.engine.dmn.UnsupportedTypes} (the types a model declares). New DMN Rule offers the
 * fields of these types and writes them into the new file, see
 * {@link com.axonivy.utils.rule.engine.dmn.generator.DataClassFields}.</p>
 */
public enum DmnType {

  STRING("string", String.class, Set.of(String.class)),
  BOOLEAN("boolean", Boolean.class, Set.of(Boolean.class, boolean.class)),
  NUMBER("number", Number.class, Set.of(
      Number.class, Integer.class, Long.class, Short.class, Byte.class, Double.class, Float.class,
      BigDecimal.class, BigInteger.class,
      int.class, long.class, short.class, byte.class, double.class, float.class));

  /** The supported types as a .dmn file names them, for a message. */
  public static final String DMN_NAMES = "string, number and boolean";
  /** The supported types as process data has them, for a message. */
  public static final String JAVA_NAMES = "String, Boolean and Number (Integer, Long, Double, Float, BigDecimal and the like)";

  private final String dmnName;
  private final Class<?> ivyType;
  private final Set<Class<?>> javaTypes;

  DmnType(String dmnName, Class<?> ivyType, Set<Class<?>> javaTypes) {
    this.dmnName = dmnName;
    this.ivyType = ivyType;
    this.javaTypes = javaTypes;
  }

  /** @return the name of the type in a .dmn file, e.g. <code>number</code> */
  public String dmnName() {
    return dmnName;
  }

  /** @return the Ivy type that takes every value of this type: the mask of the Business Rule Task requires it */
  public Class<?> ivyType() {
    return ivyType;
  }

  /**
   * @param name the type of an input or result as {@link com.axonivy.utils.rule.engine.dmn.DmnModelInfo} reads it
   * @return the supported type of that name; empty for every other type, also for none and for Any
   */
  public static Optional<DmnType> ofDmn(String name) {
    for (DmnType type : values()) {
      if (type.dmnName.equals(name)) {
        return Optional.of(type);
      }
    }
    return Optional.empty();
  }

  /**
   * @param type the declared type of a field of the process data
   * @return the DMN type it is mapped to; empty if the type is not supported
   */
  public static Optional<DmnType> ofJava(Type type) {
    for (DmnType dmnType : values()) {
      // a type with type arguments, e.g. a list of texts, is no class and not supported
      if (type instanceof Class<?> javaType && dmnType.javaTypes.contains(javaType)) {
        return Optional.of(dmnType);
      }
    }
    return Optional.empty();
  }

  /**
   * @param declared the type of a field as its data class file declares it: the name of a class with or without its
   *          package, e.g. <code>Number</code>, <code>java.lang.Integer</code> or <code>java.math.BigDecimal</code>
   * @return the DMN type it is mapped to; empty if the type is not supported
   */
  public static Optional<DmnType> ofName(String declared) {
    String name = declared == null ? "" : declared.strip();
    for (DmnType dmnType : values()) {
      for (Class<?> javaType : dmnType.javaTypes) {
        if (name.equals(javaType.getName()) || name.equals(javaType.getSimpleName())) {
          return Optional.of(dmnType);
        }
      }
    }
    return Optional.empty();
  }

  /** @return the DMN type of a value of the process data; empty for null and for a value of another type */
  public static Optional<DmnType> ofValue(Object value) {
    return value == null ? Optional.empty() : ofJava(value.getClass());
  }
}
