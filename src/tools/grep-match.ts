import { collect, inputStream } from '../core/stream.js';
import {
  emitContext,
  emitMatches,
  freshRegex,
  recordSummary,
  windowConfig,
} from './grep-lines.js';
import {
  type Input,
  type RowContext,
  type SearchOutput,
  type SearchResult,
  type SearchRun,
  type SearchSource,
  SUMMARY_FLAGS,
  type Target,
} from './grep-types.js';
import type { IO, RunContext } from '../core/types.js';
import {
  NEGATIVE_ONE,
  ONE,
  ZERO,
} from '../core/numbers.js';
import { anyTrue } from '../core/text-tool.js';
import type { DeepReadonly } from '../core/readonly.js';
import { fromErrno } from '../core/errors.js';
import { fs } from '../core/runtime.js';
import { mapLimit } from '../core/parallel.js';
import { NO_VALUE } from '../core/absent.js';

/** Test one row, update the counters, and apply the requested output mode. @param index - Row index. @param context - Row context. @param state - Accumulated search state. @returns Next state and whether the scan must stop. */
const rowMatches = function rowMatches(context: DeepReadonly<RowContext>, row: string): boolean {
  const isMatch: boolean = freshRegex(context.regex).test(row);
  return context.input.invert ?? false ? !isMatch : isMatch;
};

/** Reports whether a search reached its configured match limit. @param context - Row context. @param state - Accumulated search state. @returns True when scanning should stop. */
const reachedLimit = function reachedLimit(context: DeepReadonly<RowContext>, state: DeepReadonly<SearchRun>): boolean {
  return typeof context.config.maxCount !== 'undefined' && state.count >= context.config.maxCount;
};

const runRow = (
  index: number,
  context: DeepReadonly<RowContext>,
  state: DeepReadonly<SearchRun>,
): { readonly state: SearchRun; readonly stop: boolean } => {
  const row: string = String(context.rows[index]);
  if (!rowMatches(context, row)) {
    return { state, stop: false };
  }
  let next: SearchRun = {
    ...state,
    count: state.count + ONE,
    matched: true,
  };
  if (anyTrue(context.input, SUMMARY_FLAGS)) {
    next = recordSummary(context, next);
  } else if (context.input.onlyMatching ?? false) {
    next = emitMatches(
      row,
      context,
      index,
      next,
    );
  } else {
    next = emitContext(
      index,
      context,
      next,
    );
  }
  return { state: next, stop: reachedLimit(context, next) };
};

/** Append the trailing count and non-matching-file lines. @param context - Row context. @param state - Accumulated search state. @returns Updated state. */
const countLine = function countLine(
  context: DeepReadonly<RowContext>,
  state: DeepReadonly<SearchRun>,
): string | undefined {
  if (!(context.input.count ?? false)) {
    return NO_VALUE;
  }
  const maxCount: number | undefined = context.config.maxCount;
  return `${context.showName ? `${context.name}:` : ''}${String(Math.min(state.count, maxCount ?? state.count))}`;
};

const withoutMatchLine = function withoutMatchLine(
  context: DeepReadonly<RowContext>,
  state: DeepReadonly<SearchRun>,
): string | undefined {
  return (context.input.filesWithoutMatch ?? false) && !state.matched ? context.name : NO_VALUE;
};

const finishSearch = (context: DeepReadonly<RowContext>, state: DeepReadonly<SearchRun>): SearchRun => {
  const lines: string[] = [...state.lines];
  const counted: string | undefined = countLine(context, state);
  if (typeof counted !== 'undefined') {
    lines.push(counted);
  }
  const unmatched: string | undefined = withoutMatchLine(context, state);
  if (typeof unmatched !== 'undefined') {
    lines.push(unmatched);
  }
  return { ...state, lines };
};

/** Search one buffer with grep output semantics. @param name - Display name of the input. @param data - Input bytes. @param source - Compiled matcher, input and display settings. @returns Output lines and match flag. */
const searchBuffer = (name: string, data: DeepReadonly<Buffer>, source: DeepReadonly<SearchSource>): SearchResult => {
  if (data.includes(ZERO)) {
    const matched: boolean = freshRegex(source.regex).test(data.toString('utf8'));
    return { lines: matched ? [`Binary file ${name} matches`] : [], matched };
  }
  const rows: string[] = data.toString('utf8').split('\n');
  if (rows.at(NEGATIVE_ONE) === '') {
    rows.pop();
  }
  const context: RowContext = {
    config: windowConfig(source.input),
    input: source.input,
    name,
    regex: source.regex,
    rows,
    showName: source.showName,
  };
  let state: SearchRun = {
    count: ZERO,
    lastPrinted: NEGATIVE_ONE,
    lines: [],
    matched: false,
  };
  for (let index: number = 0; index < rows.length; index += ONE) {
    const { state: nextState, stop }: { readonly state: SearchRun; readonly stop: boolean } = runRow(
      index,
      context,
      state,
    );
    state = nextState;
    if (stop) {
      break;
    }
  }
  state = finishSearch(context, state);
  return { lines: [...state.lines], matched: state.matched };
};

/** Search the piped stdin buffer. @param regex - Compiled matcher. @param input - Tool input. @param io - IO streams. @returns Output lines and match flag. */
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

/** Read one target and search its content. @param target - Search target. @param source - Compiled matcher, input and display settings. @returns Search result, or undefined when suppressed. */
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

/** Read and search every target in bounded parallel. @param ctx - Run context. @param targets - Resolved targets. @param regex - Compiled matcher. @param input - Tool input. @returns Output lines and match flag. */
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
