import { type CaseRow, register } from './command-support-cli-runner.js';
import { magic1, magic42 } from '../magic-numbers.js';
import {
  namedKey22,
  namedKey33,
  namedKey37,
  namedKey47,
  namedKey57,
  namedKey67,
} from '../named-keys.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import { failure } from './command-support-cli-fixture.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { resolveCommandEnvVars } from '../../src/tools/command.js';

const ROWS: readonly CaseRow[] = [
  [
    'command environment validation',
    'returns an empty object when the option is unset',
    async (): Promise<void> => {
      await Promise.resolve();
      expect(resolveCommandEnvVars(NO_VALUE)).toEqual({});
    },
  ],
  [
    'command environment validation',
    'accepts standard names and string values, including empty',
    async (): Promise<void> => {
      await Promise.resolve();
      const raw: {
        [namedKey33]: string;
        [namedKey57]: string;
        [namedKey67]: string;
      } = {
        [namedKey33]: '1',
        [namedKey57]: 'C',
        [namedKey67]: '',
      };
      expect(resolveCommandEnvVars(raw)).toEqual(raw);
    },
  ],
  [
    'command environment validation',
    'rejects non-object shapes',
    async (): Promise<void> => {
      await Promise.resolve();
      const invalid: readonly unknown[] = [
        null,
        [],
        'nope',
        magic42,
        true,
      ];
      for (const value of invalid) {
        expect((): Record<string, string> => resolveCommandEnvVars(value)).toThrow(/must be an object/u);
      }
    },
  ],
  [
    'command environment validation',
    'rejects invalid environment names without echoing the key',
    async (): Promise<void> => {
      await eachSequential([
        '1BAD',
        'BAD-NAME',
        'BAD NAME',
        'A=B',
        'A\0B',
      ], async (name): Promise<void> => {
        const { message } = await failure((): Record<string, string> => resolveCommandEnvVars({ [name]: 'x' }));
        expect(message).toMatch(/invalid environment variable name/u);
        expect(message).not.toContain(name);
      });
      expect((): Record<string, string> => resolveCommandEnvVars({ [namedKey22]: 'x' })).toThrow(
        /invalid environment variable name/u,
      );
    },
  ],
  [
    'command environment validation',
    'rejects the plugin-managed PATH and TMPDIR names',
    async (): Promise<void> => {
      await Promise.resolve();
      for (const name of ['PATH', 'TMPDIR']) {
        expect((): Record<string, string> => resolveCommandEnvVars({ [name]: 'x' })).toThrow(
          new RegExp(`cannot set ${name}`, 'u'),
        );
      }
    },
  ],
  [
    'command environment validation',
    'rejects non-string and NUL values without echoing the value',
    async (): Promise<void> => {
      const invalid: readonly unknown[] = [
        magic1,
        null,
        true,
        {},
      ];
      for (const value of invalid) {
        expect((): Record<string, string> => resolveCommandEnvVars({ [namedKey37]: value })).toThrow(
          /must be a string/u,
        );
      }
      const { message } = await failure(
        (): Record<string, string> => resolveCommandEnvVars({ [namedKey47]: 's3cret\0value' }),
      );
      expect(message).toMatch(/NUL/u);
      expect(message).not.toContain('s3cret');
    },
  ],
];

register(ROWS);
