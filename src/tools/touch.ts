import type { BigIntStats, Stats } from 'node:fs';
import type {
  Ctx,
  ToolPromise,
  ToolSpec,
} from '../core/types.js';
import { fromErrno, FsError } from '../core/errors.js';
import {
  HUNDRED,
  NUMBER_1900,
  NUMBER_2000,
  NUMBER_69,
  ONE,
  THOUSAND,
} from '../core/numbers.js';
import { decodeSchema } from '../core/json-schema.js';
import { fs } from '../core/runtime.js';
import { matchGroups } from '../core/regex-groups.js';
import { mk } from '../core/marker.js';
import { referenceStats } from '../core/fsutil.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import { runPreparedChanges } from './cp.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
type Input = InputSchemaInput;
type InputSchemaSpec = `
accessOnly:b?
date:s?
modifyOnly:b?
noCreate:b?
noDereference:b?
paths:s[]
reference:s?
timestamp:s?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJyZXF1aXJlZCI6WyJwYXRocyJdLCJwcm9wZXJ0
  aWVzIjp7ImFjY2Vzc09ubHkiOnsiZGVzY3JpcHRpb24iOiJDaGFuZ2Ugb25seSBhY2Nlc3MgdGltZSAoYC1hYCkuIiwidHlwZSI6
  ImJvb2xlYW4ifSwiZGF0ZSI6eyJkZXNjcmlwdGlvbiI6IkRhdGUgc3RyaW5nIGFjY2VwdGVkIGJ5IERhdGUucGFyc2UsIG9yIEBl
  cG9jaCAoYC1kYCkuIiwidHlwZSI6InN0cmluZyJ9LCJtb2RpZnlPbmx5Ijp7ImRlc2NyaXB0aW9uIjoiQ2hhbmdlIG9ubHkgbW9k
  aWZpY2F0aW9uIHRpbWUgKGAtbWApLiIsInR5cGUiOiJib29sZWFuIn0sIm5vQ3JlYXRlIjp7ImRlc2NyaXB0aW9uIjoiRG8gbm90
  IGNyZWF0ZSBtaXNzaW5nIGZpbGVzIChgLWNgKS4iLCJ0eXBlIjoiYm9vbGVhbiJ9LCJub0RlcmVmZXJlbmNlIjp7ImRlc2NyaXB0
  aW9uIjoiQWZmZWN0IGEgc3ltbGluayBpdHNlbGYgKGAtaGApLiIsInR5cGUiOiJib29sZWFuIn0sInBhdGhzIjp7Im1pbkl0ZW1z
  IjoxLCJ0eXBlIjoiYXJyYXkiLCJpdGVtcyI6eyJtaW5MZW5ndGgiOjEsInR5cGUiOiJzdHJpbmcifX0sInJlZmVyZW5jZSI6eyJk
  ZXNjcmlwdGlvbiI6IlVzZSBhbm90aGVyIGZpbGUncyB0aW1lcyAoYC1yYCkuIiwidHlwZSI6InN0cmluZyJ9LCJ0aW1lc3RhbXAi
  OnsiZGVzY3JpcHRpb24iOiJHTlUgLXQgdGltZXN0YW1wIFtbQ0NdWVldTU1ERGhobW1bLnNzXS4iLCJ0eXBlIjoic3RyaW5nIn19
  fQ==
`);
interface Times {
  atime: Date;
  mtime: Date;
}
const setTimes = async function setTimes(
  full: string,
  atime: Ro<Date>,
  mtime: Ro<Date>,
  noDereference: boolean,
): Promise<void> {
  try {
    if (noDereference) {
      await fs.lutimes(
        full,
        atime,
        mtime,
      );
    } else {
      await fs.utimes(
        full,
        atime,
        mtime,
      );
    }
  } catch (error: Exclude<Extract<unknown, unknown>, never>) {
    throw mk(fromErrno(error), /m116/u);
  }
};
const parseDate = function parseDate(value: string): Date {
  if (value.startsWith('@')) {
    const seconds: number = Number(value.slice(ONE));
    if (!Number.isFinite(seconds)) {
      throw new FsError(`Invalid date: ${value}`, 'invalid');
    }
    return new Date(seconds * THOUSAND);
  }
  const parsed: number = Date.parse(value);
  if (Number.isNaN(parsed)) {
    throw new FsError(`Invalid date: ${value}`, 'invalid');
  }
  return new Date(parsed);
};
const resolveYear = function resolveYear(groups: Ro<Record<string, string>>): number {
  const century: string | undefined = groups.century;
  const twoDigitYear: string | undefined = groups.year ?? groups.shortYear;
  if (typeof century !== 'undefined' && typeof twoDigitYear !== 'undefined') {
    const base: number = Number(century) * HUNDRED;
    return base + Number(twoDigitYear);
  }
  if (typeof twoDigitYear === 'undefined') {
    return new Date().getFullYear();
  }
  return Number(twoDigitYear) >= NUMBER_69 ? NUMBER_1900 + Number(twoDigitYear) : NUMBER_2000 + Number(twoDigitYear);
};
const parseGnuTimestamp = function parseGnuTimestamp(value: string): Date {
  const timestampPattern = new RegExp(
    [
      '^(?:(?<century>\\d{2})(?<year>\\d{2})|(?<shortYear>\\d{2}))?',
      '(?<month>\\d{2})(?<day>\\d{2})(?<hour>\\d{2})(?<minute>\\d{2})',
      mk('(?:\\.(?<second>\\d{2}))?$', /m14b/u),
    ].join(''),
    mk('u', /m1if/u),
  );
  const match: RegExpExecArray | null = mk(timestampPattern.exec(value), /m1le/u);
  if (match === null) {
    throw new FsError(`Invalid timestamp: ${value}`, 'invalid');
  }
  const groups: Record<string, string> = matchGroups(match);
  const year: number = resolveYear(groups);
  const month: number = Number(groups.month) - ONE;
  const day: number = Number(groups.day);
  const hour: number = Number(groups.hour);
  const minute: number = Number(groups.minute);
  const second: number = Number(groups.second ?? '0');
  const date: Date = new Date(
    year,
    month,
    day,
    hour,
    minute,
    second,
  );
  return date;
};
const resolveTimes = async function resolveTimes(ctx: Ctx, input: Ro<Input>): Promise<Times> {
  if (typeof input.reference !== 'undefined') {
    const stats: Stats | BigIntStats = await referenceStats(ctx, input.reference);
    return { atime: stats.atime, mtime: stats.mtime };
  }
  if (typeof input.date !== 'undefined') {
    return { atime: parseDate(input.date), mtime: parseDate(input.date) };
  }
  if (typeof input.timestamp !== 'undefined') {
    const date: Date = parseGnuTimestamp(input.timestamp);
    return { atime: date, mtime: date };
  }
  const now: Date = new Date();
  return { atime: now, mtime: now };
};
const TOUCH_META: string = `
  eyJkZXNjcmlwdGlvbiI6IkNyZWF0ZSBlbXB0eSBmaWxlcyBvciB1cGRhdGUgYWNjZXNzL21vZGlmaWNhdGlvbiB0aW1lcyB3aXRo
  IExpbnV4IGB0b3VjaGAgc2VtYW50aWNzIChgLWFgLCBgLW1gLCBgLWNgLCBgLWRgLCBgLXRgLCBgLXJgLCBgLWhgKS4iLCJtdXRh
  dGVzIjp0cnVlLCJuYW1lIjoidG91Y2giLCJwaXBlYWJsZSI6ZmFsc2V9
`;
export const touchTool: ToolSpec<Input> = toolSpec<Input>(TOUCH_META, [
  mk(inputSchema, /mov/u),
  async (ctx: Ctx, input: Ro<Input>): ToolPromise => {
    const base: Times = await resolveTimes(ctx, input);
    return await runPreparedChanges(
      ctx,
      input,
      async (target: Ro<ResolvedTarget>, stats: Ro<Stats | BigIntStats>): Promise<void> => {
        const atime: Date = input.modifyOnly ?? false ? stats.atime : base.atime;
        const mtime: Date = input.accessOnly ?? false ? stats.mtime : base.mtime;
        await setTimes(
          target.full,
          atime,
          mtime,
          input.noDereference ?? false,
        );
      },
    );
  },
]);
