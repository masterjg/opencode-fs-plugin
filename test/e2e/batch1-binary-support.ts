import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  magic0,
  magic0x0d,
  magic0x1f,
  magic0x45,
  magic0x46,
  magic0x47,
  magic0x4c,
  magic0x4e,
  magic0x50,
  magic0x7f,
  magic0x89,
  magic0x8b,
  magic0xfe,
  magic0xff,
  magic1,
  magic2,
  magic257,
  magic300,
  magic8,
} from '../magic-numbers.js';
import { makeSandbox } from '../helpers.js';
import type { Sandbox } from '../../src/core/sandbox.js';

/** Creates an empty sandbox. */
export const setup = async function setup(): Promise<{ root: string; sb: Sandbox }> {
  return await makeSandbox('fs-batch1-binary-');
};

const seedFormatsText = async (root: string): Promise<void> => {
  await fs.writeFile(path.join(root, 'empty'), '');
  await fs.writeFile(path.join(root, 'ascii'), 'hello\n');
  await fs.writeFile(path.join(root, 'utf8'), 'héllo\n');
};

const seedImageFormats = async (root: string): Promise<void> => {
  await fs.writeFile(path.join(root, 'png'), Buffer.from([
    magic0x89,
    magic0x50,
    magic0x4e,
    magic0x47,
    magic0x0d,
  ]));
  await fs.writeFile(path.join(root, 'elf'), Buffer.from([
    magic0x7f,
    magic0x45,
    magic0x4c,
    magic0x46,
    magic2,
  ]));
  await fs.writeFile(path.join(root, 'gzip'), Buffer.from([
    magic0x1f,
    magic0x8b,
    magic8,
  ]));
};

const seedRawFormats = async (root: string): Promise<void> => {
  await fs.writeFile(path.join(root, 'data'), Buffer.from([
    magic0,
    magic1,
    magic2,
    magic0xff,
  ]));
  await fs.writeFile(path.join(root, 'invalid'), Buffer.from([magic0xff, magic0xfe]));
  const tar: Buffer = Buffer.alloc(magic300);
  tar.write(
    'ustar',
    magic257,
    'latin1',
  );
  await fs.writeFile(path.join(root, 'tar'), tar);
};

/** Writes the file-identification fixtures. */
export const seedFormats = async function seedFormats(root: string): Promise<void> {
  await seedFormatsText(root);
  await seedImageFormats(root);
  await seedRawFormats(root);
};

export const FORMATS: readonly string[] = [
  'empty',
  'ascii',
  'utf8',
  'png',
  'elf',
  'gzip',
  'data',
  'invalid',
  'tar',
];
