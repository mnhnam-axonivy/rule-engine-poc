/**
 * The types of a DMN rule in this version: a text, a number and a truth value, as a .dmn file names them.
 *
 * The type mapping is the one of the rule-engine, com.axonivy.utils.rule.engine.mapping.DmnType: it checks every
 * model and the process data that a Business Rule Task maps. The table here follows it. It only says which fields
 * New DMN Rule offers, and how the new file names their type.
 */
export type DmnType = 'string' | 'number' | 'boolean';

/** The types of a field of a data class by their DMN type, without the packages java.lang and java.math. */
const FIELD_TYPES: Record<DmnType, string[]> = {
  string: ['String'],
  boolean: ['Boolean', 'boolean'],
  number: [
    'Number',
    'Integer',
    'Long',
    'Short',
    'Byte',
    'Double',
    'Float',
    'BigDecimal',
    'BigInteger',
    'int',
    'long',
    'short',
    'byte',
    'double',
    'float'
  ]
};
const DMN_TYPES = Object.keys(FIELD_TYPES) as DmnType[];
const JAVA_PACKAGES = ['java.lang.', 'java.math.'];

const withoutJavaPackage = (type: string) => {
  const javaPackage = JAVA_PACKAGES.find(candidate => type.startsWith(candidate));
  return javaPackage ? type.substring(javaPackage.length) : type;
};

/** @returns the DMN type of the declared type of a field; undefined for a type that is not supported, e.g. a Date */
export const dmnTypeOf = (declared: string) => {
  const type = withoutJavaPackage(declared.trim());
  return DMN_TYPES.find(dmnType => FIELD_TYPES[dmnType].includes(type));
};
