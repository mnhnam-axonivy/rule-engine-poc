import fs from 'fs';
import path from 'path';
import { isAsciiLetterOrDigit, isDigit, isLetter, wordsOf } from './characters';
import { listFiles, type ReportProblem, simpleNameOf } from './dataclass-fields';

const SOURCE_FOLDER = 'src';
const JAVA_EXTENSION = '.java';

/** @returns the Java sources of the projects by qualified name; the first project with a class wins */
export const readJavaSources = async (projectDirs: string[], reportProblem?: ReportProblem) => {
  const sources = new Map<string, string>();
  for (const projectDir of projectDirs) {
    const sourceDir = path.join(projectDir, SOURCE_FOLDER);
    for (const file of await listFiles(sourceDir, JAVA_EXTENSION, reportProblem)) {
      const qualifiedName = path.relative(sourceDir, file).slice(0, -JAVA_EXTENSION.length).split(path.sep).join('.');
      if (!sources.has(qualifiedName)) {
        sources.set(qualifiedName, file);
      }
    }
  }
  return sources;
};

/** @returns the position behind the string or char literal that starts at the position; a literal ends with its line */
const literalEnd = (source: string, start: number) => {
  const quote = source.charAt(start);
  let end = start + 1;
  while (end < source.length && source.charAt(end) !== quote && source.charAt(end) !== '\n') {
    // a backslash escapes the character behind it, e.g. a quote
    end += source.charAt(end) === '\\' ? 2 : 1;
  }
  return end + 1;
};

/**
 * @returns the source without comments, and with the content of every string, text block and char literal removed,
 *          so that a `//`, a bracket or a comma inside a literal is not read as code
 */
const codeOf = (source: string) => {
  const code: string[] = [];
  let position = 0;
  while (position < source.length) {
    const character = source.charAt(position);
    if (source.startsWith('//', position)) {
      const end = source.indexOf('\n', position);
      position = end < 0 ? source.length : end;
    } else if (source.startsWith('/*', position)) {
      const end = source.indexOf('*/', position + 2);
      position = end < 0 ? source.length : end + 2;
      code.push(' ');
    } else if (source.startsWith('"""', position)) {
      const end = source.indexOf('"""', position + 3);
      position = end < 0 ? source.length : end + 3;
      code.push('""');
    } else if (character === '"' || character === "'") {
      position = literalEnd(source, position);
      code.push(character, character);
    } else {
      code.push(character);
      position++;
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

const readEnum = async (file: string, qualifiedName: string, reportProblem?: ReportProblem) => {
  try {
    return enumConstants(await fs.promises.readFile(file, 'utf-8'), simpleNameOf(qualifiedName));
  } catch (error) {
    reportProblem?.(`Cannot read the Java source ${file}: ${error}`);
    return undefined;
  }
};

/**
 * @param qualifiedNames the types that may be enums
 * @returns the constants of those types that have a Java source in the projects, by qualified name; undefined for a
 *          source that declares no enum. Each source is read once, all of them in parallel.
 */
export const readEnums = async (projectDirs: string[], qualifiedNames: string[], reportProblem?: ReportProblem) => {
  const sources = await readJavaSources(projectDirs, reportProblem);
  const read = async (qualifiedName: string, file: string) => [qualifiedName, await readEnum(file, qualifiedName, reportProblem)] as const;
  const enums = await Promise.all(
    qualifiedNames.flatMap(qualifiedName => {
      const file = sources.get(qualifiedName);
      return file ? [read(qualifiedName, file)] : [];
    })
  );
  return new Map(enums);
};
