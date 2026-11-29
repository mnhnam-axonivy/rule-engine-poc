import fs from 'fs';
import path from 'path';
import { isAsciiLetterOrDigit, isDigit, isLetter, wordsOf } from './characters';
import { type DmnType, DmnTypes } from './dmn-generator';

export type DataClassField = { name: string; type: string };

export type DataClass = {
  qualifiedName: string;
  simpleName: string;
  namespace: string;
  project: string;
  projectDir: string;
  fields: DataClassField[];
};

/** A field of a data class that can become an input or an output of a DMN rule. */
export type RuleField = {
  id: string;
  name: string;
  dataClass: string;
  namespace: string;
  project: string;
  type: string;
};

const DATACLASS_FOLDER = 'dataclass';
const DATACLASS_EXTENSION = '.d.json';
const DEFAULT_TYPE = 'String';
const MAX_DEPTH = 6;

const typeSet = (...names: string[]) => new Set(names);
const TEXT = typeSet(
  'String',
  'java.lang.String',
  'java.lang.CharSequence',
  'Character',
  'java.lang.Character',
  'char',
  'java.util.UUID',
  'java.net.URI',
  'java.net.URL',
  'java.util.Locale',
  'java.util.Currency'
);
const NUMBER = typeSet(
  'Number',
  'java.lang.Number',
  'Integer',
  'java.lang.Integer',
  'Long',
  'java.lang.Long',
  'Short',
  'java.lang.Short',
  'Byte',
  'java.lang.Byte',
  'Double',
  'java.lang.Double',
  'Float',
  'java.lang.Float',
  'BigDecimal',
  'java.math.BigDecimal',
  'BigInteger',
  'java.math.BigInteger',
  'int',
  'long',
  'short',
  'byte',
  'double',
  'float'
);
const BOOLEAN = typeSet('Boolean', 'java.lang.Boolean', 'boolean');
const DATE = typeSet('Date', 'ch.ivyteam.ivy.scripting.objects.Date', 'java.time.LocalDate', 'java.sql.Date');
const DATE_TIME = typeSet(
  'DateTime',
  'ch.ivyteam.ivy.scripting.objects.DateTime',
  'java.util.Date',
  'java.time.LocalDateTime',
  'java.time.OffsetDateTime',
  'java.time.ZonedDateTime',
  'java.time.Instant',
  'java.sql.Timestamp',
  'java.util.Calendar',
  'java.util.GregorianCalendar'
);
const TIME = typeSet('Time', 'ch.ivyteam.ivy.scripting.objects.Time', 'java.time.LocalTime', 'java.time.OffsetTime', 'java.sql.Time');
const DAYS_TIME_DURATION = typeSet('Duration', 'ch.ivyteam.ivy.scripting.objects.Duration', 'java.time.Duration');
const YEARS_MONTHS_DURATION = typeSet('java.time.Period');
const COLLECTION = typeSet(
  'List',
  'ch.ivyteam.ivy.scripting.objects.List',
  'java.util.List',
  'java.util.ArrayList',
  'java.util.Set',
  'java.util.HashSet',
  'java.util.Collection',
  'java.lang.Iterable'
);

const simpleNameOf = (qualifiedName: string) => qualifiedName.substring(qualifiedName.lastIndexOf('.') + 1);

const isTypeNameCharacter = (character: string) =>
  isAsciiLetterOrDigit(character) || character === '_' || character === '$' || character === '.';

type TypePart = { text: string; isName: boolean };

/**
 * @returns the declared type in parts, the names of its types and the text between them:
 *          List, <, com.acme.Address and > for List<com.acme.Address>
 */
const typeParts = (declared: string) => {
  const parts: TypePart[] = [];
  for (const character of declared) {
    const isName = isTypeNameCharacter(character);
    const last = parts.at(-1);
    if (last?.isName === isName) {
      last.text += character;
    } else {
      parts.push({ text: character, isName });
    }
  }
  return parts;
};

/** @returns the names of the types a declared type refers to, e.g. List and com.acme.Address for List<com.acme.Address> */
const typeNames = (declared: string) =>
  typeParts(declared)
    .filter(part => part.isName)
    .map(part => part.text);

/** @returns the declared type without packages, e.g. List<Address> for List<com.acme.Address> */
export const displayType = (type: string) =>
  typeParts(type)
    .map(part => (part.isName ? simpleNameOf(part.text) : part.text))
    .join('');

/** Where a file that cannot be read is reported, e.g. the log of the extension. */
export type Problems = (message: string) => void;

const findFiles = async (dir: string, extension: string, problems?: Problems) => {
  try {
    const files = await fs.promises.readdir(dir, { recursive: true });
    return files.filter(file => file.endsWith(extension)).map(file => path.join(dir, file));
  } catch (error) {
    // a project without this folder has nothing to read
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      problems?.(`Cannot list the files of ${dir}: ${error}`);
    }
    return [];
  }
};

export const parseDataClass = (json: string, projectDir: string): DataClass | undefined => {
  const content = JSON.parse(json) as { simpleName?: string; namespace?: string; fields?: Array<{ name?: string; type?: string }> };
  if (!content.simpleName) {
    return undefined;
  }
  const namespace = content.namespace ?? '';
  return {
    qualifiedName: namespace ? `${namespace}.${content.simpleName}` : content.simpleName,
    simpleName: content.simpleName,
    namespace,
    project: path.basename(projectDir),
    projectDir,
    fields: (content.fields ?? []).flatMap(field => (field.name ? [{ name: field.name, type: field.type?.trim() || DEFAULT_TYPE }] : []))
  };
};

const readDataClass = async (file: string, projectDir: string, problems?: Problems) => {
  try {
    const dataClass = parseDataClass(await fs.promises.readFile(file, 'utf-8'), projectDir);
    return dataClass ? [dataClass] : [];
  } catch (error) {
    problems?.(`Cannot read the data class ${file}: ${error}`);
    return [];
  }
};

/** @returns the data classes of the projects, read from their dataclass folders, in the order of the projects */
export const readDataClasses = async (projectDirs: string[], problems?: Problems) => {
  const perProject = await Promise.all(
    projectDirs.map(async projectDir => {
      const files = await findFiles(path.join(projectDir, DATACLASS_FOLDER), DATACLASS_EXTENSION, problems);
      return (await Promise.all(files.map(file => readDataClass(file, projectDir, problems)))).flat();
    })
  );
  return perProject.flat();
};

/** @returns the Java sources of the projects by qualified name; the first project with a class wins */
export const readJavaSources = async (projectDirs: string[], problems?: Problems) => {
  const sources = new Map<string, string>();
  for (const projectDir of projectDirs) {
    const srcDir = path.join(projectDir, 'src');
    for (const file of await findFiles(srcDir, '.java', problems)) {
      const qualifiedName = path.relative(srcDir, file).slice(0, -'.java'.length).split(path.sep).join('.');
      if (!sources.has(qualifiedName)) {
        sources.set(qualifiedName, file);
      }
    }
  }
  return sources;
};

export const ruleFields = (dataClasses: DataClass[]): RuleField[] =>
  dataClasses.flatMap(dataClass =>
    dataClass.fields.map(field => ({
      id: `${dataClass.project}:${dataClass.qualifiedName}.${field.name}`,
      name: field.name,
      dataClass: dataClass.simpleName,
      namespace: dataClass.namespace,
      project: dataClass.project,
      type: displayType(field.type)
    }))
  );

/**
 * @returns the source without comments, and with the content of every string, text block and char literal removed,
 *          so that a `//`, a bracket or a comma inside a literal is not read as code
 */
const codeOf = (source: string) => {
  const code: string[] = [];
  let i = 0;
  while (i < source.length) {
    const c = source[i] ?? '';
    if (source.startsWith('//', i)) {
      const end = source.indexOf('\n', i);
      i = end < 0 ? source.length : end;
    } else if (source.startsWith('/*', i)) {
      const end = source.indexOf('*/', i + 2);
      i = end < 0 ? source.length : end + 2;
      code.push(' ');
    } else if (source.startsWith('"""', i)) {
      const end = source.indexOf('"""', i + 3);
      i = end < 0 ? source.length : end + 3;
      code.push('""');
    } else if (c === '"' || c === "'") {
      let end = i + 1;
      while (end < source.length && source[end] !== c && source[end] !== '\n') {
        end += source[end] === '\\' ? 2 : 1;
      }
      i = end + 1;
      code.push(c, c);
    } else {
      code.push(c);
      i++;
    }
  }
  return code.join('');
};

const isJavaNameCharacter = (character: string) =>
  isAsciiLetterOrDigit(character) || character === '_' || character === '$' || isLetter(character) || isDigit(character);

type JavaName = { text: string; start: number; end: number };

/** @returns the names and keywords of the code with their positions, e.g. public, enum and Tier of "public enum Tier {" */
const javaNames = (code: string) => {
  const names: JavaName[] = [];
  let start: number | undefined;
  for (let position = 0; position <= code.length; position++) {
    const isName = position < code.length && isJavaNameCharacter(code.charAt(position));
    if (isName && start === undefined) {
      start = position;
    } else if (!isName && start !== undefined) {
      names.push({ text: code.substring(start, position), start, end: position });
      start = undefined;
    }
  }
  return names;
};

/** @returns the position behind the "{" that opens the enum of that name, or undefined if the code declares no such enum */
const enumBodyStart = (code: string, simpleName: string) => {
  const names = javaNames(code);
  for (const [index, keyword] of names.entries()) {
    const name = names[index + 1];
    // "enum", whitespace, the name
    if (keyword.text === 'enum' && name?.text === simpleName && code.substring(keyword.end, name.start).trim() === '') {
      const open = code.indexOf('{', name.end);
      return open < 0 ? undefined : open + 1;
    }
  }
  return undefined;
};

/**
 * @param declaration an enum constant without its arguments and its body, e.g. "@Deprecated OLD"
 * @returns the name of the constant: the first word that is no annotation
 */
const constantName = (declaration: string) => wordsOf(declaration).find(word => !word.startsWith('@'));

/** @returns the constants of a Java enum declared in the source, or undefined if the source declares no such enum */
export const enumConstants = (javaSource: string, simpleName: string) => {
  const code = codeOf(javaSource);
  const bodyStart = enumBodyStart(code, simpleName);
  if (bodyStart === undefined) {
    return undefined;
  }
  const constants: string[] = [];
  // above 0 inside the arguments or the body of a constant, where a "," or ";" does not end the constant
  let depth = 0;
  let declaration = '';
  for (const character of code.substring(bodyStart)) {
    if (character === '(' || character === '{') {
      depth++;
      // keeps the name apart from what follows the bracket, e.g. in @Marker(1)NAME
      declaration += ' ';
    } else if (character === ')' || (character === '}' && depth > 0)) {
      depth--;
    } else if (depth === 0 && (character === ',' || character === ';' || character === '}')) {
      const name = constantName(declaration);
      if (name) {
        constants.push(name);
      }
      declaration = '';
      if (character !== ',') {
        // a ";" or the "}" of the enum ends its constants
        break;
      }
    } else if (depth === 0) {
      declaration += character;
    }
  }
  // an enum without constants has no value a DMN could allow
  return constants.length > 0 ? constants : undefined;
};

const readEnum = async (file: string, qualifiedName: string, problems?: Problems) => {
  try {
    return enumConstants(await fs.promises.readFile(file, 'utf-8'), simpleNameOf(qualifiedName));
  } catch (error) {
    problems?.(`Cannot read the Java source ${file}: ${error}`);
    return undefined;
  }
};

/**
 * @returns the type and the type argument of a generic type, e.g. List and com.acme.Address for
 *          List<com.acme.Address>; undefined for a type without a type argument
 */
const genericType = (type: string) => {
  const open = type.indexOf('<');
  if (open < 0 || !type.endsWith('>')) {
    return undefined;
  }
  const raw = type.substring(0, open).trim();
  const argument = type.substring(open + 1, type.length - 1);
  return raw && argument ? { raw, argument } : undefined;
};

/** @returns every type name the declared types refer to, also through the fields of data classes */
const referencedTypes = (declaredTypes: string[], dataClasses: Map<string, DataClass>) => {
  const names = new Set<string>();
  const visit = (declared: string) => {
    for (const name of typeNames(declared)) {
      if (!names.has(name)) {
        names.add(name);
        dataClasses.get(name)?.fields.forEach(field => visit(field.type));
      }
    }
  };
  declaredTypes.forEach(visit);
  return [...names];
};

/**
 * Maps the declared types of data class fields to DMN types, like the generator of the rule engine maps Java types:
 * a data class becomes a structure of its fields, an enum the list of its constants, a list a collection.
 */
/** @returns the data classes by qualified name: the first one with a name wins */
const byQualifiedName = (dataClasses: DataClass[]) => {
  const byName = new Map<string, DataClass>();
  dataClasses.forEach(dataClass => {
    if (!byName.has(dataClass.qualifiedName)) {
      byName.set(dataClass.qualifiedName, dataClass);
    }
  });
  return byName;
};

export class DmnTypeMapper {
  private readonly dataClasses: Map<string, DataClass>;
  private readonly structureNames = new Map<string, string>();
  /** The constants of each type asked for, also the answer "no enum", so that a type is looked up once. */
  private readonly enums = new Map<string, string[] | undefined>();
  /** The structures of data classes that no path cut short: the same wherever they are used. */
  private readonly structures = new Map<string, DmnType>();
  private readonly enumOf: (qualifiedName: string) => string[] | undefined;
  private cuts = 0;

  /** @param dataClasses the first data class with a qualified name wins, e.g. the one of the project of the rule */
  constructor(dataClasses: DataClass[], enumOf: (qualifiedName: string) => string[] | undefined) {
    this.enumOf = enumOf;
    this.dataClasses = byQualifiedName(dataClasses);
  }

  /**
   * Reads the enums that the declared types can refer to, each once and in parallel, so that mapping the types
   * touches no file.
   */
  static async forProjects(dataClasses: DataClass[], projectDirs: string[], declaredTypes: string[], problems?: Problems) {
    const sources = await readJavaSources(projectDirs, problems);
    const candidates = referencedTypes(declaredTypes, byQualifiedName(dataClasses)).filter(name => sources.has(name));
    const enums = new Map(
      await Promise.all(candidates.map(async name => [name, await readEnum(sources.get(name) ?? '', name, problems)] as const))
    );
    return new DmnTypeMapper(dataClasses, qualifiedName => enums.get(qualifiedName));
  }

  toDmnType(declared: string, path: string[] = []): DmnType {
    const type = declared.trim();
    const generic = genericType(type);
    if (generic) {
      return COLLECTION.has(generic.raw)
        ? { kind: 'collection', element: this.toDmnType(generic.argument, path) }
        : this.toDmnType(generic.raw, path);
    }
    if (type.endsWith('[]')) {
      const element = type.slice(0, -2);
      return element === 'byte' ? DmnTypes.ANY : { kind: 'collection', element: this.toDmnType(element, path) };
    }
    return this.simpleType(type) ?? this.namedType(type, path);
  }

  private simpleType(type: string) {
    if (TEXT.has(type)) return DmnTypes.STRING;
    if (BOOLEAN.has(type)) return DmnTypes.BOOLEAN;
    if (NUMBER.has(type)) return DmnTypes.NUMBER;
    if (DATE.has(type)) return DmnTypes.DATE;
    if (DATE_TIME.has(type)) return DmnTypes.DATE_TIME;
    if (TIME.has(type)) return DmnTypes.TIME;
    if (DAYS_TIME_DURATION.has(type)) return DmnTypes.DAYS_TIME_DURATION;
    if (YEARS_MONTHS_DURATION.has(type)) return DmnTypes.YEARS_MONTHS_DURATION;
    if (COLLECTION.has(type)) return { kind: 'collection', element: DmnTypes.ANY } satisfies DmnType;
    return undefined;
  }

  private namedType(type: string, path: string[]): DmnType {
    const dataClass = this.dataClasses.get(type);
    if (dataClass) {
      return this.structure(dataClass, path);
    }
    if (!this.enums.has(type)) {
      this.enums.set(type, this.enumOf(type));
    }
    const constants = this.enums.get(type);
    if (constants) {
      return { kind: 'enumeration', name: this.typeName(type), values: constants };
    }
    return DmnTypes.ANY;
  }

  private structure(dataClass: DataClass, path: string[]): DmnType {
    const known = this.structures.get(dataClass.qualifiedName);
    if (known) {
      return known;
    }
    if (dataClass.fields.length === 0) {
      return DmnTypes.ANY;
    }
    if (path.includes(dataClass.qualifiedName) || path.length >= MAX_DEPTH) {
      this.cuts++;
      return DmnTypes.ANY; // recursive data structures end here
    }
    const cutsBefore = this.cuts;
    const nested = [...path, dataClass.qualifiedName];
    const structure: DmnType = {
      kind: 'structure',
      name: this.typeName(dataClass.qualifiedName),
      fields: dataClass.fields.map(field => ({ name: field.name, type: this.toDmnType(field.type, nested) }))
    };
    if (this.cuts === cutsBefore) {
      this.structures.set(dataClass.qualifiedName, structure);
    }
    return structure;
  }

  /** Names of the structures and enums, so two classes with the same simple name stay apart. */
  private typeName(qualifiedName: string) {
    const base = `t${simpleNameOf(qualifiedName)}`;
    let name = base;
    for (let index = 2; this.structureNames.has(name) && this.structureNames.get(name) !== qualifiedName; index++) {
      name = `${base}${index}`;
    }
    this.structureNames.set(name, qualifiedName);
    return name;
  }
}
