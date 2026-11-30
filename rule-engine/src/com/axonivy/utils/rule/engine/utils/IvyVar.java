package com.axonivy.utils.rule.engine.utils;

import org.apache.commons.lang3.StringUtils;
import org.apache.commons.lang3.math.NumberUtils;

import ch.ivyteam.ivy.environment.Ivy;

/** Reads the variables of the application, with a default for a value that is not set or not readable. */
public final class IvyVar {

  private IvyVar() {}

  /** @return true or false as the variable says, ignoring case; the default for any other value */
  public static boolean bool(String name, boolean defaultValue) {
    String value = StringUtils.trimToEmpty(Ivy.var().get(name));
    if (Boolean.TRUE.toString().equalsIgnoreCase(value)) {
      return true;
    }
    if (Boolean.FALSE.toString().equalsIgnoreCase(value)) {
      return false;
    }
    return defaultValue;
  }

  public static double decimal(String name, double defaultValue) {
    return NumberUtils.toDouble(StringUtils.trimToEmpty(Ivy.var().get(name)), defaultValue);
  }
}
