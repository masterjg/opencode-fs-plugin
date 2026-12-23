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

const buildRegex = (input: DeepReadonly<Input>): RegExp => compileRegex(
  wrapPattern(escapePattern(input), input),
  regexFlags(input),
);

/** Search request fields for one tool call. */
interface SearchRequest {
  readonly ctx: RunContext;
  readonly input: Input;
  readonly io: IO;
}

/**
 * Resolves file targets and builds the inclusion predicate.
 *
 * @param request - Run context and parsed input.
 * @param paths - Requested paths.
 * @returns Resolved search targets.
 */
const resolveSearchTargets = async (
  { ctx, input }: DeepReadonly<Pick<SearchRequest, 'ctx' | 'input'>>,
  paths: readonly string[],
): Promise<Target[]> => await resolveTargets(
  {
    ctx,
    input,
    isIncluded: buildFilter(input),
  },
  paths,
);

/**
 * Searches stdin or resolved files.
 *
 * @param ctx - Run context.
 * @param input - Parsed input.
 * @param io - Tool streams.
 * @param targets - Resolved targets.
 * @returns Search output.
 */
const findOutput = async (
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<Input>,
  io: DeepReadonly<IO>,
  targets: DeepReadonly<readonly Target[]>,
): Promise<SearchOutput> => {
  const regex: RegExp = buildRegex(input);
  if (targets.length === ZERO) {
    return await searchStdin({
      input,
      io,
      regex,
    });
  }
  return await searchFiles(
    ctx,
    targets,
    regex,
    input,
  );
};

/**
 * Renders the grep result.
 *
 * @param found - Search output.
 * @param files - Number of searched files.
 * @returns The grep result.
 */
const renderSearch = (found: DeepReadonly<SearchOutput>, files: number): ToolResult => textResult(
  found.output.map((line: string): string => `${line}\n`).join(''),
  { files, matched: found.matchedAny },
  found.matchedAny ? ZERO : ONE,
);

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
}: DeepReadonly<SearchRequest>): Promise<ToolResult> => {
  const paths: string[] = pathsFrom(input) ?? [];
  const targets: Target[] = await resolveSearchTargets({ ctx, input }, paths);
  if (paths.length > ZERO && targets.length === ZERO) {
    return textResult(
      '',
      { files: ZERO, matched: false },
      ONE,
    );
  }
  const found: SearchOutput = await findOutput(
    ctx,
    input,
    io,
    targets,
  );
  return renderSearch(found, targets.length);
};
export const grepTool: ToolSpec<Input> = {
  description: [
    'Search file contents with Linux `grep` semantics (`-i`, `-v`, `-n`, `-H`, `-h`, `-l`, `-L`, `-c`,',
    '`-o`, `-w`, `-x`, `-F`, `-r`, `-A/-B/-C`, `--include`, `--exclude`).',
  ].join(' '),
  mutates: false,
  name: 'grep',
  pipeable: 'filter',
  run: async (
    ctx: DeepReadonly<RunContext>,
    input: DeepReadonly<Input>,
    io: DeepReadonly<IO>,
  ): Promise<ToolResult> => await searchRequest({
    ctx,
    input,
    io,
  }),
  schema: inputSchema,
};
