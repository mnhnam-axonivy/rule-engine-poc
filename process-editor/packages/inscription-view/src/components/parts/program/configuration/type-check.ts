import type { VariableInfo } from '@axonivy/process-editor-inscription-protocol';

const KINDS = {
  number: [
    'Number',
    'Integer',
    'Long',
    'Double',
    'Float',
    'Short',
    'Byte',
    'BigDecimal',
    'BigInteger',
    'int',
    'long',
    'double',
    'float',
    'short',
    'byte'
  ],
  text: ['String', 'Character', 'char'],
  boolean: ['Boolean', 'boolean'],
  date: ['Date', 'DateTime', 'LocalDate', 'LocalDateTime', 'OffsetDateTime', 'ZonedDateTime', 'Calendar', 'Instant'],
  time: ['Time', 'LocalTime', 'OffsetTime'],
  duration: ['Duration', 'Period']
} as const satisfies Record<string, string[]>;

export type TypeMismatch = { field: string; found: string; required: string };

export const simpleTypeName = (type?: string) => (type ?? '').split('<')[0]?.split('.').pop() ?? '';

const kindOf = (type?: string) => {
  const typeName = simpleTypeName(type);
  return Object.entries(KINDS).find(([, typeNames]) => (typeNames as readonly string[]).includes(typeName))?.[0];
};

const isNameStart = (character: string) =>
  (character >= 'a' && character <= 'z') || (character >= 'A' && character <= 'Z') || character === '_' || character === '$';

const isDigit = (character: string) => character >= '0' && character <= '9';

const isName = (name: string) => {
  const [first, ...others] = [...name];
  return first !== undefined && isNameStart(first) && others.every(character => isNameStart(character) || isDigit(character));
};

/** @returns the type of a field path of the process data, e.g. of in.invoice.total; undefined for a calculation */
export const fieldType = (expression: string, processData: VariableInfo) => {
  const [variable, ...fieldNames] = expression.trim().split('.');
  if (variable !== 'in' || fieldNames.length === 0 || !fieldNames.every(isName)) {
    return undefined;
  }
  let type = processData.variables.find(candidate => candidate.attribute === variable)?.type;
  for (const fieldName of fieldNames) {
    type = type === undefined ? undefined : processData.types[type]?.find(field => field.attribute === fieldName)?.type;
  }
  return type;
};

/** Process data of another kind than the row requires, e.g. a String for a Number. Calculations and other kinds are not judged. */
export const typeMismatch = (expression: string, requiredType: string, processData: VariableInfo): TypeMismatch | undefined => {
  const requiredKind = kindOf(requiredType);
  const foundType = requiredKind ? fieldType(expression, processData) : undefined;
  const foundKind = kindOf(foundType);
  if (!foundKind || foundKind === requiredKind) {
    return undefined;
  }
  return { field: expression.trim(), found: simpleTypeName(foundType), required: simpleTypeName(requiredType) };
};
