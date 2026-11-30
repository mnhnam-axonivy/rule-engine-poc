package com.axonivy.utils.rule.engine.mapping;

import java.lang.reflect.Type;
import java.math.BigDecimal;
import java.math.BigInteger;

/**
 * Converts between process data and the JSON values of the DMN engine. The values are a text, a number and a truth
 * value: see {@link DmnType} for the types of process data that are mapped. A value of another type is refused, in
 * both directions.
 */
public final class ValueConverter {

  private static final String UNSUPPORTED_VALUE = "its value has the type %s. Supported are " + DmnType.JAVA_NAMES + ".";
  private static final String UNSUPPORTED_FIELD = "the field has the type %s. Supported are " + DmnType.JAVA_NAMES + ".";
  private static final String MISMATCH = "The value '%s' (%s) cannot be converted to %s";

  private ValueConverter() {}

  /**
   * @param value a value of the process data
   * @return the value as JSON gives it to the DMN engine: a String, a Number, a Boolean or null
   * @throws IllegalArgumentException if the value has a type that is not supported
   */
  public static Object toJson(Object value) {
    if (value == null || DmnType.ofValue(value).isPresent()) {
      return value;
    }
    throw new IllegalArgumentException(UNSUPPORTED_VALUE.formatted(value.getClass().getSimpleName()));
  }

  /**
   * @param json a value of a decision result
   * @param target the type of the process data field that takes the value
   * @return the value in the target type; null for no value
   * @throws IllegalArgumentException if the type of the field is not supported, or the value does not fit it
   */
  public static Object fromJson(Object json, Type target) {
    DmnType type = DmnType.ofJava(target)
        .orElseThrow(() -> new IllegalArgumentException(UNSUPPORTED_FIELD.formatted(simpleName(target))));
    if (json == null) {
      return null;
    }
    if (DmnType.ofValue(json).orElse(null) != type) {
      throw mismatch(json, target, null);
    }
    try {
      return type == DmnType.NUMBER ? toNumber((Number) json, (Class<?>) target) : json;
    } catch (ArithmeticException ex) {
      throw mismatch(json, target, ex);
    }
  }

  /** @throws ArithmeticException if the number has decimals or is too large for a whole number type */
  private static Object toNumber(Number json, Class<?> type) {
    BigDecimal number = json instanceof BigDecimal decimal ? decimal : new BigDecimal(json.toString());
    if (type == Integer.class || type == int.class) {
      return number.intValueExact();
    }
    if (type == Long.class || type == long.class) {
      return number.longValueExact();
    }
    if (type == Double.class || type == double.class) {
      return number.doubleValue();
    }
    if (type == Float.class || type == float.class) {
      return number.floatValue();
    }
    if (type == Short.class || type == short.class) {
      return number.shortValueExact();
    }
    if (type == Byte.class || type == byte.class) {
      return number.byteValueExact();
    }
    if (type == BigInteger.class) {
      return number.toBigIntegerExact();
    }
    if (type == BigDecimal.class) {
      return number;
    }
    return wholeOrDecimal(number);
  }

  /** For java.lang.Number, the type of an Ivy 'Number' field: whole numbers stay whole. */
  private static Number wholeOrDecimal(BigDecimal number) {
    if (number.stripTrailingZeros().scale() > 0) {
      return number.doubleValue();
    }
    try {
      return number.intValueExact();
    } catch (ArithmeticException tooLarge) {
      try {
        return number.longValueExact();
      } catch (ArithmeticException evenLarger) {
        return number;
      }
    }
  }

  private static String simpleName(Type type) {
    return type instanceof Class<?> raw ? raw.getSimpleName() : type.getTypeName();
  }

  private static IllegalArgumentException mismatch(Object json, Type type, Exception cause) {
    return new IllegalArgumentException(
        MISMATCH.formatted(json, json.getClass().getSimpleName(), simpleName(type)), cause);
  }
}
