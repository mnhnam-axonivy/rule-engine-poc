import { isAsciiLetterOrDigit } from './characters';
import type { DmnType } from './dmn-type';
import { toFeelName } from './feel-name';
import { XmlWriter } from './xml-writer';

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
class UniqueIds {
  private readonly idsByName = new Map<string, string>();
  private readonly takenIds = new Set<string>();

  of(kind: string, name: string) {
    const key = `${kind}\u0000${name}`;
    let id = this.idsByName.get(key);
    if (id === undefined) {
      id = firstFreeName(xmlId(kind, name), candidate => this.takenIds.has(candidate), '_');
      this.takenIds.add(id);
      this.idsByName.set(key, id);
    }
    return id;
  }
}

const onlyOutput = (spec: DmnSpec) => (spec.outputs.length === 1 ? spec.outputs[0] : undefined);

/** Never named like an input, nor like one of several outputs: the mask of the Business Rule Task needs them apart. */
export const decisionName = (spec: DmnSpec) => {
  const name = onlyOutput(spec)?.name ?? toFeelName(decapitalize(spec.modelName));
  const otherFields = [...spec.inputs, ...(onlyOutput(spec) ? [] : spec.outputs)];
  const takenNames = new Set(otherFields.map(field => field.name));
  const isTaken = (candidate: string) => takenNames.has(candidate);
  return isTaken(name) ? firstFreeName(`${name}Result`, isTaken) : name;
};

const normalizeFields = (fields: DmnField[], kind: string) => {
  const usedNames = new Set<string>();
  return fields.map(field => {
    const name = toFeelName(field.name);
    if (usedNames.has(name)) {
      throw new Error(`Duplicate ${kind} field name '${name}'`);
    }
    usedNames.add(name);
    return { name, type: field.type };
  });
};

export const normalizeSpec = (spec: DmnSpec): DmnSpec => {
  const modelName = spec.modelName.trim();
  if (!modelName) {
    throw new Error('The model needs a name');
  }
  const inputs = normalizeFields(spec.inputs, 'input');
  const outputs = normalizeFields(spec.outputs, 'output');
  if (inputs.length === 0 || outputs.length === 0) {
    throw new Error(`Select at least one input and one output field for model '${modelName}'`);
  }
  return { modelName, inputs, outputs, description: spec.description?.trim() || undefined };
};

type DmnDocument = { xml: XmlWriter; ids: UniqueIds; spec: DmnSpec; decision: string; resultType: string };

const writeDefinitions = ({ xml, ids, spec }: DmnDocument) => {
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

const writeResultType = ({ xml, ids, spec, resultType }: DmnDocument) => {
  if (onlyOutput(spec)) {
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

const writeInputs = ({ xml, ids, spec }: DmnDocument) => {
  for (const input of spec.inputs) {
    xml.open('inputData', { id: ids.of('input', input.name), name: input.name });
    xml.empty('variable', { id: ids.of('input_var', input.name), name: input.name, typeRef: input.type });
    xml.close('inputData');
  }
};

const writeInputColumn = ({ xml, ids }: DmnDocument, input: DmnField, columnNumber: number) => {
  xml.open('input', { id: ids.of('table_input', String(columnNumber)), label: input.name });
  xml.open('inputExpression', { id: ids.of('table_input_expression', String(columnNumber)), typeRef: input.type });
  xml.text('text', input.name);
  xml.close('inputExpression');
  xml.close('input');
};

const writeOutputColumn = ({ xml, ids, spec }: DmnDocument, output: DmnField) => {
  const id = ids.of('table_output', output.name);
  if (onlyOutput(spec)) {
    // a single output gets its type from the decision: the validator flags a typeRef here
    xml.empty('output', { id, label: output.name });
  } else {
    xml.empty('output', { id, name: output.name, typeRef: output.type });
  }
};

const writePlaceholderRule = ({ xml, ids, spec }: DmnDocument) => {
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

const writeDecisionTable = (document: DmnDocument) => {
  const { xml, ids, spec, decision } = document;
  xml.open('decisionTable', { id: ids.of('table', decision), hitPolicy: 'FIRST' });
  spec.inputs.forEach((input, index) => writeInputColumn(document, input, index + 1));
  spec.outputs.forEach(output => writeOutputColumn(document, output));
  xml.empty('annotation', { name: 'Description' });
  writePlaceholderRule(document);
  xml.close('decisionTable');
};

const writeDecision = (document: DmnDocument) => {
  const { xml, ids, spec, decision, resultType } = document;
  xml.open('decision', { id: ids.of('decision', decision), name: decision });
  xml.empty('variable', { id: ids.of('decision_var', decision), name: decision, typeRef: resultType });
  for (const input of spec.inputs) {
    xml.open('informationRequirement', { id: ids.of('requirement', input.name) });
    xml.empty('requiredInput', { href: `#${ids.of('input', input.name)}` });
    xml.close('informationRequirement');
  }
  writeDecisionTable(document);
  xml.close('decision');
};

const writeShape = ({ xml, ids }: DmnDocument, elementId: string, x: number, y: number) => {
  xml.open('dmndi:DMNShape', { id: ids.of('shape', elementId), dmnElementRef: elementId, isCollapsed: false, isListedInputData: false });
  xml.empty('dc:Bounds', { x, y, width: NODE_WIDTH, height: NODE_HEIGHT });
  xml.close('dmndi:DMNShape');
};

const writeInputEdge = ({ xml, ids, decision }: DmnDocument, input: DmnField, inputX: number, decisionX: number) => {
  xml.open('dmndi:DMNEdge', {
    id: ids.of('edge', input.name),
    dmnElementRef: ids.of('requirement', input.name),
    sourceElement: ids.of('shape', ids.of('input', input.name)),
    targetElement: ids.of('shape', ids.of('decision', decision))
  });
  xml.empty('di:waypoint', { x: inputX + NODE_WIDTH / 2, y: INPUT_Y });
  xml.empty('di:waypoint', { x: decisionX + NODE_WIDTH / 2, y: DECISION_Y + NODE_HEIGHT });
  xml.close('dmndi:DMNEdge');
};

const writeDiagram = (document: DmnDocument) => {
  const { xml, ids, spec, decision } = document;
  const inputCount = spec.inputs.length;
  const inputsWidth = inputCount * NODE_WIDTH + (inputCount - 1) * NODE_GAP;
  const decisionX = MARGIN + Math.trunc((inputsWidth - NODE_WIDTH) / 2);
  xml.open('dmndi:DMNDI');
  xml.open('dmndi:DMNDiagram', { id: ids.of('diagram', spec.modelName), name: 'Default DRD', useAlternativeInputDataShape: false });
  writeShape(document, ids.of('decision', decision), decisionX, DECISION_Y);
  spec.inputs.forEach((input, index) => {
    const inputX = MARGIN + index * (NODE_WIDTH + NODE_GAP);
    writeShape(document, ids.of('input', input.name), inputX, INPUT_Y);
    writeInputEdge(document, input, inputX, decisionX);
  });
  xml.close('dmndi:DMNDiagram');
  xml.close('dmndi:DMNDI');
};

const resultTypeOf = (spec: DmnSpec, decision: string) => onlyOutput(spec)?.type ?? `t${capitalize(decision)}`;

export const generateDmn = (rawSpec: DmnSpec) => {
  const spec = normalizeSpec(rawSpec);
  const decision = decisionName(spec);
  const document: DmnDocument = { xml: new XmlWriter(), ids: new UniqueIds(), spec, decision, resultType: resultTypeOf(spec, decision) };

  document.xml.line('<?xml version="1.0" encoding="UTF-8"?>');
  writeDefinitions(document);
  writeResultType(document);
  writeInputs(document);
  writeDecision(document);
  writeDiagram(document);
  document.xml.close('definitions');
  return document.xml.toString();
};
