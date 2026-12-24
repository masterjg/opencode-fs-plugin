import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { mv } from '../magic-numbers.js';
import { sandboxSetup } from './batch1-suite.js';

/** Creates an empty sandbox. */
export const setup = sandboxSetup('fs-batch1-binary-');

const textSeed = function textSeed(name: string, text: string): readonly [string, string] {
  return [name, text];
};

const TEXT_SEEDS: readonly (readonly [string, string])[] = [
  textSeed('empty', ''),
  textSeed('ascii', 'hello\n'),
  textSeed('utf8', 'héllo\n'),
];

const BINARY_SEEDS: readonly [string, readonly number[]][] = [
  ['png', [...[...[mv('magic0x89'), mv('magic0x50')], ...[mv('magic0x4e'), mv('magic0x47')]], mv('magic0x0d')]],
  ['elf', [...[...[mv('magic0x7f'), mv('magic0x45')], ...[mv('magic0x4c'), mv('magic0x46')]], mv('magic2')]],
  ['gzip', [...[mv('magic0x1f'), mv('magic0x8b')], mv('magic8')]],
  ['data', [...[mv('magic0'), mv('magic1')], ...[mv('magic2'), mv('magic0xff')]]],
  ['invalid', [mv('magic0xff'), mv('magic0xfe')]],
];

const writeSeed = async function writeSeed(
  root: string,
  entry: DeepReadonly<readonly [string, string | Buffer]>,
): Promise<void> {
  const [name, value] = entry;
  const target: string = path.join(root, name);
  await fs.writeFile(target, value);
};

/** Writes the file-identification fixtures. */
export const seedFormats: (root: string) => Promise<void> = async root => {
  await eachSequential(TEXT_SEEDS, async (entry): Promise<void> => await writeSeed(root, entry));
  await eachSequential(BINARY_SEEDS, async ([name, bytes]): Promise<void> => {
    await writeSeed(root, [name, Buffer.from(bytes)]);
  });
  const tar: Buffer = Buffer.alloc(mv('magic300'));
  tar.write(
    'ustar',
    mv('magic257'),
    'latin1',
  );
  await writeSeed(root, ['tar', tar]);
};

export const FORMATS: readonly string[] = 'empty ascii utf8 png elf gzip data invalid tar'.split(' ');
