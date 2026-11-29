package com.axonivy.utils.rule.engine.program.internal;

import java.lang.reflect.Type;
import java.util.Optional;
import java.util.regex.Pattern;

import com.axonivy.utils.rule.engine.mapping.FieldLocator;
import com.axonivy.utils.rule.engine.mapping.ValueConverter;

import ch.ivyteam.ivy.process.program.exec.ProgramContext;

/**
 * The process data of a Business Rule Task, read once per run: the values its inputs read and the fields its results
 * fill.
 */
class ProcessData {

  /** The variable of the process data in IvyScript. */
  static final String VARIABLE = "in";
  private static final String RESULT = "result";
  /** A field of the process data, e.g. <code>in.member.purchaseAmount</code>. */
  private static final Pattern FIELD_PATH = Pattern.compile(VARIABLE + "(\\.[A-Za-z_$][A-Za-z0-9_$]*)+");
  private static final String UNREADABLE = "Cannot read the input field %s: %s";
  private static final String UNWRITABLE = "Cannot write the result to %s: %s";

  private final ProgramContext context;
  private final Object data;

  ProcessData(ProgramContext context) {
    this.context = context;
    this.data = context.script().executeExpression(VARIABLE, Object.class).orElse(null);
  }

  /** @return the class of the process data, null if there is none */
  Class<?> type() {
    return data == null ? null : data.getClass();
  }

  /** @return the declared type of a field path like <code>in.order.discount</code>, empty for anything else */
  Optional<Type> fieldType(String expression) {
    return data != null && FIELD_PATH.matcher(expression).matches() ? FieldLocator.typeOf(type(), expression) : Optional.empty();
  }

  /** @return the value of a field or of a calculation, as JSON gives it to the DMN engine */
  Object json(String expression) {
    return ValueConverter.toJson(value(expression));
  }

  private Object value(String expression) {
    if (FIELD_PATH.matcher(expression).matches()) {
      var value = FieldLocator.read(data, expression);
      if (value.isPresent()) {
        return value.get().orElse(null);
      }
    }
    // not a plain field path, e.g. a calculation: let IvyScript evaluate it
    try {
      return context.script().executeExpression(expression, Object.class).orElse(null);
    } catch (RuntimeException ex) {
      throw RuleErrors.mapping(UNREADABLE.formatted(expression, ex.getMessage()), ex);
    }
  }

  /** Writes a result of the DMN engine to a field, converted to the type of the field. */
  void write(String expression, Object value, Type type) {
    Object converted;
    try {
      converted = ValueConverter.fromJson(value, type);
    } catch (IllegalArgumentException ex) {
      throw RuleErrors.mapping(UNWRITABLE.formatted(expression, ex.getMessage()), ex);
    }
    try {
      if (converted == null) {
        context.script().executeScript(expression + " = null;");
      } else {
        context.script().variable(RESULT, converted).executeScript(expression + " = " + RESULT + ";");
      }
    } catch (RuntimeException ex) {
      throw RuleErrors.mapping(UNWRITABLE.formatted(expression, ex.getMessage()), ex);
    }
  }
}
