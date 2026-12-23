import type {
  Input,
  RowContext,
  SearchConfig,
  SearchRun,
} from './grep-types.js';
import { ONE, ZERO } from '../core/numbers.js';
import type { DeepReadonly } from '../core/readonly.js';

/**
 * Clones a regex so testing never leaves a non-zero `lastIndex`.
 *
 * @param regex - Source regex.
 * @returns A fresh regex with the same flags.
 */
export const freshRegex = (regex: DeepReadonly<RegExp>): RegExp => new RegExp(regex.source, regex.flags);

/** Derive the match-window limits from the tool input. @param input - Tool input. @returns Effective limits. */
export const windowConfig = (input: DeepReadonly<Input>): SearchConfig => ({
  after: input.after ?? input.context ?? ZERO,
  before: input.before ?? input.context ?? ZERO,
  maxCount: input.maxCount ?? input.limit,
});

/**
 * Record one `-l` file-level summary hit.
 *
 * @param context - Row context.
 * @param state - Accumulated search state.
 * @returns Updated state.
 */
export const recordSummary = (context: DeepReadonly<RowContext>, state: DeepReadonly<SearchRun>): SearchRun => {
  if ((context.input.filesWithMatches ?? false) && !state.lines.includes(context.name)) {
    return { ...state, lines: [...state.lines, context.name] };
  }
  return state;
};

/**
 * Emit only the matching parts of one precomputed row.
 *
 * @param row - Row text.
 * @param context - Row context.
 * @param index - Row index.
 * @param state - Accumulated search state.
 * @returns Updated state.
 */
export const emitMatches = (
  row: string,
  context: DeepReadonly<RowContext>,
  index: number,
  state: DeepReadonly<SearchRun>,
): SearchRun => {
  const lines: string[] = [...state.lines];
  const namePrefix: string = context.showName ? `${context.name}:` : '';
  const numberPrefix: string = context.input.lineNumbers ?? false ? `${String(index + ONE)}:` : '';
  for (const match of row.matchAll(freshRegex(context.regex))) {
    lines.push(`${namePrefix}${numberPrefix}${match[ZERO]}`);
  }
  return { ...state, lines };
};

/**
 * Format one context row with the matching separator and prefix.
 *
 * @param current - Context row index.
 * @param index - Matching row index.
 * @param context - Row context.
 * @returns Formatted line.
 */
const contextLine = (current: number, index: number, context: DeepReadonly<RowContext>): string => {
  const separator: '-' | ':' = current === index ? ':' : '-';
  const prefix: string = context.showName ? `${context.name}${separator}` : '';
  const lineNumber: string = context.input.lineNumbers ?? false ? `${String(current + ONE)}${separator}` : '';
  return `${prefix}${lineNumber}${String(context.rows[current])}`;
};

/**
 * Emit one row together with its before/after context window.
 *
 * @param index - Row index.
 * @param context - Row context.
 * @param state - Accumulated search state.
 * @returns Updated state.
 */
export const emitContext = (
  index: number,
  context: DeepReadonly<RowContext>,
  state: DeepReadonly<SearchRun>,
): SearchRun => {
  const start: number = Math.max(ZERO, index - context.config.before);
  const end: number = Math.min(context.rows.length - ONE, index + context.config.after);
  const lines: string[] = [...state.lines];
  let lastPrinted: number = state.lastPrinted;
  for (let current: number = start; current <= end; current += ONE) {
    if (current <= lastPrinted) {
      continue;
    }
    lines.push(contextLine(
      current,
      index,
      context,
    ));
    lastPrinted = current;
  }
  return {
    ...state,
    lastPrinted,
    lines,
  };
};
