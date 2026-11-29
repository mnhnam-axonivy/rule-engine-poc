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

/**
 * A field of a data class in the field list of a new DMN rule.
 *
 * @param supported whether it can become an input or an output: its type is a text, a number or a truth value
 */
export type RuleField = {
  id: string;
  name: string;
  dataClass: string;
  namespace: string;
  project: string;
  type: string;
  supported: boolean;
};

/** Reports a file that cannot be read, e.g. to the log of the extension. */
export type ReportProblem = (message: string) => void;

const DATACLASS_FOLDER = 'dataclass';
const DATACLASS_EXTENSION = '.d.json';
const DEFAULT_TYPE = 'String';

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

/** @returns the declared type without packages, e.g. List<Address> for List<com.acme.Address> */
const displayType = (type: string) =>
  typeParts(type)
    .map(part => (part.isName ? simpleNameOf(part.text) : part.text))
    .join('');

/** @returns the files with that extension in the folder and its subfolders; none if the folder does not exist */
const listFiles = async (dir: string, extension: string, reportProblem?: ReportProblem) => {
  try {
    const files = await fs.promises.readdir(dir, { recursive: true });
    return files.filter(file => file.endsWith(extension)).map(file => path.join(dir, file));
  } catch (error) {
    // a project without this folder has nothing to read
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

/** @returns the data classes of the projects, read from their dataclass folders, in the order of the projects */
export const readDataClasses = async (projectDirs: string[], reportProblem?: ReportProblem) => {
  const perProject = await Promise.all(
    projectDirs.map(async projectDir => {
      const files = await listFiles(path.join(projectDir, DATACLASS_FOLDER), DATACLASS_EXTENSION, reportProblem);
      return (await Promise.all(files.map(file => readDataClass(file, projectDir, reportProblem)))).flat();
    })
  );
  return perProject.flat();
};

/** The id of a field in the field list: the webview sends it back for a chosen field. */
export const fieldId = (dataClass: DataClass, field: DataClassField) => `${dataClass.project}:${dataClass.qualifiedName}.${field.name}`;

/** @returns every field of the data classes. A field of a type that is not supported is listed, but cannot be chosen. */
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
