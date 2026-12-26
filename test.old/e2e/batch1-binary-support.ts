import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  EIGHT,
  NUMBER_127,
  NUMBER_257,
  NUMBER_300,
  NUMBER_31,
  NUMBER_69,
  NUMBER_76,
  NUMBER_80,
  ONE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import {
  NUMBER_13,
  NUMBER_137,
  NUMBER_139,
  NUMBER_254,
  NUMBER_255,
  NUMBER_70,
  NUMBER_71,
  NUMBER_78,
} from '../numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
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
  ['png', [...[...[NUMBER_137, NUMBER_80], ...[NUMBER_78, NUMBER_71]], NUMBER_13]],
  ['elf', [...[...[NUMBER_127, NUMBER_69], ...[NUMBER_76, NUMBER_70]], TWO]],
  ['gzip', [...[NUMBER_31, NUMBER_139], EIGHT]],
  ['data', [...[ZERO, ONE], ...[TWO, NUMBER_255]]],
  ['invalid', [NUMBER_255, NUMBER_254]],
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
  const tar: Buffer = Buffer.alloc(NUMBER_300);
  tar.write(
    'ustar',
    NUMBER_257,
    'latin1',
  );
  await writeSeed(root, ['tar', tar]);
};

export const FORMATS: readonly string[] = 'empty ascii utf8 png elf gzip data invalid tar'.split(' ');
