import type {
  FixtureEntries,
  FixtureLink,
  FixtureValue,
} from './misc-fixtures.js';
import {
  numberOf,
  recordOf,
  stringOf,
} from '../values.js';
import type { AnySpec } from '../cases.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { TOOLS } from '../../src/tool-registry.js';

const linkValueOf = function linkValueOf(
  key: 'absoluteSymlink' | 'hardlink' | 'symlink',
  value: unknown,
): FixtureLink {
  const text: string = stringOf(value, key);
  if (key === 'symlink') {
    return { symlink: text };
  }
  if (key === 'hardlink') {
    return { hardlink: text };
  }
  return { absoluteSymlink: text };
};

const fixtureValueOf = function fixtureValueOf(raw: unknown): FixtureValue {
  if (raw === null || typeof raw === 'string') {
    return raw;
  }
  const entry: Readonly<Record<string, unknown>> = recordOf(raw, 'fixture entry');
  if ('buffer' in entry) {
    return Buffer.alloc(numberOf(entry.buffer, 'buffer'));
  }
  const keys: readonly ('absoluteSymlink' | 'hardlink' | 'symlink')[] = [
    'symlink',
    'hardlink',
    'absoluteSymlink',
  ];
  const key = keys.find((name): boolean => name in entry);
  if (key !== NO_VALUE) {
    return linkValueOf(key, entry[key]);
  }
  throw new TypeError('invalid fixture entry');
};

export const fixtureEntriesOf = (raw: unknown): FixtureEntries => {
  const source: Readonly<Record<string, unknown>> = recordOf(raw, 'fixture entries');
  return Object.fromEntries(
    Object.entries(source).map(
      ([name, value]: readonly [string, unknown]): [string, FixtureValue] => [name, fixtureValueOf(value)],
    ),
  );
};
const TOOL_SPECS: ReadonlyMap<string, AnySpec> = new Map(
  TOOLS.map((spec: AnySpec): [string, AnySpec] => [spec.name, spec]),
);

export const toolSpecOf = function toolSpecOf(name: string): AnySpec {
  const found: AnySpec | undefined = TOOL_SPECS.get(name);
  if (found === NO_VALUE) {
    throw new Error(`missing test tool: ${name}`);
  }
  return found;
};
