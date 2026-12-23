import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { magic0o1000, magic512 } from '../magic-numbers.js';
import {
  namedKey0,
  namedKey101,
  namedKey105,
  namedKey156,
  namedKey99,
} from '../named-keys.js';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import type { Stats } from 'node:fs';

/** A fixture entry: file content, a directory, or a link to another entry. */
type FixtureValue = string | Buffer | null | { readonly symlink: string } | { readonly hardlink: string };

/**
 * Reports whether a fixture value is file content.
 *
 * @param value - Fixture value.
 * @returns Whether the value writes a file.
 */
const isFileValue = function isFileValue(value: DeepReadonly<FixtureValue>): value is string | Buffer {
  return typeof value === 'string' || Buffer.isBuffer(value);
};

/**
 * Reports whether a fixture value is a link entry.
 *
 * @param value - Fixture value.
 * @returns Whether the value creates a link.
 */
const isLinkValue = (
  value: DeepReadonly<FixtureValue>,
): value is { readonly symlink: string } | { readonly hardlink: string } => value !== null && !isFileValue(value);

/**
 * Creates one symbolic or hard link below the sandbox root.
 *
 * @param root - Sandbox root.
 * @param name - Link path relative to the root.
 * @param value - Link entry.
 * @returns Nothing.
 */
const createLink = async (
  root: string,
  name: string,
  value: { readonly symlink: string } | { readonly hardlink: string },
): Promise<void> => {
  const target: string = path.join(root, name);
  if ('symlink' in value) {
    await fs.symlink(value.symlink, target);
  } else {
    await fs.link(path.join(root, value.hardlink), target);
  }
};

/**
 * Creates the fixture entries below the sandbox root.
 *
 * A `null` value creates a directory, a string or buffer writes a file, and a
 * link entry creates a symbolic or hard link to another entry.
 *
 * @param root - Sandbox root.
 * @param entries - Relative paths mapped to their fixture value.
 * @returns Nothing.
 */
export const fixture = async (
  root: string,
  entries: DeepReadonly<Readonly<Record<string, FixtureValue>>>,
): Promise<void> => {
  const records: [string, FixtureValue][] = Object.entries(entries);
  await eachSequential(records, async ([name, value]): Promise<void> => {
    if (value === null) {
      await fs.mkdir(path.join(root, name), { recursive: true });
    }
  });
  await eachSequential(records, async ([name, value]): Promise<void> => {
    if (isFileValue(value)) {
      await fs.writeFile(path.join(root, name), value);
    }
  });
  await eachSequential(records, async ([name, value]): Promise<void> => {
    if (isLinkValue(value)) {
      await createLink(
        root,
        name,
        value,
      );
    }
  });
};

/**
 * Returns the mode's permission bits.
 *
 * @param mode - Full stat mode.
 * @returns The low permission bits.
 */
export const modeBits = (mode: number): number => mode % magic0o1000;

type ContextView = DeepReadonly<CaseContext>;

/**
 * Creates the find fixture tree with one old file.
 *
 * @param context - Fixture context.
 * @returns Nothing.
 */
export const findTree = async function findTree({ root }: ContextView): Promise<void> {
  const past: Date = new Date('2020-01-01T00:00:00Z');
  await fixture(root, {
    dir: null,
    [namedKey99]: '12345',
    [namedKey101]: 'x',
    [namedKey105]: null,
  });
  await fs.utimes(
    path.join(root, 'dir/a.txt'),
    past,
    past,
  );
};

/**
 * Measures the allocated bytes of the du fixture.
 *
 * @param root - Sandbox root.
 * @returns Allocated bytes for the directory and its file.
 */
export const duAllocated = async (root: string): Promise<number> => {
  const file: Stats = await fs.stat(path.join(root, 'dir/a'));
  const dir: Stats = await fs.stat(path.join(root, 'dir'));
  return (file.blocks + dir.blocks) * magic512;
};

/**
 * Creates the truncate reference fixture.
 *
 * @param context - Fixture context.
 * @returns Nothing.
 */
export const referenceFixture = async ({ root }: ContextView): Promise<void> => {
  await fixture(root, { ref: '1234567890', source: '12345' });
};

/** Fixture entries shared by the ls cases. */
export const LS_FIXTURE: Readonly<Record<string, string | null>> = {
  [namedKey0]: 'x',
  [namedKey156]: 'x',
  sub: null,
  visible: 'x',
};
