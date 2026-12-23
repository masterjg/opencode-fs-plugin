import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  booleanOf,
  errorOf,
  jsonOf,
  jsonRecordOf,
  numberOf,
  stringOf,
} from '../values.js';
import type { ConformanceContext, ConformanceResult } from './types.js';
import {
  magic0,
  magic1,
  magic124,
  magic2,
} from '../magic-numbers.js';
import {
  namedKey81,
  namedKey83,
  namedKey84,
  namedKey87,
} from '../named-keys.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { execFile } from 'node:child_process';
import { NO_VALUE } from '../../src/core/absent.js';

/** One named assertion used by JSON conformance cases. */
export type NamedCheck = (
  result: DeepReadonly<ConformanceResult>,
  context: ConformanceContext,
  input: Readonly<Record<string, unknown>>,
) => void | Promise<void>;

/** GNU cat option for every formatting field. */
const CAT_ARGS: Readonly<Record<string, string>> = {
  number: '-n',
  numberNonBlank: '-b',
  showEnds: '-E',
  showNonPrinting: '-v',
  showTabs: '-T',
  squeezeBlank: '-s',
};

/** Parsed command envelope. */
type CommandOutput = Readonly<{
  exitCode: number;
  stdout: string;
  timedOut: boolean;
}>;

/**
 * Parses a command envelope from rendered content.
 *
 * @param content - Rendered tool content.
 * @returns Parsed command output.
 */
const commandOutputOf = (content: string): CommandOutput => {
  const record: Record<string, unknown> = jsonRecordOf(content, 'command output');
  const output: CommandOutput = {
    exitCode: numberOf(record.exitCode, 'command output.exitCode'),
    stdout: stringOf(record.stdout, 'command output.stdout'),
    timedOut: booleanOf(record.timedOut, 'command output.timedOut'),
  };
  return output;
};

const ORACLE = <const>{
  async cat(
    input: Readonly<Record<string, unknown>>,
    result: DeepReadonly<ConformanceResult>,
    context: ConformanceContext,
  ): Promise<void> {
    const expected: string = await ORACLE.run(input, context.root);
    if (result.content !== expected) {
      throw new Error(
        `cat output differs from GNU cat: ${JSON.stringify(result.content)} !== ${JSON.stringify(expected)}`,
      );
    }
  },

  catArgs(input: Readonly<Record<string, unknown>>): string[] {
    return Object.entries(CAT_ARGS)
      .filter(([name]: DeepReadonly<[string, string]>): boolean => input[name] === true)
      .map(([, arg]: DeepReadonly<[string, string]>): string => arg);
  },

  async command(
    result: DeepReadonly<ConformanceResult>,
    context: ConformanceContext,
    input: Readonly<Record<string, unknown>>,
  ): Promise<void> {
    await Promise.resolve();
    const output: CommandOutput = commandOutputOf(result.content);
    const actual: unknown = jsonOf(output.stdout);
    if (JSON.stringify(actual) !== JSON.stringify(ORACLE.probe(input, context.root))) {
      throw new Error(`probe payload differs: ${output.stdout}`);
    }
    if (output.exitCode !== magic0) {
      throw new Error(`probe exited ${String(output.exitCode)}`);
    }
  },

  async copy(
    context: ConformanceContext,
    input: Readonly<Record<string, unknown>>,
    result: DeepReadonly<ConformanceResult>,
  ): Promise<void> {
    const destination: string = stringOf(input.destination, 'destination');
    const body: string = await fs.readFile(path.join(context.root, destination), 'utf8');
    if (body !== 'source\n') {
      throw new Error(`copied bytes differ for ${destination}`);
    }
    if (result.metadata.force !== (input.force === true)) {
      throw new Error(`force metadata differs for ${destination}`);
    }
    if (input.verbose === true && !result.content.includes('src.txt')) {
      throw new Error(`verbose report missing for ${destination}`);
    }
    if (input.verbose !== true && result.content !== '') {
      throw new Error(`unexpected report for ${destination}`);
    }
  },

  normalize(text: string, input: Readonly<Record<string, unknown>>): string {
    if (input.number !== true && input.numberNonBlank !== true) {
      return text;
    }
    return text
      .split('\n')
      .map((line: string): string => line.replace(/^(?<digits>\s*\d+)\t/u, '$<digits>  '))
      .join('\n');
  },

  probe(input: Readonly<Record<string, unknown>>, root: string): object {
    const args: readonly string[] = Array.isArray(input.args) ? input.args.map(String) : [];
    const separator: number = args.indexOf('--');
    return {
      args: separator === -magic1 ? args.slice(magic2) : args.slice(separator + magic1),
      cwd: input.cwd === NO_VALUE ? root : path.join(root, stringOf(input.cwd, 'cwd')),
      env: input.envVars === NO_VALUE ? null : 'yes',
      input: input.stdin === NO_VALUE ? '' : stringOf(input.stdin, 'stdin'),
    };
  },

  async run(input: Readonly<Record<string, unknown>>, root: string): Promise<string> {
    const files: string[] = Array.isArray(input.paths) ? input.paths.map(String) : [stringOf(input.path, 'path')];
    return await new Promise((resolve, reject): void => {
      execFile(
        'cat',
        [...ORACLE.catArgs(input), ...files],
        { cwd: root, encoding: 'utf8' },
        (error: DeepReadonly<Error | null>, stdout: string): void => {
          if (error === null) {
            resolve(ORACLE.normalize(stdout, input));
          } else {
            reject(errorOf(error));
          }
        },
      );
    });
  },

  timeout(result: DeepReadonly<ConformanceResult>): void {
    const output: CommandOutput = commandOutputOf(result.content);
    if (!output.timedOut || output.exitCode !== magic124) {
      throw new Error(`unexpected timeout envelope: ${result.content}`);
    }
  },
};

/** Named checks referenced by JSON manifests. */
export const CHECKS: Readonly<Record<string, NamedCheck>> = {
  [namedKey81]: async (
    result,
    context,
    input,
  ): Promise<void> => await ORACLE.cat(
    input,
    result,
    context,
  ),
  [namedKey83]: async (
    result,
    context,
    input,
  ): Promise<void> => await ORACLE.command(
    result,
    context,
    input,
  ),
  [namedKey84]: (result): void => ORACLE.timeout(result),
  [namedKey87]: async (
    result,
    context,
    input,
  ): Promise<void> => await ORACLE.copy(
    context,
    input,
    result,
  ),
};
