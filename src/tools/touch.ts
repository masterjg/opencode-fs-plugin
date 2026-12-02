import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TObject, TOptional, TString } from "@sinclair/typebox";
import * as fs from "node:fs/promises";
import type { BigIntStats, Stats } from "node:fs";
import { FsError, fromErrno } from "../core/errors.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const Schema: TObject<{ paths: TArray<TString>; accessOnly: TOptional<TBoolean>; modifyOnly: TOptional<TBoolean>; noCreate: TOptional<TBoolean>; date: TOptional<TString>; timestamp: TOptional<TString>; reference: TOptional<TString>; noDereference: TOptional<TBoolean>; }> = Type.Object(
  {
    paths: Type.Array(Type.String({ minLength: 1 }), { minItems: 1 }),
    accessOnly: Type.Optional(Type.Boolean({ description: "Change only access time (`-a`)." })),
    modifyOnly: Type.Optional(Type.Boolean({ description: "Change only modification time (`-m`)." })),
    noCreate: Type.Optional(Type.Boolean({ description: "Do not create missing files (`-c`)." })),
    date: Type.Optional(Type.String({ description: "Date string accepted by Date.parse, or @epoch (`-d`)." })),
    timestamp: Type.Optional(Type.String({ description: "GNU -t timestamp [[CC]YY]MMDDhhmm[.ss]." })),
    reference: Type.Optional(Type.String({ description: "Use another file's times (`-r`)." })),
    noDereference: Type.Optional(Type.Boolean({ description: "Affect a symlink itself (`-h`)." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

type FileStats = Awaited<ReturnType<typeof fs.lstat>>;

interface Times {
  atime: Date;
  mtime: Date;
}

export const touchTool: ToolSpec<Input> = {
  name: "touch",
  description:
    "Create empty files or update access/modification times with Linux `touch` semantics " +
    "(`-a`, `-m`, `-c`, `-d`, `-t`, `-r`, `-h`).",
  schema: Schema,
  pipeable: false,
  mutates: true,
  async run(ctx: RunContext, input: { reference?: string; noDereference?: boolean; date?: string; accessOnly?: boolean; modifyOnly?: boolean; noCreate?: boolean; timestamp?: string; paths: string[]; }) : Promise<ToolResult> {
    const base: Times = await resolveTimes(ctx, input);
    const changed: string[] = [];
    for (const requested of input.paths) {
      if (await touchOne(
        ctx,
        requested,
        input,
        base,
      )) changed.push(requested);
    }
    return textResult("", { changed });
  },
};

/**
 * @param {RunContext} ctx
 * @param {string} requested
 * @param {Input} input
 * @param {Times} base
 * @returns {Promise<boolean>}
 */
async function touchOne(ctx: RunContext, requested: string, input: Input, base: Times): Promise<boolean> {
  const target: ResolvedTarget = await resolveTouchTarget(
    ctx,
    requested,
    input.noDereference === true,
  );
  let stats: FileStats | undefined = await lstatOptional(
    ctx,
    target.full,
    requested,
  );
  await ctx.permission.assert([{
    target,
    boundary: boundaryFor(
      ctx,
      target.full,
      stats,
    ),
  }]);
  if (stats === undefined) {
    if (input.noCreate === true) return false;
    stats = await createTarget(
      ctx,
      target.full,
      requested,
    );
  }

  const atime: Date = input.modifyOnly === true ? stats.atime : base.atime;
  const mtime: Date = input.accessOnly === true ? stats.mtime : base.mtime;
  await setTimes(
    target.full,
    atime,
    mtime,
    input.noDereference === true,
  );
  return true;
}

/**
 * @param {RunContext} ctx
 * @param {string} requested
 * @param {boolean} noDereference
 * @returns {Promise<ResolvedTarget>}
 */
function resolveTouchTarget(ctx: RunContext, requested: string, noDereference: boolean): Promise<ResolvedTarget> {
  return noDereference
    ? ctx.sandbox.resolveForCreate(requested)
    : ctx.sandbox.resolveForWrite(requested);
}

/**
 * @param {RunContext} ctx
 * @param {string} full
 * @param {FileStats | undefined} stats
 * @returns {string}
 */
function boundaryFor(ctx: RunContext, full: string, stats: FileStats | undefined): string {
  return ctx.sandbox.boundaryFor(full, stats?.isDirectory() === true ? "directory" : "file");
}

/**
 * @param {RunContext} ctx
 * @param {string} full
 * @param {string} requested
 * @returns {Promise<FileStats | undefined>}
 */
async function lstatOptional(ctx: RunContext, full: string, requested: string): Promise<FileStats | undefined> {
  try {
    return await ctx.sandbox.lstat(full, requested);
  } catch (error: unknown) {
    if (!(error instanceof FsError) || error.code !== "not-found") throw error;
    return undefined;
  }
}

/**
 * @param {RunContext} ctx
 * @param {string} full
 * @param {string} requested
 * @returns {Promise<FileStats>}
 */
async function createTarget(ctx: RunContext, full: string, requested: string): Promise<FileStats> {
  try {
    const handle: fs.FileHandle = await fs.open(full, "a");
    await handle.close();
    return await ctx.sandbox.lstat(full, requested);
  } catch (openError: unknown) {
    throw fromErrno(openError);
  }
}

/**
 * @param {string} full
 * @param {Date} atime
 * @param {Date} mtime
 * @param {boolean} noDereference
 * @returns {Promise<void>}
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
 * @param {Parameters<ToolSpec<Input>["run"]>[0]} ctx
 * @param {Input} input
 * @returns {Promise<Times>}
 */
async function resolveTimes(
  ctx: Parameters<ToolSpec<Input>["run"]>[0],
  input: Input,
): Promise<Times> {
  if (input.reference !== undefined) {
    const target: ResolvedTarget = await ctx.sandbox.resolveFollow(input.reference);
    await ctx.permission.assert([{ target, boundary: ctx.sandbox.boundaryFor(target.full, "file") }]);
    const stats: Stats | BigIntStats = await ctx.sandbox.lstat(target.full, input.reference);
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
 * @param {string} value
 * @returns {Date}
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
 * @param {string} value
 * @returns {Date}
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
 * @param {RegExpExecArray} match
 * @returns {number}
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
