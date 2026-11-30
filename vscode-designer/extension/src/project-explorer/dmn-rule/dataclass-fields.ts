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
  projectDir: string;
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
    const last = parts.at(-1);
    if (last?.isName === isName) {
      last.text += character;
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

const listFiles = async (dir: string, extension: string, reportProblem?: ReportProblem) => {
  try {
    const files = await fs.promises.readdir(dir, { recursive: true });
    return files.filter(file => file.endsWith(extension)).map(file => path.join(dir, file));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      reportProblem?.(`Cannot list the files of ${dir}: ${error}`);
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

const readDataClass = async (file: string, projectDir: string, reportProblem?: ReportProblem) => {
  try {
    const dataClass = parseDataClass(await fs.promises.readFile(file, 'utf-8'), projectDir);
    return dataClass ? [dataClass] : [];
  } catch (error) {
    reportProblem?.(`Cannot read the data class ${file}: ${error}`);
    return [];
  }
};

export const readDataClasses = async (projectDirs: string[], reportProblem?: ReportProblem) => {
  const perProject = await Promise.all(
    projectDirs.map(async projectDir => {
      const files = await listFiles(path.join(projectDir, DATACLASS_FOLDER), DATACLASS_EXTENSION, reportProblem);
      return (await Promise.all(files.map(file => readDataClass(file, projectDir, reportProblem)))).flat();
    })
  );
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
