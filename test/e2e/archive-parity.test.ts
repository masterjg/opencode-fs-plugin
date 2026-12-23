import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type CaseContext,
  defineToolCases,
} from '../cases.js';
import { pipeCases, textCases } from './archive-parity-support.js';
import { describe } from 'vitest';
import { makeSandbox } from '../helpers.js';

/**
 * Creates a sandbox with the archive fixture file.
 *
 * @returns The case context.
 */
const setup = async function setup(): Promise<CaseContext> {
  const { root, sb }: CaseContext = await makeSandbox('fs-archive-parity-');
  await fs.writeFile(path.join(root, 'data.txt'), 'streamed\n');
  return { root, sb };
};

describe('archive stream input', (): void => {
  defineToolCases(
    'creates tar and zip archives from text input',
    setup,
    textCases,
  );
  defineToolCases(
    'feeds tar and zip from a pipe',
    setup,
    pipeCases,
  );
});
