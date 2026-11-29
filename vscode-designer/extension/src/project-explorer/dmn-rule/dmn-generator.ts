import { isAsciiLetterOrDigit, isDigit, isLetter } from './characters';
import type { DmnType } from './dmn-type';

export type DmnField = { name: string; type: DmnType };

export type DmnSpec = {
  modelName: string;
  inputs: DmnField[];
  outputs: DmnField[];
  description?: string;
};

const DMN_NAMESPACE = 'https://www.omg.org/spec/DMN/20230324/MODEL/';
const FEEL_NAMESPACE = 'https://www.omg.org/spec/DMN/20230324/FEEL/';
const DMNDI_NAMESPACE = 'https://www.omg.org/spec/DMN/20230324/DMNDI/';
const DC_NAMESPACE = 'http://www.omg.org/spec/DMN/20180521/DC/';
const DI_NAMESPACE = 'http://www.omg.org/spec/DMN/20180521/DI/';
const MODEL_NAMESPACE_PREFIX = 'https://axonivy.com/dmn/';
const EXPORTER = 'Axon Ivy Designer';

const NODE_WIDTH = 160;
const NODE_HEIGHT = 80;
const NODE_GAP = 40;
const MARGIN = 60;
const DECISION_Y = 80;
const INPUT_Y = 300;

const PLACEHOLDERS: Record<DmnType, string> = { string: '""', number: '0', boolean: 'false' };

const FEEL_KEYWORDS = new Set([
  'and',
  'between',
  'else',
  'every',
  'external',
  'false',
  'for',
  'function',
  'if',
  'in',
  'instance',
  'not',
  'null',
  'of',
  'or',
  'return',
  'satisfies',
  'some',
  'then',
  'true'
]);

const feelNameStart = (character: string) => {
  if (isLetter(character) || character === '_') {
    return character;
  }
  return isDigit(character) ? `_${character}` : '_';
};

const feelNamePart = (character: string) => (isLetter(character) || isDigit(character) || character === '_' ? character : '_');

export const toFeelName = (fieldName: string) => {
  if (!fieldName.trim()) {
    return '_';
  }
  const [first = '', ...others] = [...fieldName];
  const name = feelNameStart(first) + others.map(feelNamePart).join('');
  return FEEL_KEYWORDS.has(name) ? `${name}_` : name;
};

const capitalize = (name: string) => name.substring(0, 1).toUpperCase() + name.substring(1);
const decapitalize = (name: string) => name.substring(0, 1).toLowerCase() + name.substring(1);

const isIdCharacter = (character: string) => isAsciiLetterOrDigit(character) || character === '_' || character === '-';

const xmlId = (kind: string, name: string) => {
  const idName = [...name].map(character => (isIdCharacter(character) ? character : '_')).join('');
  return kind ? `_${kind}_${idName}` : `_${idName}`;
};

const firstFreeName = (wanted: string, isTaken: (name: string) => boolean, separator = '') => {
  let name = wanted;
  for (let number = 2; isTaken(name); number++) {
    name = `${wanted}${separator}${number}`;
  }
  return name;
};

/** Names that give the same id, e.g. of letters outside ASCII, get a number. */
class Ids {
  private readonly byName = new Map<string, string>();
  private readonly taken = new Set<string>();

  of(kind: string, name: string) {
    const key = `${kind}\u0000${name}`;
    let id = this.byName.get(key);
    if (id === undefined) {
      id = firstFreeName(xmlId(kind, name), candidate => this.taken.has(candidate), '_');
      this.taken.add(id);
      this.byName.set(key, id);
    }
    return id;
  }
}

/** Never named like an input, nor like one of several outputs: the mask of the Business Rule Task needs them apart. */
export const decisionName = (spec: DmnSpec) => {
  const [single] = spec.outputs;
  const name = spec.outputs.length === 1 && single ? single.name : toFeelName(decapitalize(spec.modelName));
  const taken = new Set([...spec.inputs, ...(spec.outputs.length > 1 ? spec.outputs : [])].map(field => field.name));
  const isTaken = (candidate: string) => taken.has(candidate);
  return isTaken(name) ? firstFreeName(`${name}Result`, isTaken) : name;
};

const normalize = (fields: DmnField[], kind: string) => {
  const names = new Set<string>();
  return fields.map(field => {
    const name = toFeelName(field.name);
    if (names.has(name)) {
      throw new Error(`Duplicate ${kind} field name '${name}'`);
    }
    names.add(name);
    return { name, type: field.type };
  });
};

export const normalizeSpec = (spec: DmnSpec): DmnSpec => {
  const modelName = spec.modelName.trim();
  if (!modelName) {
    throw new Error('The model needs a name');
  }
  const inputs = normalize(spec.inputs, 'input');
  const outputs = normalize(spec.outputs, 'output');
  if (inputs.length === 0 || outputs.length === 0) {
    throw new Error(`Select at least one input and one output field for model '${modelName}'`);
  }
  return { modelName, inputs, outputs, description: spec.description?.trim() || undefined };
};

type Attributes = Record<string, string | number | boolean>;

class Xml {
  private out = '';
  private level = 0;

  line(line: string) {
    this.out += `${line}\n`;
  }

  open(element: string, attributes: Attributes = {}) {
    this.out += `${this.indent()}<${element}${Xml.attributes(attributes)}>\n`;
    this.level++;
  }

  empty(element: string, attributes: Attributes = {}) {
    this.out += `${this.indent()}<${element}${Xml.attributes(attributes)}/>\n`;
  }

  text(element: string, text: string) {
    this.out += `${this.indent()}<${element}>${Xml.escape(text)}</${element}>\n`;
  }

  close(element: string) {
    this.level--;
    this.out += `${this.indent()}</${element}>\n`;
  }

  toString() {
    return this.out;
  }

  private indent() {
    return '  '.repeat(this.level);
  }

  private static attributes(attributes: Attributes) {
    return Object.entries(attributes)
      .map(([name, value]) => ` ${name}="${Xml.escape(String(value))}"`)
      .join('');
  }

  private static escape(value: string) {
    return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
  }
}

type DmnFile = { xml: Xml; ids: Ids; spec: DmnSpec; decision: string; resultType: string };

const writeDefinitions = ({ xml, ids, spec }: DmnFile) => {
  xml.open('definitions', {
    xmlns: DMN_NAMESPACE,
    'xmlns:dmndi': DMNDI_NAMESPACE,
    'xmlns:dc': DC_NAMESPACE,
    'xmlns:di': DI_NAMESPACE,
    id: ids.of('definitions', spec.modelName),
    name: spec.modelName,
    namespace: MODEL_NAMESPACE_PREFIX + xmlId('', spec.modelName).substring(1),
    expressionLanguage: FEEL_NAMESPACE,
    typeLanguage: FEEL_NAMESPACE,
    exporter: EXPORTER
  });
  if (spec.description) {
    xml.text('description', spec.description);
  }
};

const writeResultType = ({ xml, ids, spec, resultType }: DmnFile) => {
  if (spec.outputs.length < 2) {
    return;
  }
  xml.open('itemDefinition', { id: ids.of('type', resultType), name: resultType, isCollection: false });
  for (const output of spec.outputs) {
    xml.open('itemComponent', { id: ids.of('type', `${resultType}_${output.name}`), name: output.name, isCollection: false });
    xml.text('typeRef', output.type);
    xml.close('itemComponent');
  }
  xml.close('itemDefinition');
};

const writeInputs = ({ xml, ids, spec }: DmnFile) => {
  for (const input of spec.inputs) {
    xml.open('inputData', { id: ids.of('input', input.name), name: input.name });
    xml.empty('variable', { id: ids.of('input_var', input.name), name: input.name, typeRef: input.type });
    xml.close('inputData');
  }
};

const writeInputColumn = ({ xml, ids }: DmnFile, input: DmnField, number: number) => {
  xml.open('input', { id: ids.of('table_input', String(number)), label: input.name });
  xml.open('inputExpression', { id: ids.of('table_input_expression', String(number)), typeRef: input.type });
  xml.text('text', input.name);
  xml.close('inputExpression');
  xml.close('input');
};

const writeOutputColumn = ({ xml, ids, spec }: DmnFile, output: DmnField) => {
  const id = ids.of('table_output', output.name);
  if (spec.outputs.length > 1) {
    xml.empty('output', { id, name: output.name, typeRef: output.type });
  } else {
    // a single output gets its type from the decision: the validator flags a typeRef here
    xml.empty('output', { id, label: output.name });
  }
};

const writePlaceholderRule = ({ xml, ids, spec }: DmnFile) => {
  xml.open('rule', { id: ids.of('rule', '1') });
  spec.inputs.forEach((_, index) => {
    xml.open('inputEntry', { id: ids.of('rule_1_input', String(index + 1)) });
    xml.text('text', '-');
    xml.close('inputEntry');
  });
  for (const output of spec.outputs) {
    xml.open('outputEntry', { id: ids.of('rule_1_output', output.name) });
    xml.text('text', PLACEHOLDERS[output.type]);
    xml.close('outputEntry');
  }
  xml.open('annotationEntry');
  xml.text('text', 'Placeholder: matches everything. Add your rules above this one.');
  xml.close('annotationEntry');
  xml.close('rule');
};

const writeDecisionTable = (file: DmnFile) => {
  const { xml, ids, spec, decision } = file;
  xml.open('decisionTable', { id: ids.of('table', decision), hitPolicy: 'FIRST' });
  spec.inputs.forEach((input, index) => writeInputColumn(file, input, index + 1));
  spec.outputs.forEach(output => writeOutputColumn(file, output));
  xml.empty('annotation', { name: 'Description' });
  writePlaceholderRule(file);
  xml.close('decisionTable');
};

const writeDecision = (file: DmnFile) => {
  const { xml, ids, spec, decision, resultType } = file;
  xml.open('decision', { id: ids.of('decision', decision), name: decision });
  xml.empty('variable', { id: ids.of('decision_var', decision), name: decision, typeRef: resultType });
  for (const input of spec.inputs) {
    xml.open('informationRequirement', { id: ids.of('requirement', input.name) });
    xml.empty('requiredInput', { href: `#${ids.of('input', input.name)}` });
    xml.close('informationRequirement');
  }
  writeDecisionTable(file);
  xml.close('decision');
};

const writeShape = ({ xml, ids }: DmnFile, elementId: string, x: number, y: number) => {
  xml.open('dmndi:DMNShape', { id: ids.of('shape', elementId), dmnElementRef: elementId, isCollapsed: false, isListedInputData: false });
  xml.empty('dc:Bounds', { x, y, width: NODE_WIDTH, height: NODE_HEIGHT });
  xml.close('dmndi:DMNShape');
};

const writeDiagram = (file: DmnFile) => {
  const { xml, ids, spec, decision } = file;
  const inputs = spec.inputs.length;
  const totalWidth = inputs * NODE_WIDTH + (inputs - 1) * NODE_GAP;
  const decisionX = MARGIN + Math.trunc((totalWidth - NODE_WIDTH) / 2);
  xml.open('dmndi:DMNDI');
  xml.open('dmndi:DMNDiagram', { id: ids.of('diagram', spec.modelName), name: 'Default DRD', useAlternativeInputDataShape: false });
  const decisionId = ids.of('decision', decision);
  writeShape(file, decisionId, decisionX, DECISION_Y);
  spec.inputs.forEach((input, index) => {
    const x = MARGIN + index * (NODE_WIDTH + NODE_GAP);
    const inputId = ids.of('input', input.name);
    writeShape(file, inputId, x, INPUT_Y);
    xml.open('dmndi:DMNEdge', {
      id: ids.of('edge', input.name),
      dmnElementRef: ids.of('requirement', input.name),
      sourceElement: ids.of('shape', inputId),
      targetElement: ids.of('shape', decisionId)
    });
    xml.empty('di:waypoint', { x: x + NODE_WIDTH / 2, y: INPUT_Y });
    xml.empty('di:waypoint', { x: decisionX + NODE_WIDTH / 2, y: DECISION_Y + NODE_HEIGHT });
    xml.close('dmndi:DMNEdge');
  });
  xml.close('dmndi:DMNDiagram');
  xml.close('dmndi:DMNDI');
};

export const generateDmn = (unnormalized: DmnSpec) => {
  const spec = normalizeSpec(unnormalized);
  const decision = decisionName(spec);
  const [single] = spec.outputs;
  const resultType = spec.outputs.length === 1 && single ? single.type : `t${capitalize(decision)}`;
  const file: DmnFile = { xml: new Xml(), ids: new Ids(), spec, decision, resultType };

  file.xml.line('<?xml version="1.0" encoding="UTF-8"?>');
  writeDefinitions(file);
  writeResultType(file);
  writeInputs(file);
  writeDecision(file);
  writeDiagram(file);
  file.xml.close('definitions');
  return file.xml.toString();
};
