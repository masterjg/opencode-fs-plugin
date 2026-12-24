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
  namedKey81,
  namedKey83,
  namedKey84,
  namedKey87,
} from '../named-keys.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { execFile } from 'node:child_process';
import { mv } from '../magic-numbers.js';
import { NO_VALUE } from '../../src/core/absent.js';

type CheckInput = Readonly<Record<string, unknown>>;
type CheckResult = DeepReadonly<ConformanceResult>;
type CheckContext = ConformanceContext;

/** One named assertion used by JSON conformance cases. */
export type NamedCheck = (
  result: CheckResult,
  context: CheckContext,
  input: CheckInput,
) => void | Promise<void>;

/** GNU cat option for every formatting field. */
const CAT_ARGS: Readonly<Record<string, string>> = {
  ...{ number: '-n', numberNonBlank: '-b' },
  ...{ showEnds: '-E', showNonPrinting: '-v' },
  ...{ showTabs: '-T', squeezeBlank: '-s' },
};

/** Parsed command envelope. */
type CommandOutput = Readonly<{
  exitCode: number;
  stdout: string;
  timedOut: boolean;
}>;

/** Parses a command output envelope from rendered content. */
const commandOutputOf = (content: string): CommandOutput => {
  const record: Record<string, unknown> = jsonRecordOf(content, 'command output');
  const exitCode: number = numberOf(record.exitCode, 'command output.exitCode');
  const stdout: string = stringOf(record.stdout, 'command output.stdout');
  const timedOut: boolean = booleanOf(record.timedOut, 'command output.timedOut');
  return {
    exitCode,
    stdout,
    timedOut,
  };
};

const ensure = (condition: boolean, message: string): void => {
  if (!condition) {
    throw new Error(message);
  }
};

const checkCopyRun = async (
  result: CheckResult,
  request: readonly [CheckContext, CheckInput],
): Promise<void> => {
  const [context, input] = request;
  const destination: string = stringOf(input.destination, 'destination');
  const body: string = await fs.readFile(path.join(context.root, destination), 'utf8');
  ensure(body === 'source\n', `copied bytes differ for ${destination}`);
  ensure(result.metadata.force === (input.force === true), `force metadata differs for ${destination}`);
  ensure(input.verbose !== true || result.content.includes('src.txt'), `verbose report missing for ${destination}`);
  ensure(input.verbose === true || result.content === '', `unexpected report for ${destination}`);
};

const probeCommand = function probeCommand(input: CheckInput, root: string): object {
  const args: readonly string[] = Array.isArray(input.args) ? input.args.map(String) : [];
  const separator: number = args.indexOf('--');
  return {
    args: separator === -mv('magic1') ? args.slice(mv('magic2')) : args.slice(separator + mv('magic1')),
    cwd: input.cwd === NO_VALUE ? root : path.join(root, stringOf(input.cwd, 'cwd')),
    env: input.envVars === NO_VALUE ? null : 'yes',
    input: input.stdin === NO_VALUE ? '' : stringOf(input.stdin, 'stdin'),
  };
};

const checkCommandRun = async function checkCommandRun(
  result: CheckResult,
  request: readonly [CheckContext, CheckInput],
): Promise<void> {
  const [context, input] = request;
  await Promise.resolve();
  const output: CommandOutput = commandOutputOf(result.content);
  const actual: string = JSON.stringify(probeCommand(input, context.root));
  ensure(
    JSON.stringify(jsonOf(output.stdout)) === actual,
    `probe payload differs: ${output.stdout}`,
  );
  ensure(output.exitCode === mv('magic0'), `probe exited ${String(output.exitCode)}`);
};

const ORACLE = <const>{
  catArgs(input: CheckInput): string[] {
    return Object.entries(CAT_ARGS)
      .filter(([name]: DeepReadonly<[string, string]>): boolean => input[name] === true)
      .map(([, arg]: DeepReadonly<[string, string]>): string => arg);
  },

  checkCat: async (result: CheckResult, context: CheckContext, input: CheckInput): Promise<void> => {
    const expected: string = await ORACLE.run(input, context.root);
    ensure(
      result.content === expected,
      `cat output differs from GNU cat: ${JSON.stringify(result.content)} !== ${JSON.stringify(expected)}`,
    );
  },

  checkCommand: async (
    result: CheckResult,
    context: CheckContext,
    input: CheckInput,
  ): Promise<void> => await checkCommandRun(result, [context, input]),

  checkCopy: async (result: CheckResult, context: CheckContext, input: CheckInput): Promise<void> => await checkCopyRun(
    result,
    [context, input],
  ),

  checkTimeout: (result: CheckResult): void => {
    const output: CommandOutput = commandOutputOf(result.content);
    ensure(output.timedOut && output.exitCode === mv('magic124'), `unexpected timeout envelope: ${result.content}`);
  },

  normalize(text: string, input: CheckInput): string {
    if (input.number !== true && input.numberNonBlank !== true) {
      return text;
    }
    return text
      .split('\n')
      .map((line: string): string => line.replace(/^(?<digits>\s*\d+)\t/u, '$<digits>  '))
      .join('\n');
  },

  async run(input: CheckInput, root: string): Promise<string> {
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
};

/** Named checks referenced by JSON manifests. */
export const CHECKS: Readonly<Record<string, NamedCheck>> = {
  [namedKey81]: ORACLE.checkCat,
  [namedKey83]: ORACLE.checkCommand,
  [namedKey84]: ORACLE.checkTimeout,
  [namedKey87]: ORACLE.checkCopy,
};
