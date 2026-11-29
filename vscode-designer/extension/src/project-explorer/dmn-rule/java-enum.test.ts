import fs from 'fs';
import os from 'os';
import path from 'path';
import { expect, test } from 'vitest';
import { enumConstants, readEnums } from './java-enum';

test.describe('enumConstants', () => {
  test('the constants of an enum, also with arguments, annotations, comments and a body', () => {
    const source = `package com.acme;
      /** the segments */
      public enum Segment {
        @Deprecated GOLD("g"), // the best
        SILVER("s") { @Override public String toString() { return "silver"; } },
        /* the rest */ STANDARD;
        private final String code;
        Segment(String code) { this.code = code; }
        Segment() { this(""); }
      }`;
    expect(enumConstants(source, 'Segment')).toEqual(['GOLD', 'SILVER', 'STANDARD']);
  });

  test('a class is no enum', () => {
    expect(enumConstants('public class Segment { }', 'Segment')).toBeUndefined();
  });

  test('the enum of that name, also behind another one or inside a class', () => {
    expect(enumConstants('enum Other { X } public enum Wanted { Y, Z }', 'Wanted')).toEqual(['Y', 'Z']);
    expect(enumConstants('public class Outer { public enum Inner { P, Q } }', 'Inner')).toEqual(['P', 'Q']);
    expect(enumConstants('public enum SegmentType { A }', 'Segment')).toBeUndefined();
    expect(enumConstants('public enum\n\tSegment\n{ A,\n B }', 'Segment')).toEqual(['A', 'B']);
  });

  test('an annotation with arguments is no constant', () => {
    const source = 'public enum Level { @Marker(value = 1) LOW, @com.acme.Marker(names = { "a", "b" })HIGH, @Deprecated OLD }';
    expect(enumConstants(source, 'Level')).toEqual(['LOW', 'HIGH', 'OLD']);
  });

  test('string and char literals are no code: neither a // nor a bracket nor a comma in them ends a constant', () => {
    const urls = 'public enum Tier { GOLD("http://gold.example"), SILVER("http://silver.example"), STANDARD("none"); }';
    expect(enumConstants(urls, 'Tier')).toEqual(['GOLD', 'SILVER', 'STANDARD']);
    const brackets = `public enum Token { OPEN("("), CLOSE(")"), COMMA(','), QUOTE("\\"),"), NONE }`;
    expect(enumConstants(brackets, 'Token')).toEqual(['OPEN', 'CLOSE', 'COMMA', 'QUOTE', 'NONE']);
    const textBlock = 'public enum Doc { A("""\n  /* not a comment ) } \n  """), B }';
    expect(enumConstants(textBlock, 'Doc')).toEqual(['A', 'B']);
  });

  test('an enum without constants is no enum: it has no value to allow', () => {
    expect(enumConstants('public enum Nothing { ; static int count() { return 0; } }', 'Nothing')).toBeUndefined();
    expect(enumConstants('public enum Nothing { }', 'Nothing')).toBeUndefined();
  });
});

test.describe('readEnums', () => {
  test('the constants of the types that have a Java source; a source that cannot be read is reported', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dmn-rule-'));
    try {
      const sourceDir = path.join(dir, 'src', 'com', 'acme');
      fs.mkdirSync(sourceDir, { recursive: true });
      fs.writeFileSync(path.join(sourceDir, 'Segment.java'), 'package com.acme; public enum Segment { GOLD, SILVER }');
      fs.writeFileSync(path.join(sourceDir, 'Address.java'), 'package com.acme; public class Address { }');
      // a folder named like a source cannot be read as a file
      fs.mkdirSync(path.join(sourceDir, 'Broken.java'));
      const problems: string[] = [];
      const enums = await readEnums([dir], ['com.acme.Segment', 'com.acme.Address', 'com.acme.Broken', 'java.io.File'], message =>
        problems.push(message)
      );
      expect(enums.get('com.acme.Segment')).toEqual(['GOLD', 'SILVER']);
      expect(enums.get('com.acme.Address')).toBeUndefined();
      expect(enums.has('java.io.File')).toBe(false);
      expect(problems).toHaveLength(1);
      expect(problems[0]).toContain('Broken.java');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
