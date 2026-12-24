import {
  FOUR,
  SIX,
  TEN,
  TWO,
  ZERO,
} from '../core/numbers.js';
import { textResult, type ToolResult } from '../core/types.js';
import type { Ro } from '../core/readonly.js';

export type ProcessRow = { comm: string; command: string }
  & { pid: number; ppid: number }
  & { rssBytes: number; startTime: number }
  & { state: string; threads: number }
  & { uid: number; user: string };
export const jsonResult = function jsonResult(rows: Ro<ProcessRow[]>): ToolResult {
  return textResult(`${JSON.stringify(
    rows,
    null,
    TWO,
  )}\n`, { processes: rows.length });
};
export const tableResult = function tableResult(rows: Ro<ProcessRow[]>, noHeader: boolean): ToolResult {
  const table: string[] = rows.map((row: Ro<ProcessRow>): string => {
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
