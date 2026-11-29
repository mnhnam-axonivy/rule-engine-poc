/** Follows com.axonivy.utils.rule.engine.mapping.DmnType of the rule-engine, which checks every model and mapping. */
export type DmnType = 'string' | 'number' | 'boolean';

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

export const dmnTypeOf = (declared: string) => {
  const type = withoutJavaPackage(declared.trim());
  return DMN_TYPES.find(dmnType => FIELD_TYPES[dmnType].includes(type));
};
