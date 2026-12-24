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
{"additionalProperties":false,"type":"object","required":["paths"],\
"properties":{"accessOnly":{"description":"Change only access time (\`-a\`).","type":"boolean"},\
"date":{"description":"Date string accepted by Date.parse, or @epoch (\`-d\`).","type":"string"},\
"modifyOnly":{"description":"Change only modification time (\`-m\`).","type":"boolean"},\
"noCreate":{"description":"Do not create missing files (\`-c\`).","type":"boolean"},\
"noDereference":{"description":"Affect a symlink itself (\`-h\`).","type":"boolean"},\
"paths":{"minItems":1,"type":"array","items":{"minLength":1,"type":"string"}},\
"reference":{"description":"Use another file's times (\`-r\`).","type":"string"},\
"timestamp":{"description":"GNU -t timestamp [[CC]YY]MMDDhhmm[.ss].","type":"string"}}}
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
{"description":"Create empty files or update access/modification times with Linux \`touch\` semantics \
(\`-a\`, \`-m\`, \`-c\`, \`-d\`, \`-t\`, \`-r\`, \`-h\`).","mutates":true,"name":"touch","pipeable":false}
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
