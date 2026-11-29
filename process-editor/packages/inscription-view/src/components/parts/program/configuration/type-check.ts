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
  const name = simpleTypeName(type);
  return Object.entries(KINDS).find(([, names]) => (names as readonly string[]).includes(name))?.[0];
};

const isNameStart = (c: string) => (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || c === '_' || c === '$';

const isName = (name: string) => {
  const [first, ...others] = [...name];
  return first !== undefined && isNameStart(first) && others.every(c => isNameStart(c) || (c >= '0' && c <= '9'));
};

/** @returns the type of a field path of the process data, e.g. of in.invoice.total; undefined for a calculation */
export const fieldType = (expression: string, info: VariableInfo) => {
  const [variable, ...fields] = expression.trim().split('.');
  if (variable !== 'in' || fields.length === 0 || !fields.every(isName)) {
    return undefined;
  }
  let type = info.variables.find(v => v.attribute === variable)?.type;
  for (const name of fields) {
    type = type === undefined ? undefined : info.types[type]?.find(field => field.attribute === name)?.type;
  }
  return type;
};

/** Process data of another kind than the row requires, e.g. a String for a Number. Calculations and other kinds are not judged. */
export const typeMismatch = (expression: string, requiredType: string, info: VariableInfo): TypeMismatch | undefined => {
  const required = kindOf(requiredType);
  const found = required ? fieldType(expression, info) : undefined;
  const kind = kindOf(found);
  if (!kind || kind === required) {
    return undefined;
  }
  return { field: expression.trim(), found: simpleTypeName(found), required: simpleTypeName(requiredType) };
};
