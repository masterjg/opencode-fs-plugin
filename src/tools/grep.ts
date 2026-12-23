import { buildFilter, resolveTargets } from './grep-targets.js';
import { errorMessage, FsError } from '../core/errors.js';
import {
  type Input,
  inputSchema,
  type SearchOutput,
  type Target,
} from './grep-types.js';
import {
  type IO,
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import { ONE, ZERO } from '../core/numbers.js';
import { searchFiles, searchStdin } from './grep-match.js';
import type { DeepReadonly } from '../core/readonly.js';
import { pathsFrom } from '../core/aliases.js';

/**
 * Wrap a pattern construction failure as an invalid-input error.
 *
 * @param error - Original failure.
 * @returns The invalid-pattern error.
 */
const patternError = (error: unknown): FsError => new FsError(`Invalid pattern: ${errorMessage(error)}`, 'invalid');

/**
 * Compile the search pattern with the requested word, line and flag options.
 *
 * @param input - Tool input.
 * @returns Compiled matcher.
 */
const escapePattern = (input: DeepReadonly<Input>): string => {
  if (input.fixed ?? false) {
    return input.pattern.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
  }
  return input.pattern;
};

const wrapPattern = (pattern: string, input: DeepReadonly<Input>): string => {
  let wrapped: string = pattern;
  if (input.word ?? false) {
    wrapped = `\\b(?:${wrapped})\\b`;
  }
  if (input.line ?? false) {
    wrapped = `^(?:${wrapped})$`;
  }
  return wrapped;
};

const regexFlags = (input: DeepReadonly<Input>): string => {
  const ignoreCase: string = input.ignoreCase ?? false ? 'i' : '';
  const onlyMatching: string = input.onlyMatching ?? false ? 'g' : '';
  return `${ignoreCase}${onlyMatching}`;
};

const compileRegex = (pattern: string, flags: string): RegExp => {
  try {
    return new RegExp(pattern, flags);
  } catch (error: unknown) {
    throw patternError(error);
  }
};

const buildRegex = (input: DeepReadonly<Input>): RegExp =>
  compileRegex(wrapPattern(escapePattern(input), input), regexFlags(input));

/**
 * Search files or stdin and render the grep output.
 *
 * @param request - Run context, parsed grep input and IO streams.
 * @returns The grep result.
 */
const searchRequest = async ({
  ctx,
  input,
  io,
}: DeepReadonly<{
  ctx: RunContext;
  input: Input;
  io: IO;
}>): Promise<ToolResult> => {
  const regex: RegExp = buildRegex(input);
  const isIncluded: (file: string) => boolean = buildFilter(input);
  const paths: string[] = pathsFrom(input) ?? [];
  const targets: Target[] = await resolveTargets(
    {
      ctx,
      input,
      isIncluded,
    },
    paths,
  );
  if (paths.length > ZERO && targets.length === ZERO) {
    return textResult(
      '',
      { files: ZERO, matched: false },
      ONE,
    );
  }
  const found: SearchOutput
    = targets.length === ZERO
      ? await searchStdin({
        input,
        io,
        regex,
      })
      : await searchFiles(
        ctx,
        targets,
        regex,
        input,
      );
  return textResult(
    found.output.map((line: string): string => `${line}\n`).join(''),
    { files: targets.length, matched: found.matchedAny },
    found.matchedAny ? ZERO : ONE,
  );
};
export const grepTool: ToolSpec<Input> = {
  description:
    'Search file contents with Linux `grep` semantics (`-i`, `-v`, `-n`, `-H`, `-h`, `-l`, `-L`, `-c`, `-o`, `-w`, `-x`, `-F`, `-r`, `-A/-B/-C`, `--include`, `--exclude`).',
  mutates: false,
  name: 'grep',
  pipeable: 'filter',
  run: async (ctx: DeepReadonly<RunContext>, input: DeepReadonly<Input>, io: DeepReadonly<IO>): Promise<ToolResult> =>
    await searchRequest({
      ctx,
      input,
      io,
    }),
  schema: inputSchema,
};
