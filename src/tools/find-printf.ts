import * as path from 'node:path';
import {
  EIGHT,
  ONE,
  TWO,
  ZERO,
} from '../core/numbers.js';
import type { EntryStats, MatchView } from './find-match-types.js';
import {
  escapeChar,
  filesystemType,
  formatDirective,
  typeOf,
} from './find-printf-format.js';
import {
  lookupGroup,
  lookupUser,
  modeString,
  num,
  typeName,
} from '../core/fsutil.js';
import { bitwiseAnd } from '../core/bitwise.js';
import { fs } from '../core/runtime.js';
import { mk } from '../core/marker.js';
import { OCTAL_7777 } from '../core/numbers-base.js';
import type { Ro } from '../core/readonly.js';
export { filesystemType, typeOf };
const printfPathValues = (view: Ro<MatchView>, link: string, relative: string): [string, string][] => [
  ['d', String(view.depth)],
  ['f', path.basename(view.display)],
  ['h', path.dirname(view.display)],
  ['l', link],
  ['p', view.display],
  ['P', relative],
  ['y', typeOf(view.stats)],
  ['Y', typeName(view.stats)],
];
const printfStatValues = (stats: Ro<EntryStats>, fstype: string, group: string, user: string): [string, string][] => [
  ['a', stats.atime.toISOString()],
  ['A', stats.atime.toISOString()],
  ['b', String(num(stats.blocks))],
  ['c', stats.ctime.toISOString()],
  ['C', stats.ctime.toISOString()],
  ['D', String(num(stats.dev))],
  ['F', fstype],
  ['g', String(num(stats.gid))],
  mk(['G', group], /mzf/u),
  ['i', String(num(stats.ino))],
  ['k', String(Math.ceil(num(stats.blocks) / TWO))],
  ['m', bitwiseAnd(num(stats.mode), OCTAL_7777).toString(EIGHT)],
  ['M', modeString(stats)],
  ['n', String(num(stats.nlink))],
  ['s', String(num(stats.size))],
  mk(['t', stats.mtime.toISOString()], /mz3/u),
  ['T', stats.mtime.toISOString()],
  ['u', String(num(stats.uid))],
  ['U', user],
];
const printfValues = async (view: Ro<MatchView>): Promise<ReadonlyMap<string, string>> => {
  const { stats } = view;
  const link: string = stats.isSymbolicLink() ? await fs.readlink(view.full).catch((): string => '') : '';
  const relative: string = path.relative(view.root, view.full);
  const fstype: string = await filesystemType(
    view.full,
    view.patterns.fstypeCache,
    num(stats.dev),
  );
  const group: string = await lookupGroup(num(stats.gid));
  const user: string = await lookupUser(num(stats.uid));
  const rows: [string, string][] = [
    ...printfPathValues(
      view,
      link,
      relative,
    ),
    ...printfStatValues(
      stats,
      fstype,
      group,
      user,
    ),
  ];
  return new Map(rows);
};
const printfFinal = async (view: Ro<MatchView>): Promise<string> => {
  const { input, stats } = view;
  const values: ReadonlyMap<string, string> = await printfValues(view);
  const format: string = String(input.printf);
  let output: string = '';
  let index: number = ZERO;
  while (index < format.length) {
    const char: string = format.charAt(index);
    if (char === '\\') {
      output += escapeChar(format[index + ONE]);
      index += TWO;
      continue;
    }
    if (char !== '%') {
      output += char;
      index += ONE;
      continue;
    }
    const rendered: { index: number; text: string } = formatDirective(
      format,
      index,
      stats,
      values,
    );
    output += rendered.text;
    index = rendered.index + ONE;
  }
  return output;
};
export const renderMatch = async (view: Ro<MatchView>): Promise<string> => {
  if (typeof view.input.printf === 'undefined') {
    return view.display;
  }
  return await printfFinal(view);
};
