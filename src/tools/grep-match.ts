import { collect, inputStream } from '../core/stream.js';
import type {
  Input,
  SearchOutput,
  SearchResult,
  SearchSource,
  Target,
} from './grep-types.js';
import type { IO, RunContext } from '../core/types.js';
import type { DeepReadonly } from '../core/readonly.js';
import { fromErrno } from '../core/errors.js';
import { fs } from '../core/runtime.js';
import { mapLimit } from '../core/parallel.js';
import { NO_VALUE } from '../core/absent.js';
import { ONE } from '../core/numbers.js';
import { searchBuffer } from './grep-buffer.js';

/**
 * Search the piped stdin buffer.
 *
 * @param regex - Compiled matcher.
 * @param input - Tool input.
 * @param io - IO streams.
 * @returns Output lines and match flag.
 */
export const searchStdin = async (
  options: DeepReadonly<{
    input: Input;
    io: IO;
    regex: RegExp;
  }>,
): Promise<SearchOutput> => {
  const data: Buffer = await collect(inputStream([], options.io.stdin));
  const result: SearchResult = searchBuffer('(standard input)', data, {
    input: options.input,
    regex: options.regex,
    showName: false,
  });
  return { matchedAny: result.matched, output: result.lines };
};

/**
 * Read one target and search its content.
 *
 * @param target - Search target.
 * @param source - Compiled matcher, input and display settings.
 * @returns Search result, or undefined when suppressed.
 */
const readAndSearch = async (
  target: DeepReadonly<Target>,
  source: DeepReadonly<SearchSource>,
): Promise<SearchResult | undefined> => {
  let data: Buffer;
  try {
    data = await fs.readFile(target.full);
  } catch (error: unknown) {
    if (source.input.noMessages ?? false) {
      return NO_VALUE;
    }
    throw fromErrno(error);
  }
  return searchBuffer(
    target.requested,
    data,
    source,
  );
};

/**
 * Read and search every target in bounded parallel.
 *
 * @param ctx - Run context.
 * @param targets - Resolved targets.
 * @param regex - Compiled matcher.
 * @param input - Tool input.
 * @returns Output lines and match flag.
 */
const nameShown = function nameShown(input: DeepReadonly<Input>, targetCount: number): boolean {
  if (input.noFilename ?? false) {
    return false;
  }
  return (input.withFilename ?? false) || targetCount > ONE || (input.recursive ?? false);
};

const mergeSearchResults = function mergeSearchResults(
  results: DeepReadonly<readonly (SearchResult | undefined)[]>,
): SearchOutput {
  const output: string[] = [];
  let matchedAny: boolean = false;
  for (const result of results) {
    if (typeof result === 'undefined') {
      continue;
    }
    output.push(...result.lines);
    matchedAny ||= result.matched;
  }
  return { matchedAny, output };
};

export const searchFiles = async (
  ctx: DeepReadonly<RunContext>,
  targets: DeepReadonly<Target[]>,
  regex: DeepReadonly<RegExp>,
  input: DeepReadonly<Input>,
): Promise<SearchOutput> => {
  const source: SearchSource = {
    input,
    regex,
    showName: nameShown(input, targets.length),
  };
  const results: (SearchResult | undefined)[] = await mapLimit(
    targets,
    ctx.concurrency,
    async (target: DeepReadonly<Target>): Promise<SearchResult | undefined> => await readAndSearch(target, source),
    ctx.signal,
  );
  return mergeSearchResults(results);
};
