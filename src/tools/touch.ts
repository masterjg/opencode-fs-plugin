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
import {
  schemaArray,
  schemaBoolean,
  schemaObject,
  schemaOptional,
  schemaString,
} from '../core/schema-builder.js';
import { fs } from '../core/runtime.js';
import { matchGroups } from '../core/regex-groups.js';
import { mutatingTool } from '../core/tool-spec.js';
import { referenceStats } from '../core/fsutil.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import { runPreparedChanges } from './cp.js';
import type { Static } from '@sinclair/typebox';

type Input = Static<typeof inputSchema>;
const inputSchema = schemaObject(
  {
    accessOnly: schemaOptional(schemaBoolean({ description: 'Change only access time (`-a`).' })),
    date: schemaOptional(
      schemaString({ description: 'Date string accepted by Date.parse, or @epoch (`-d`).' }),
    ),
    modifyOnly: schemaOptional(schemaBoolean({ description: 'Change only modification time (`-m`).' })),
    noCreate: schemaOptional(schemaBoolean({ description: 'Do not create missing files (`-c`).' })),
    noDereference: schemaOptional(schemaBoolean({ description: 'Affect a symlink itself (`-h`).' })),
    paths: schemaArray(schemaString({ minLength: ONE }), { minItems: ONE }),
    reference: schemaOptional(schemaString({ description: 'Use another file\'s times (`-r`).' })),
    timestamp: schemaOptional(schemaString({ description: 'GNU -t timestamp [[CC]YY]MMDDhhmm[.ss].' })),
  },
  { additionalProperties: false },
);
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
  } catch (error: unknown) {
    throw fromErrno(error);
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
      '(?:\\.(?<second>\\d{2}))?$',
    ].join(''),
    'u',
  );
  const match: RegExpExecArray | null = timestampPattern.exec(value);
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
export const touchTool: ToolSpec<Input> = mutatingTool<Input>(
  'touch',
  'Create empty files or update access/modification times with Linux `touch` semantics (`-a`, `-m`, '
  + '`-c`, `-d`, `-t`, `-r`, `-h`).',
  [
    inputSchema,
    async (ctx: Ctx, input: Ro<Input>): ToolPromise => {
      const base: Times = await resolveTimes(ctx, input);
      const apply = async (target: Ro<ResolvedTarget>, stats: Ro<Stats | BigIntStats>): Promise<void> => {
        const atime: Date = input.modifyOnly ?? false ? stats.atime : base.atime;
        const mtime: Date = input.accessOnly ?? false ? stats.mtime : base.mtime;
        await setTimes(
          target.full,
          atime,
          mtime,
          input.noDereference ?? false,
        );
      };
      return await runPreparedChanges(
        ctx,
        input,
        apply,
      );
    },
  ],
);
