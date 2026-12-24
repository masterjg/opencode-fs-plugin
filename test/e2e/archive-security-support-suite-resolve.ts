import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  arrayOf,
  numberOf,
  recordOf,
  stringOf,
} from '../values.js';
import type { Member } from './archive-security-support-model.js';
import { mv } from '../magic-numbers.js';
import { resolveBytes } from './archive-security-support-suite-bytes.js';
import type {
  SuiteFixture,
} from './archive-security-support-suite-model.js';

const markerRoot = (fixture: SuiteFixture, value: unknown): string => path.join(fixture.root, stringOf(value, 'root'));

const markerOutside = (fixture: SuiteFixture, value: unknown): string => {
  const base: string = stringOf(value, 'outside');
  return path.join(fixture.outside, base);
};

const MARKERS: Readonly<Record<string, (fixture: SuiteFixture, value: unknown) => unknown>> = {
  $outside: markerOutside,
  $outsideFile: (fixture: SuiteFixture): string => fixture.outsideFile,
  $relativeOutside: (fixture: SuiteFixture): string => path.relative(fixture.root, fixture.outsideFile),
  $root: markerRoot,
};

const NOT_MARKER: symbol = Symbol('not-marker');

const resolveMarker = (
  fixture: SuiteFixture,
  key: string,
  value: unknown,
): unknown => {
  if (key === '$bytes') {
    return resolveBytes(value);
  }
  const marker = MARKERS[key];
  if (typeof marker === 'undefined') {
    return NOT_MARKER;
  }
  return marker(fixture, value);
};

type Recurse = (value: unknown) => unknown;
type Entries = readonly (readonly [string, unknown])[];

const resolvePlain = (entries: Entries, recurse: Recurse): Record<string, unknown> => {
  const copy: Record<string, unknown> = {};
  for (const [key, value] of entries) {
    copy[key] = recurse(value);
  }
  return copy;
};

const resolveWith = (
  fixture: SuiteFixture,
  value: unknown,
  recurse: Recurse,
): unknown => {
  if (Array.isArray(value)) {
    return value.map(recurse);
  }
  if (typeof value !== 'object' || value === null) {
    return value;
  }
  const entries: Entries = Object.entries(recordOf(value, 'value'));
  const [first] = entries;
  if (entries.length === mv('magic1') && typeof first !== 'undefined') {
    const [key, item] = first;
    const marked: unknown = resolveMarker(
      fixture,
      key,
      item,
    );
    if (marked === NOT_MARKER) {
      return resolvePlain(entries, recurse);
    }
    return marked;
  }
  return resolvePlain(entries, recurse);
};

/** Resolves arg declarative value recursively against arg fixture. */
export const resolveValue = function resolveValue(fixture: SuiteFixture, value: unknown): unknown {
  return resolveWith(
    fixture,
    value,
    (item: unknown): unknown => resolveValue(fixture, item),
  );
};

/** Resolves arg path value against arg fixture root. */
export const resolvePath = (fixture: SuiteFixture, value: unknown): string => {
  const resolved: unknown = resolveValue(fixture, value);
  const text: string = stringOf(resolved, 'path');
  return path.isAbsolute(text) ? text : path.join(fixture.root, text);
};

/** Resolves declarative archive members. */
export const resolveMembers = (fixture: SuiteFixture, value: unknown): Member[] => {
  const resolved: unknown = resolveValue(fixture, value);
  return arrayOf(resolved, 'members').map((item: unknown): Member => {
    const source: Readonly<Record<string, unknown>> = recordOf(item, 'member');
    const member: Member = {
      mode: numberOf(source.mode, 'mode'),
      name: stringOf(source.name, 'name'),
    };
    if (typeof source.data === 'string') {
      member.data = Buffer.from(source.data);
    } else if (Buffer.isBuffer(source.data)) {
      member.data = source.data;
    }
    if (typeof source.target === 'string') {
      member.target = source.target;
    }
    if (source.directory === true) {
      member.directory = true;
    }
    return member;
  });
};

/** Writes bytes into arg path below arg root, creating parents. */
export const writeAt = async (
  fixture: SuiteFixture,
  filePath: unknown,
  data: unknown,
): Promise<void> => {
  const target: string = resolvePath(fixture, filePath);
  await fs.mkdir(path.dirname(target), { recursive: true });
  const content: string | Buffer = typeof data === 'string' || Buffer.isBuffer(data)
    ? data
    : resolveBytes(data);
  await fs.writeFile(target, content);
};
