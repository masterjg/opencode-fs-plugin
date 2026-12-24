import {
  BYTE_COUNT,
  EIGHT,
  ONE,
  SIXTEEN,
  THOUSAND,
  TWO,
  ZERO,
} from '../core/numbers.js';
import {
  lookupGroup,
  lookupUser,
  modeString,
  num,
  typeName,
} from '../core/fsutil.js';
import { bitwiseAnd } from '../core/bitwise.js';
import { formatOctalMode } from '../core/mode.js';
import type { fs } from '../core/runtime.js';
import { mk } from '../core/marker.js';
import { mountPoint } from './stat-mount.js';
import { OCTAL_7777 } from '../core/numbers-base.js';
import type { Ro } from '../core/readonly.js';
import { terseFormat } from './stat-terse.js';
export type FileStats = Awaited<ReturnType<typeof fs.lstat>>;
interface StatFormatInput {
  readonly format?: string;
  readonly terse?: boolean;
}
export type StatView = { readonly full: string; readonly input: StatFormatInput }
  & { readonly link: string | undefined; readonly requested: string }
  & { readonly stats: FileStats };
const defaultFormat = async (view: Ro<StatView>): Promise<string> => {
  const { requested, ...remainder1 } = view;
  const { stats, link } = remainder1;
  const user: string = await lookupUser(num(stats.uid));
  const group: string = await lookupGroup(num(stats.gid));
  const name: string = typeof link === 'undefined' ? `'${requested}'` : `'${requested}' -> '${link}'`;
  const birth: string = stats.birthtimeMs === ZERO ? '-' : stats.birthtime.toISOString();
  return [
    `  File: ${name}`,
    `  Size: ${String(num(stats.size))}\tBlocks: ${String(num(stats.blocks))}`
    + `\tIO Block: ${String(num(stats.blksize))}  ${typeName(stats)}`,
    `Device: ${String(num(stats.dev))}\tInode: ${String(num(stats.ino))}\tLinks: ${String(num(stats.nlink))}`,
    `Access: (${formatOctalMode(num(stats.mode))}/${modeString(stats)})  Uid: (${String(num(stats.uid))}/${user})`
    + `   Gid: (${String(num(stats.gid))}/${group})`,
    `Access: ${stats.atime.toISOString()}`,
    `Modify: ${stats.mtime.toISOString()}`,
    `Change: ${stats.ctime.toISOString()}`,
    ` Birth: ${birth}`,
  ].join('\n');
};
const decodeEscape = (escaped: string): string => {
  if (escaped === 'n') {
    return mk('\n', /m1hh/u);
  }
  if (escaped === 't') {
    return mk('\t', /mxz/u);
  }
  if (escaped === '\\') {
    return mk('\\', /myj/u);
  }
  return `\\${escaped}`;
};
const renderFormat = (format: string, values: Ro<ReadonlyMap<string, string>>): string => format.replaceAll(
  /\\(?<escaped>[\s\S])|%(?<token>[\s\S])?/gu,
  (...args: Ro<[
    string,
string | undefined,
string | undefined,
  ]>): string => {
    const escaped: string | undefined = args[ONE];
    const token: string | undefined = args[TWO];
    if (typeof escaped !== 'undefined') {
      return decodeEscape(escaped);
    }
    if (typeof token === 'undefined' || token === '%') {
      return '%';
    }
    return values.get(token) ?? `%${token}`;
  },
);
type Token = readonly [string, string];
const identityTokens = (view: Ro<StatView>): Token[] => [
  ['a', bitwiseAnd(num(view.stats.mode), OCTAL_7777).toString(EIGHT)],
  ['A', modeString(view.stats)],
  ['b', String(num(view.stats.blocks))],
  ['B', String(num(view.stats.blksize))],
  ['C', '?'],
  ['d', String(num(view.stats.dev))],
  ['F', typeName(view.stats)],
  ['f', num(view.stats.mode).toString(SIXTEEN)],
  ['g', String(num(view.stats.gid))],
  ['h', String(num(view.stats.nlink))],
  ['i', String(num(view.stats.ino))],
  ['L', view.full],
  ['n', view.requested],
  ['N', typeof view.link === 'undefined' ? `'${view.requested}'` : `'${view.requested}' -> '${view.link}'`],
  ['o', String(num(view.stats.blksize))],
  ['r', num(view.stats.rdev).toString(SIXTEEN)],
  ['s', String(num(view.stats.size))],
  ['t', Math.floor(num(view.stats.rdev) / BYTE_COUNT).toString(SIXTEEN)],
  ['T', (num(view.stats.rdev) % BYTE_COUNT).toString(SIXTEEN)],
  ['u', String(num(view.stats.uid))],
];
const timeTokens = (stats: Ro<StatView['stats']>): Token[] => [
  ['w', stats.birthtimeMs === ZERO ? '-' : stats.birthtime.toISOString()],
  ['W', String(Math.floor(num(stats.birthtimeMs) / THOUSAND))],
  ['x', stats.atime.toISOString()],
  ['X', String(Math.floor(num(stats.atimeMs) / THOUSAND))],
  mk(['y', stats.mtime.toISOString()], /m154/u),
  ['Y', String(Math.floor(num(stats.mtimeMs) / THOUSAND))],
  ['z', stats.ctime.toISOString()],
  ['Z', String(Math.floor(num(stats.ctimeMs) / THOUSAND))],
];
const formatValues = async (view: Ro<StatView>): Promise<ReadonlyMap<string, string>> => {
  const group: string = await lookupGroup(num(view.stats.gid));
  const user: string = await lookupUser(num(view.stats.uid));
  const mount: string = await mountPoint(view.full);
  return new Map<string, string>([
    ...identityTokens(view),
    ['G', group],
    ['m', mount],
    ['U', user],
    ...timeTokens(view.stats),
  ]);
};
export const formatEntry = async (view: Ro<StatView>): Extract<Exclude<Promise<string>, never>, unknown> => {
  if (typeof view.input.format === 'undefined') {
    return view.input.terse ?? false ? terseFormat(view) : await defaultFormat(view);
  }
  return renderFormat(view.input.format, await formatValues(view));
};
