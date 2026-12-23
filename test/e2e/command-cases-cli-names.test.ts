import {
  type CaseRow,
  commandSandbox,
  register,
  runNode,
} from './command-support-cli-runner.js';
import { expect } from 'vitest';
import { isSafeExecName } from '../../src/tools/command.js';
import { namedKey58 } from '../named-keys.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { withEnv } from './command-support-cli-fixture.js';

const ROWS: readonly CaseRow[] = [
  [
    'command names',
    'accepts only bare executable names',
    async (): Promise<void> => {
      await Promise.resolve();
      expect(isSafeExecName('uv')).toBe(true);
      expect(isSafeExecName('node-22.1_x')).toBe(true);
      expect(isSafeExecName('../node')).toBe(false);
      expect(isSafeExecName('-node')).toBe(false);
    },
  ],
  [
    'command names',
    'rejects a command when PATH is unavailable',
    async (): Promise<void> => {
      await withEnv({ [namedKey58]: NO_VALUE }, async (): Promise<void> => {
        await expect(runNode(await commandSandbox(), '')).rejects.toMatchObject({ code: 'not-found' });
      });
    },
  ],
];

register(ROWS);
