import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TObject, TOptional, TString } from "@sinclair/typebox";
import { referenceStats } from "../core/fsutil.js";
import { fs } from "../core/runtime.js";
import type { BigIntStats, Stats } from "node:fs";
import { FsError, fromErrno } from "../core/errors.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import {
  changedPaths,
  closedObject,
  flagField,
  mutationTool,
  stringField,
  withPreparedTarget,
} from "./cp.js";

type Input = Static<typeof Schema>;

const Schema: TObject<{ paths: TArray<TString>; accessOnly: TOptional<TBoolean>; modifyOnly: TOptional<TBoolean>; noCreate: TOptional<TBoolean>; date: TOptional<TString>; timestamp: TOptional<TString>; reference: TOptional<TString>; noDereference: TOptional<TBoolean>; }> = closedObject({
  paths: Type.Array(Type.String({ minLength: 1 }), { minItems: 1 }),
  accessOnly: flagField("Change only access time (`-a`)."),
  modifyOnly: flagField("Change only modification time (`-m`)."),
  noCreate: flagField("Do not create missing files (`-c`)."),
  date: stringField("Date string accepted by Date.parse, or @epoch (`-d`)."),
  timestamp: stringField("GNU -t timestamp [[CC]YY]MMDDhhmm[.ss]."),
  reference: stringField("Use another file's times (`-r`)."),
  noDereference: flagField("Affect a symlink itself (`-h`)."),
});

interface Times {
  atime: Date;
  mtime: Date;
}

export const touchTool: ToolSpec<Input> = mutationTool("touch", "Create empty files or update access/modification times with Linux `touch` semantics " + "(`-a`, `-m`, `-c`, `-d`, `-t`, `-r`, `-h`).", Schema, async (ctx: RunContext, input: Input) : Promise<ToolResult> => {
  const base: Times = await resolveTimes(ctx, input);
  const changed: string[] = await changedPaths(input.paths, (requested: string) : Promise<boolean> => withPreparedTarget(ctx, requested, input, async (target: ResolvedTarget, stats: Stats | BigIntStats) : Promise<void> => {
    const atime: Date = input.modifyOnly === true ? stats.atime : base.atime;
    const mtime: Date = input.accessOnly === true ? stats.mtime : base.mtime;
    await setTimes(target.full, atime, mtime, input.noDereference === true);
  }));
  return textResult("", { changed });
});

/**
 * @param full -
 * @param atime -
 * @param mtime -
 * @param noDereference -
 * @returns
 */
async function setTimes(full: string, atime: Date, mtime: Date, noDereference: boolean): Promise<void> {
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
}

/**
 * @param ctx -
 * @param input -
 * @returns
 */
async function resolveTimes(ctx: RunContext, input: Input): Promise<Times> {
  if (input.reference !== undefined) {
    const stats: Stats | BigIntStats = await referenceStats(ctx, input.reference);
    return { atime: stats.atime, mtime: stats.mtime };
  }
  if (input.date !== undefined) {
    return { atime: parseDate(input.date), mtime: parseDate(input.date) };
  }
  if (input.timestamp !== undefined) {
    const date: Date = parseGnuTimestamp(input.timestamp);
    return { atime: date, mtime: date };
  }
  const now: Date = new Date();
  return { atime: now, mtime: now };
}

/**
 * Parses a date expression for touch.
 *
 * @param value -
 * @returns
 */
function parseDate(value: string): Date {
  if (value.startsWith("@")) {
    const seconds: number = Number(value.slice(1));
    if (!Number.isFinite(seconds)) throw new FsError(`Invalid date: ${value}`, "invalid");
    return new Date(seconds * 1000);
  }
  const parsed: number = Date.parse(value);
  if (Number.isNaN(parsed)) throw new FsError(`Invalid date: ${value}`, "invalid");
  return new Date(parsed);
}

/**
 * Parses a GNU touch timestamp expression.
 *
 * @param value -
 * @returns
 */
function parseGnuTimestamp(value: string): Date {
  const match: RegExpExecArray | null = /^(?:(\d{2})(\d{2})|(\d{2}))?(\d{2})(\d{2})(\d{2})(\d{2})(?:\.(\d{2}))?$/.exec(value);
  if (!match) throw new FsError(`Invalid timestamp: ${value}`, "invalid");
  const year: number = resolveYear(match);
  const month: number = Number(match[4]) - 1;
  const day: number = Number(match[5]);
  const hour: number = Number(match[6]);
  const minute: number = Number(match[7]);
  const second: number = Number(match[8] ?? "0");
  const date: Date = new Date(
    year,
    month,
    day,
    hour,
    minute,
    second,
  );
  return date;
}

/**
 * @param match -
 * @returns
 */
function resolveYear(match: RegExpExecArray): number {
  const century: string | undefined = match[1];
  const twoDigitYear: string | undefined = match[2] ?? match[3];
  if (century !== undefined && twoDigitYear !== undefined) {
    return Number(century) * 100 + Number(twoDigitYear);
  }
  if (twoDigitYear === undefined) return new Date().getFullYear();
  return Number(twoDigitYear) >= 69
    ? 1900 + Number(twoDigitYear)
    : 2000 + Number(twoDigitYear);
}
