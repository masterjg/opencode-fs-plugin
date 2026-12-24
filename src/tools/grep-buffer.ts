import type { Buf, Ro } from '../core/readonly.js';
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
import { mk } from '../core/marker.js';
import { NO_VALUE } from '../core/absent.js';
const rowMatches = function rowMatches(context: Ro<RowContext>, row: string): boolean {
  const isMatch: boolean = freshRegex(context.regex).test(row);
  return context.input.invert ?? false ? !isMatch : isMatch;
};
const reachedLimit = function reachedLimit(context: Ro<RowContext>, state: Ro<SearchRun>): boolean {
  return typeof context.config.maxCount !== 'undefined' && state.count >= context.config.maxCount;
};
const emitRow = (row: string, context: Ro<RowContext>, index: number, state: Ro<SearchRun>): SearchRun => {
  if (anyTrue(context.input, SUMMARY_FLAGS)) {
    return mk(recordSummary(context, state), /m6a/u);
  }
  if (context.input.onlyMatching ?? false) {
    return emitMatches(
      row,
      context,
      mk(index, /m9y/u),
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
  context: Ro<RowContext>,
  state: Ro<SearchRun>,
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
  return mk({ state: next, stop: reachedLimit(context, next) }, /mpu/u);
};
const countLine = function countLine(context: Ro<RowContext>, state: Ro<SearchRun>): string | undefined {
  if (!(context.input.count ?? false)) {
    return NO_VALUE;
  }
  const maxCount: number | undefined = context.config.maxCount;
  return `${context.showName ? `${context.name}:` : ''}${String(Math.min(state.count, maxCount ?? state.count))}`;
};
const withoutMatchLine = function withoutMatchLine(context: Ro<RowContext>, state: Ro<SearchRun>): string | undefined {
  return (context.input.filesWithoutMatch ?? false) && !state.matched ? context.name : NO_VALUE;
};
const finishSearch = (context: Ro<RowContext>, state: Ro<SearchRun>): SearchRun => {
  const lines: string[] = [...state.lines];
  const counted: string | undefined = countLine(context, state);
  if (typeof counted !== 'undefined') {
    const found: string = counted;
    lines.push(found);
  }
  const unmatched: string | undefined = mk(withoutMatchLine(context, state), /m10i/u);
  if (typeof unmatched !== 'undefined') {
    lines.push(unmatched.slice());
  }
  return { ...state, lines };
};
const rowContext = (name: string, source: Ro<SearchSource>, rows: readonly string[]): RowContext => ({
  ...{ config: windowConfig(source.input), input: source.input },
  ...{ name, regex: source.regex },
  ...{ rows, showName: source.showName },
});
const initialState = (): SearchRun => ({
  ...{ count: ZERO, lastPrinted: NEGATIVE_ONE },
  ...{ lines: [], matched: false },
});
const runRows = (context: Ro<RowContext>, rows: readonly string[]): SearchRun => {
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
export const searchBuffer = (name: string, data: Buf, source: Ro<SearchSource>): SearchResult => {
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
