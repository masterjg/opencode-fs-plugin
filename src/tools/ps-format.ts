import {
  FOUR,
  SIX,
  TEN,
  TWO,
  ZERO,
} from '../core/numbers.js';
import { textResult, type ToolResult } from '../core/types.js';
import type { DeepReadonly } from '../core/readonly.js';

export interface ProcessRow {
  comm: string;
  command: string;
  pid: number;
  ppid: number;
  rssBytes: number;
  startTime: number;
  state: string;
  threads: number;
  uid: number;
  user: string;
}

/** Render the JSON report. @param rows - Process rows. @returns Command result. */
export const jsonResult = function jsonResult(rows: DeepReadonly<ProcessRow[]>): ToolResult {
  return textResult(`${JSON.stringify(
    rows,
    null,
    TWO,
  )}\n`, { processes: rows.length });
};

/**
 * Render the table report.
 *
 * @param rows - Process rows. @param noHeader - Whether the header row is omitted. @returns Command result.
 */
export const tableResult = function tableResult(rows: DeepReadonly<ProcessRow[]>, noHeader: boolean): ToolResult {
  const table: string[] = rows.map((row: DeepReadonly<ProcessRow>): string => {
    const cells: string[] = [
      String(row.pid).padStart(SIX),
      String(row.ppid).padStart(SIX),
      row.user.padEnd(TEN),
      row.state.padEnd(FOUR),
      String(row.rssBytes).padStart(TEN),
      row.command,
    ];
    return cells.join(' ');
  });
  const header: string = [
    'PID'.padStart(SIX),
    'PPID'.padStart(SIX),
    'USER'.padEnd(TEN),
    'STAT'.padEnd(FOUR),
    'RSS'.padStart(TEN),
    'COMMAND',
  ].join(' ');
  const lines: string[] = noHeader ? table : [header, ...table];
  return textResult(lines.length > ZERO ? `${lines.join('\n')}\n` : '', { processes: rows.length });
};
