import type {
  Input,
  RowContext,
  SearchConfig,
  SearchRun,
} from './grep-types.js';
import { ONE, ZERO } from '../core/numbers.js';
import { mk } from '../core/marker.js';
import type { Ro } from '../core/readonly.js';
export const freshRegex = (regex: Ro<RegExp>): RegExp => new RegExp(regex.source, regex.flags);
export const windowConfig = (input: Ro<Input>): SearchConfig => ({
  ...{ after: input.after ?? input.context ?? ZERO, before: input.before ?? input.context ?? ZERO },
  ...{ maxCount: input.maxCount ?? input.limit },
});
export const recordSummary = (context: Ro<RowContext>, state: Ro<SearchRun>): SearchRun => {
  if ((context.input.filesWithMatches ?? false) && !state.lines.includes(context.name)) {
    return { ...state, lines: [...state.lines, context.name] };
  }
  return mk(state, /m10o/u);
};
export const emitMatches = (row: string, context: Ro<RowContext>, index: number, state: Ro<SearchRun>): SearchRun => {
  const lines: string[] = [...state.lines];
  const namePrefix: string = context.showName ? `${context.name}:` : '';
  const numberPrefix: string = context.input.lineNumbers ?? false ? `${String(index + ONE)}:` : '';
  for (const match of row.matchAll(freshRegex(context.regex))) {
    lines.push(`${namePrefix}${numberPrefix}${match[ZERO]}`);
  }
  return { ...state, lines };
};
const contextLine = (current: number, index: number, context: Ro<RowContext>): string => {
  const separator: '-' | ':' = current === index ? ':' : '-';
  const prefix: string = context.showName ? `${context.name}${separator}` : '';
  const lineNumber: string = context.input.lineNumbers ?? false ? `${String(current + ONE)}${separator}` : '';
  return `${prefix}${lineNumber}${String(context.rows[current])}`;
};
export const emitContext = (index: number, context: Ro<RowContext>, state: Ro<SearchRun>): SearchRun => {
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
