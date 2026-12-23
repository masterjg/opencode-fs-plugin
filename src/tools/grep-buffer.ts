import {
  emitContext,
  emitMatches,
  freshRegex,
  recordSummary,
  windowConfig,
} from './grep-lines.js';
import {
  NEGATIVE_ONE,
  ONE,
  ZERO,
} from '../core/numbers.js';
import {
  type RowContext,
  type SearchResult,
  type SearchRun,
  type SearchSource,
  SUMMARY_FLAGS,
} from './grep-types.js';
import { anyTrue } from '../core/text-tool.js';
import type { DeepReadonly } from '../core/readonly.js';
import { NO_VALUE } from '../core/absent.js';

/**
 * Runs one predicate test for a row, honoring invert.
 *
 * @param context - Row context.
 * @param row - Row text.
 * @returns True when the row is selected.
 */
const rowMatches = function rowMatches(context: DeepReadonly<RowContext>, row: string): boolean {
  const isMatch: boolean = freshRegex(context.regex).test(row);
  return context.input.invert ?? false ? !isMatch : isMatch;
};

/**
 * Reports whether a search reached its configured match limit.
 *
 * @param context - Row context.
 * @param state - Accumulated search state.
 * @returns True when scanning should stop.
 */
const reachedLimit = function reachedLimit(context: DeepReadonly<RowContext>, state: DeepReadonly<SearchRun>): boolean {
  return typeof context.config.maxCount !== 'undefined' && state.count >= context.config.maxCount;
};

/**
 * Emits a matched row through the selected output mode.
 *
 * @param row - Row text.
 * @param context - Row context.
 * @param index - Row index.
 * @param state - Accumulated search state.
 * @returns Updated state.
 */
const emitRow = (
  row: string,
  context: DeepReadonly<RowContext>,
  index: number,
  state: DeepReadonly<SearchRun>,
): SearchRun => {
  if (anyTrue(context.input, SUMMARY_FLAGS)) {
    return recordSummary(context, state);
  }
  if (context.input.onlyMatching ?? false) {
    return emitMatches(
      row,
      context,
      index,
      state,
    );
  }
  return emitContext(
    index,
    context,
    state,
  );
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
  const next: SearchRun = emitRow(row, context, index, {
    ...state,
    count: state.count + ONE,
    matched: true,
  });
  return { state: next, stop: reachedLimit(context, next) };
};

/**
 * Builds the trailing count line.
 *
 * @param context - Row context.
 * @param state - Accumulated search state.
 * @returns The count line, or undefined.
 */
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

const rowContext = (
  name: string,
  source: DeepReadonly<SearchSource>,
  rows: readonly string[],
): RowContext => ({
  config: windowConfig(source.input),
  input: source.input,
  name,
  regex: source.regex,
  rows,
  showName: source.showName,
});

const initialState = (): SearchRun => ({
  count: ZERO,
  lastPrinted: NEGATIVE_ONE,
  lines: [],
  matched: false,
});

const runRows = (context: DeepReadonly<RowContext>, rows: readonly string[]): SearchRun => {
  let state: SearchRun = initialState();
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
  return state;
};

/**
 * Search one buffer with grep output semantics.
 *
 * @param name - Display name of the input.
 * @param data - Input bytes.
 * @param source - Compiled matcher, input and display settings.
 * @returns Output lines and match flag.
 */
export const searchBuffer = (
  name: string,
  data: DeepReadonly<Buffer>,
  source: DeepReadonly<SearchSource>,
): SearchResult => {
  if (data.includes(ZERO)) {
    const matched: boolean = freshRegex(source.regex).test(data.toString('utf8'));
    return { lines: matched ? [`Binary file ${name} matches`] : [], matched };
  }
  const rows: string[] = data.toString('utf8').split('\n');
  if (rows.at(NEGATIVE_ONE) === '') {
    rows.pop();
  }
  const context: RowContext = rowContext(
    name,
    source,
    rows,
  );
  const state: SearchRun = finishSearch(context, runRows(context, rows));
  return { lines: [...state.lines], matched: state.matched };
};
