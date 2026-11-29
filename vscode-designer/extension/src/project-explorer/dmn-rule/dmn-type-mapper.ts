import { type DataClass, type ReportProblem, simpleNameOf, typeNames } from './dataclass-fields';
import { type DmnType, DmnTypes, firstFreeName } from './dmn-generator';
import { readEnums } from './java-enum';

/** How deep nested data classes become nested structures. */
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

/** The DMN type of the types that are neither a data class nor an enum. A collection without a type argument holds anything. */
const SIMPLE_TYPES: Array<[Set<string>, DmnType]> = [
  [TEXT, DmnTypes.STRING],
  [BOOLEAN, DmnTypes.BOOLEAN],
  [NUMBER, DmnTypes.NUMBER],
  [DATE, DmnTypes.DATE],
  [DATE_TIME, DmnTypes.DATE_TIME],
  [TIME, DmnTypes.TIME],
  [DAYS_TIME_DURATION, DmnTypes.DAYS_TIME_DURATION],
  [YEARS_MONTHS_DURATION, DmnTypes.YEARS_MONTHS_DURATION],
  [COLLECTION, { kind: 'collection', element: DmnTypes.ANY }]
];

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
 * Maps the declared types of data class fields to DMN types: a data class becomes a structure of its fields, an enum
 * the list of its constants, a list a collection.
 */
export class DmnTypeMapper {
  private readonly dataClasses: Map<string, DataClass>;
  /** The data class or enum behind each name of a DMN type, so two classes with the same simple name stay apart. */
  private readonly nameOwners = new Map<string, string>();
  /** The constants of each type asked for, also the answer "no enum", so that a type is looked up once. */
  private readonly enums = new Map<string, string[] | undefined>();
  /** The structures of the data classes that were not cut short: such a structure is the same wherever it is used. */
  private readonly structures = new Map<string, DmnType>();
  private readonly enumOf: (qualifiedName: string) => string[] | undefined;
  /** How often a structure was cut short so far: at a data class it is part of itself, or at the maximum depth. */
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
  static async forProjects(dataClasses: DataClass[], projectDirs: string[], declaredTypes: string[], reportProblem?: ReportProblem) {
    const candidates = referencedTypes(declaredTypes, byQualifiedName(dataClasses));
    const enums = await readEnums(projectDirs, candidates, reportProblem);
    return new DmnTypeMapper(dataClasses, qualifiedName => enums.get(qualifiedName));
  }

  /** @param parents the data classes the type is nested in, from the outermost one: where a recursive structure ends */
  toDmnType(declared: string, parents: string[] = []): DmnType {
    const type = declared.trim();
    const generic = genericType(type);
    if (generic) {
      return COLLECTION.has(generic.raw)
        ? { kind: 'collection', element: this.toDmnType(generic.argument, parents) }
        : this.toDmnType(generic.raw, parents);
    }
    if (type.endsWith('[]')) {
      const element = type.slice(0, -2);
      return element === 'byte' ? DmnTypes.ANY : { kind: 'collection', element: this.toDmnType(element, parents) };
    }
    return this.simpleType(type) ?? this.namedType(type, parents);
  }

  private simpleType(type: string) {
    return SIMPLE_TYPES.find(([names]) => names.has(type))?.[1];
  }

  private namedType(type: string, parents: string[]): DmnType {
    const dataClass = this.dataClasses.get(type);
    if (dataClass) {
      return this.structure(dataClass, parents);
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

  private structure(dataClass: DataClass, parents: string[]): DmnType {
    const known = this.structures.get(dataClass.qualifiedName);
    if (known) {
      return known;
    }
    if (dataClass.fields.length === 0) {
      return DmnTypes.ANY;
    }
    if (parents.includes(dataClass.qualifiedName) || parents.length >= MAX_DEPTH) {
      this.cuts++;
      return DmnTypes.ANY; // recursive data structures end here
    }
    const cutsBefore = this.cuts;
    const nested = [...parents, dataClass.qualifiedName];
    const structure: DmnType = {
      kind: 'structure',
      name: this.typeName(dataClass.qualifiedName),
      fields: dataClass.fields.map(field => ({ name: field.name, type: this.toDmnType(field.type, nested) }))
    };
    // a structure that was cut somewhere below depends on its parents: it is built again where it is used again
    if (this.cuts === cutsBefore) {
      this.structures.set(dataClass.qualifiedName, structure);
    }
    return structure;
  }

  /** @returns the name of the DMN type of a data class or enum: t and its simple name, with a number if that is taken */
  private typeName(qualifiedName: string) {
    const isTakenByAnother = (name: string) => this.nameOwners.has(name) && this.nameOwners.get(name) !== qualifiedName;
    const name = firstFreeName(`t${simpleNameOf(qualifiedName)}`, isTakenByAnother);
    this.nameOwners.set(name, qualifiedName);
    return name;
  }
}
