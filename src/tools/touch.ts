import type { BigIntStats, Stats } from 'node:fs';
import {
  changedPaths,
  closedObject,
  flagField,
  mutationTool,
  stringField,
  withPreparedTarget,
} from './cp.js';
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
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import type {
  Static,
  TArray,
  TBoolean,
  TObject,
  TOptional,
  TString,
} from '@sinclair/typebox';
import type { DeepReadonly } from '../core/readonly.js';
import { fs } from '../core/runtime.js';
import { matchGroups } from '../core/regex-groups.js';
import { referenceStats } from '../core/fsutil.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import { typebox } from '../core/typebox.js';
type Input = Static<typeof inputSchema>;
const inputSchema: TObject<{
  accessOnly: TOptional<TBoolean>;
  date: TOptional<TString>;
  modifyOnly: TOptional<TBoolean>;
  noCreate: TOptional<TBoolean>;
  noDereference: TOptional<TBoolean>;
  paths: TArray<TString>;
  reference: TOptional<TString>;
  timestamp: TOptional<TString>;
}> = closedObject({
  accessOnly: flagField('Change only access time (`-a`).'),
  date: stringField('Date string accepted by Date.parse, or @epoch (`-d`).'),
  modifyOnly: flagField('Change only modification time (`-m`).'),
  noCreate: flagField('Do not create missing files (`-c`).'),
  noDereference: flagField('Affect a symlink itself (`-h`).'),
  paths: typebox.array(typebox.string({ minLength: ONE }), { minItems: ONE }),
  reference: stringField("Use another file's times (`-r`)."),
  timestamp: stringField('GNU -t timestamp [[CC]YY]MMDDhhmm[.ss].'),
});
interface Times {
  atime: Date;
  mtime: Date;
}

/** @param full - @param atime - @param mtime - @param noDereference - @returns */
const setTimes = async function setTimes(
  full: string,
  atime: DeepReadonly<Date>,
  mtime: DeepReadonly<Date>,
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

/**
 * Parses a date expression for touch.
 *
 * @param value -
 * @returns
 */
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

/** @param groups - Named timestamp groups. @returns */
const resolveYear = function resolveYear(groups: DeepReadonly<Record<string, string>>): number {
  const century: string | undefined = groups.century;
  const twoDigitYear: string | undefined = groups.year ?? groups.shortYear;
  if (typeof century !== 'undefined' && typeof twoDigitYear !== 'undefined') {
    return (Number(century) * HUNDRED) + Number(twoDigitYear);
  }
  if (typeof twoDigitYear === 'undefined') {
    return new Date().getFullYear();
  }
  return Number(twoDigitYear) >= NUMBER_69 ? NUMBER_1900 + Number(twoDigitYear) : NUMBER_2000 + Number(twoDigitYear);
};

/**
 * Parses a GNU touch timestamp expression.
 *
 * @param value -
 * @returns
 */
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

/** @param ctx - @param input - @returns */
const resolveTimes = async function resolveTimes(
  ctx: DeepReadonly<RunContext>,
  input: DeepReadonly<Input>,
): Promise<Times> {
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
export const touchTool: ToolSpec<Input> = mutationTool(
  'touch',
  'Create empty files or update access/modification times with Linux `touch` semantics (`-a`, `-m`, `-c`, `-d`, `-t`, `-r`, `-h`).',
  inputSchema,
  async (ctx: DeepReadonly<RunContext>, input: DeepReadonly<Input>): Promise<ToolResult> => {
    const base: Times = await resolveTimes(ctx, input);
    const changed: string[] = await changedPaths(
      input.paths,
      async (requested: string): Promise<boolean> =>
        await withPreparedTarget(
          ctx,
          requested,
          input,
          async (target: DeepReadonly<ResolvedTarget>, stats: DeepReadonly<Stats | BigIntStats>): Promise<void> => {
            const atime: Date = input.modifyOnly ?? false ? stats.atime : base.atime;
            const mtime: Date = input.accessOnly ?? false ? stats.mtime : base.mtime;
            await setTimes(
              target.full,
              atime,
              mtime,
              input.noDereference ?? false,
            );
          },
        ),
    );
    return textResult('', { changed });
  },
);
