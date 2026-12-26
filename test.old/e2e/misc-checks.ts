import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  arrayOf,
  numberOf,
  recordOf,
  stringOf,
} from '../values.js';
import {
  KIBIBYTE,
  NUMBER_512,
  ONE,
} from '../../src/core/numbers.js';
import { listingCheck, requestCheck } from './misc-check-listing.js';
import { pathExists, type RunSpecResult } from '../helpers.js';
import type { CaseContext } from '../cases.js';
import type { CheckHook } from '../case-builder.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { humanSize } from '../../src/core/format.js';
import { NO_VALUE } from '../../src/core/absent.js';
import type { Stats } from 'node:fs';

const stdoutOf = (result: DeepReadonly<RunSpecResult<never>>): string => result.result.stdout.toString();

const statCheck = (
  kind: 'mode' | 'size' | 'mtime',
): (value: unknown) => CheckHook => (value: unknown): CheckHook => {
  const [name, expected] = arrayOf(value, kind);
  return async (result, { root }: DeepReadonly<CaseContext>): Promise<void> => {
    expect(result).toBeDefined();
    const stats: Stats = await fs.stat(path.join(root, stringOf(name, 'path')));
    let actual: unknown;
    if (kind === 'mode') {
      actual = stats.mode % NUMBER_512;
    } else if (kind === 'size') {
      actual = stats.size;
    } else {
      actual = stats.mtime.toISOString();
    }
    expect(actual).toBe(expected);
  };
};

type Maker = (value: unknown) => CheckHook;
type CheckEntry = readonly [string, Maker];

const pathCheck = (value: unknown, exact: boolean): CheckHook => (result, { root }): void => {
  const wanted: string = path.join(root, stringOf(value, 'path'));
  const stdout: string = result.result.stdout.toString();
  if (exact) {
    expect(stdout).toBe(wanted);
  } else {
    expect(stdout).toContain(wanted);
  }
};

const stdoutHook = (
  check: (stdout: string, value: unknown) => void,
): Maker => (value: unknown): CheckHook => (result): void => {
  check(stdoutOf(result), value);
};

const containsCheck = (key: string, present: boolean): Maker => stdoutHook((stdout, value): void => {
  expect(stdout.includes(stringOf(value, key))).toBe(present);
});

const markersCheck = stdoutHook((stdout, value): void => {
  for (const marker of arrayOf(value, 'markers').map((item: unknown): string => stringOf(item, 'marker'))) {
    expect(stdout).toContain(marker);
  }
});

const hasLacksCheck = stdoutHook((stdout, value): void => {
  const [has, lacks] = arrayOf(value, 'hasLacks');
  expect(stdout).toContain(stringOf(has, 'has'));
  expect(stdout).not.toContain(stringOf(lacks, 'lacks'));
});

const CHECK_ENTRIES: readonly CheckEntry[] = [
  ['actionList', (value): CheckHook => listingCheck(value, false)],
  ['trashList', (value): CheckHook => listingCheck(value, true)],
  ['mode', statCheck('mode')],
  ['exists', (): CheckHook => async (result): Promise<void> => {
    expect(await pathExists(stdoutOf(result).trim())).toBe(true);
  }],
  ['request', requestCheck],
  ['has', containsCheck('has', true)],
  ['hardlink', (value): CheckHook => {
    const [left, right] = arrayOf(value, 'hardlink');
    return async (result, { root }): Promise<void> => {
      expect(result).toBeDefined();
      const leftStats: Stats = await fs.lstat(path.join(root, stringOf(left, 'left')));
      const rightStats: Stats = await fs.lstat(path.join(root, stringOf(right, 'right')));
      expect(leftStats.ino).toBe(rightStats.ino);
    };
  }],
  ['lacks', containsCheck('lacks', false)],
  ['markers', markersCheck],
  ['hasPath', (value): CheckHook => pathCheck(value, false)],
  ['pathEquals', (value): CheckHook => pathCheck(value, true)],
  ['lineHas', (value): CheckHook => {
    const [line, text] = arrayOf(value, 'lineHas');
    return (result): void => {
      const output: string | undefined = stdoutOf(result).split('\n')
        .at(numberOf(line, 'line'));
      expect(output ?? '').toContain(stringOf(text, 'text'));
    };
  }],
  ['mtime', statCheck('mtime')],
  ['emptyDir', (value): CheckHook => async (result, { root }): Promise<void> => {
    expect(result).toBeDefined();
    expect(await fs.readdir(path.join(root, stringOf(value, 'dir')))).toEqual([]);
  }],
  ['hasLacks', hasLacksCheck],
  ['du', (value): CheckHook => async (result, { root }): Promise<void> => {
    const file: Stats = await fs.stat(path.join(root, 'dir/a'));
    const dir: Stats = await fs.stat(path.join(root, 'dir'));
    const total: number = (file.blocks + dir.blocks) * NUMBER_512;
    const wanted: string = stringOf(value, 'du') === 'human'
      ? humanSize(total)
      : `${Math.ceil(total / KIBIBYTE)}`;
    expect(result.result.stdout.toString()).toBe(`${wanted}\tdir\n`);
  }],
  ['lines', (value): CheckHook => (result): void => {
    expect(stdoutOf(result).split('\n')
      .filter(Boolean)).toHaveLength(numberOf(value, 'lines'));
  }],
  ['noBlankLine', (): CheckHook => (result): void => {
    expect(stdoutOf(result)).not.toContain('\n\n');
  }],
  ['symlink', (value): CheckHook => async (result, { root }): Promise<void> => {
    expect(result).toBeDefined();
    expect((await fs.lstat(path.join(root, stringOf(value, 'path')))).isSymbolicLink()).toBe(true);
  }],
  ['size', statCheck('size')],
  ['longer', (value): CheckHook => (result): void => {
    expect(stdoutOf(result).length).toBeGreaterThan(numberOf(value, 'longer'));
  }],
  ['wcColumns', (value): CheckHook => (result): void => {
    expect(stdoutOf(result).trim()
      .split(/\s+/u)).toEqual(arrayOf(value, 'wcColumns'));
  }],
  ['exitCode', (value): CheckHook => (result): void => {
    expect(result.result.exitCode).toBe(numberOf(value, 'exitCode'));
  }],
  ['trash', (value): CheckHook => async (result, { root }): Promise<void> => {
    expect(result).toBeDefined();
    const names: readonly string[] = arrayOf(value, 'trash')
      .map((item: unknown): string => stringOf(item, 'trash'));
    expect((await fs.readdir(path.join(root, 'data/Trash/files'))).sort()).toEqual(names);
  }],
];

const CHECK_MAKERS: ReadonlyMap<string, Maker> = new Map(CHECK_ENTRIES);

const makeCheckError = (): RangeError => new RangeError('invalid check descriptor');

export const checkOf = (raw: unknown): CheckHook => {
  const records: readonly (readonly [string, unknown])[] = Object.entries(recordOf(raw, 'check'));
  const [first] = records;
  if (records.length !== ONE || first === NO_VALUE) {
    throw makeCheckError();
  }
  const entry: readonly [string, unknown] = first;
  const [kind, value] = entry;
  const maker: Maker | undefined = CHECK_MAKERS.get(kind);
  if (maker === NO_VALUE) {
    throw makeCheckError();
  }
  return maker(value);
};
