import { expect, test } from 'vitest';
import { enumConstants } from './java-enum';

test('the constants of the enum of that name, also with arguments, annotations, comments and a body', () => {
  const source = `package com.acme;
    enum Other { X }
    /** the segments */
    public enum Segment {
      @Deprecated GOLD("g"), // the best
      @Marker(level = 1) SILVER("s") { @Override public String toString() { return "silver"; } },
      /* the rest */ STANDARD;
      private final String code;
      Segment(String code) { this.code = code; }
    }`;
  expect(enumConstants(source, 'Segment')).toEqual(['GOLD', 'SILVER', 'STANDARD']);
});

test('string and char literals are no code: neither a // nor a bracket nor a comma in them ends a constant', () => {
  const source = `public enum Token { URL("http://acme.example"), OPEN("("), COMMA(','), QUOTE("\\"),"), TEXT("""\n /* ) } \n """), NONE }`;
  expect(enumConstants(source, 'Token')).toEqual(['URL', 'OPEN', 'COMMA', 'QUOTE', 'TEXT', 'NONE']);
});

test('no enum: a class, an enum of another name, an enum without constants', () => {
  expect(enumConstants('public class Segment { }', 'Segment')).toBeUndefined();
  expect(enumConstants('public enum SegmentType { A }', 'Segment')).toBeUndefined();
  expect(enumConstants('public enum Segment { ; static int count() { return 0; } }', 'Segment')).toBeUndefined();
});
