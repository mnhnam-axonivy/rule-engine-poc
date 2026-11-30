import fs from 'fs';
import path from 'path';
import { isAsciiLetterOrDigit } from './characters';
import { dmnTypeOf } from './dmn-type';

export type DataClassField = { name: string; type: string };

export type DataClass = {
  qualifiedName: string;
  simpleName: string;
  namespace: string;
  project: string;
  fields: DataClassField[];
};

export type RuleField = {
  id: string;
  name: string;
  dataClass: string;
  namespace: string;
  project: string;
  type: string;
  supported: boolean;
};

export type ReportProblem = (message: string) => void;

const DATACLASS_FOLDER = 'dataclass';
const DATACLASS_EXTENSION = '.d.json';
const DEFAULT_TYPE = 'String';

const simpleNameOf = (qualifiedName: string) => qualifiedName.substring(qualifiedName.lastIndexOf('.') + 1);

const isTypeNameCharacter = (character: string) =>
  isAsciiLetterOrDigit(character) || character === '_' || character === '$' || character === '.';

type TypePart = { text: string; isName: boolean };

/** e.g. List, <, com.acme.Address and > for List<com.acme.Address> */
const typeParts = (declared: string) => {
  const parts: TypePart[] = [];
  for (const character of declared) {
    const isName = isTypeNameCharacter(character);
    const previousPart = parts.at(-1);
    if (previousPart?.isName === isName) {
      previousPart.text += character;
    } else {
      parts.push({ text: character, isName });
    }
  }
  return parts;
};

const displayType = (type: string) =>
  typeParts(type)
    .map(part => (part.isName ? simpleNameOf(part.text) : part.text))
    .join('');

const listFiles = async (directory: string, extension: string, reportProblem?: ReportProblem) => {
  try {
    const files = await fs.promises.readdir(directory, { recursive: true });
    return files.filter(file => file.endsWith(extension)).map(file => path.join(directory, file));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      reportProblem?.(`Cannot list the files of ${directory}: ${error}`);
    }
    return [];
  }
};

export const parseDataClass = (json: string, projectDirectory: string): DataClass | undefined => {
  const content = JSON.parse(json) as { simpleName?: string; namespace?: string; fields?: Array<{ name?: string; type?: string }> };
  if (!content.simpleName) {
    return undefined;
  }
  const namespace = content.namespace ?? '';
  return {
    qualifiedName: namespace ? `${namespace}.${content.simpleName}` : content.simpleName,
    simpleName: content.simpleName,
    namespace,
    project: path.basename(projectDirectory),
    fields: (content.fields ?? []).flatMap(field => (field.name ? [{ name: field.name, type: field.type?.trim() || DEFAULT_TYPE }] : []))
  };
};

const readDataClass = async (file: string, projectDirectory: string, reportProblem?: ReportProblem) => {
  try {
    const dataClass = parseDataClass(await fs.promises.readFile(file, 'utf-8'), projectDirectory);
    return dataClass ? [dataClass] : [];
  } catch (error) {
    reportProblem?.(`Cannot read the data class ${file}: ${error}`);
    return [];
  }
};

const readProjectDataClasses = async (projectDirectory: string, reportProblem?: ReportProblem) => {
  const files = await listFiles(path.join(projectDirectory, DATACLASS_FOLDER), DATACLASS_EXTENSION, reportProblem);
  const dataClasses = await Promise.all(files.map(file => readDataClass(file, projectDirectory, reportProblem)));
  return dataClasses.flat();
};

export const readDataClasses = async (projectDirectories: string[], reportProblem?: ReportProblem) => {
  const perProject = await Promise.all(projectDirectories.map(directory => readProjectDataClasses(directory, reportProblem)));
  return perProject.flat();
};

export const fieldId = (dataClass: DataClass, field: DataClassField) => `${dataClass.project}:${dataClass.qualifiedName}.${field.name}`;

export const ruleFields = (dataClasses: DataClass[]): RuleField[] =>
  dataClasses.flatMap(dataClass =>
    dataClass.fields.map(field => ({
      id: fieldId(dataClass, field),
      name: field.name,
      dataClass: dataClass.simpleName,
      namespace: dataClass.namespace,
      project: dataClass.project,
      type: displayType(field.type),
      supported: dmnTypeOf(field.type) !== undefined
    }))
  );
