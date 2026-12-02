import { Type } from "@sinclair/typebox";
import type { Static, TBoolean, TLiteral, TObject, TOptional, TString, TUnion } from "@sinclair/typebox";
import { FsError } from "../core/errors.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import { closedObject, flagField, readTool, stringField } from "./cp.js";
import { literalOf } from "./df.js";

type Input = Static<typeof Schema>;

const Schema: TObject<{ value: TOptional<TString>; utc: TOptional<TBoolean>; format: TOptional<TUnion<[TLiteral<"iso">, TLiteral<"unix">, TLiteral<"rfc">, TLiteral<"date">]>> }> = closedObject({ value: stringField("Date string parsed by Date.parse, or @epoch seconds (`-d`)."), utc: flagField("Use UTC (`-u`)."), format: Type.Optional(Type.Union([literalOf("iso"), literalOf("unix"), literalOf("rfc"), literalOf("date")], { description: "Output style. Default: iso." })) });
export const dateTool: ToolSpec<Input> = readTool<Input>("date", "Print the current date or a parsed date as ISO, Unix seconds, RFC 2822, or JS date text (`-u`, `-d`, `-I`).", Schema, async (ctx: RunContext, input: Input): Promise<ToolResult> => {
  await ctx.permission.assertTrusted(["*"]);
  const date: Date = parseDate(input.value);
  const epoch: number = date.getTime();
  const format: DateFormat = input.format ?? "iso";
  if (format === "unix") return textResult(`${String(Math.floor(epoch / 1000))}\n`, { epoch });
  if (format === "rfc") return textResult(`${date.toUTCString()}\n`, { epoch });
  if (format === "date") return textResult(`${input.utc === true ? date.toUTCString() : date.toString()}\n`, { epoch });
  return textResult(`${input.utc === true ? date.toISOString() : localIso(date)}\n`, { epoch });
});

/** Output style selected by the `format` switch. */
type DateFormat = "date" | "iso" | "unix" | "rfc";

/**
 * Parses an option value, an `@epoch` number, or the current time.
 *
 * @param value - Raw date value.
 * @returns The parsed date.
 */
const parseDate = (value: string | undefined): Date => {
  if (value === undefined) return new Date();
  const date: Date = value.startsWith("@")
    ? new Date(Number(value.slice(1)) * 1000)
    : new Date(value);
  if (Number.isNaN(date.getTime())) throw new FsError(`Invalid date: "${value}".`, "invalid");
  return date;
};

/**
 * Formats a date as a local ISO string.
 *
 * @param date - Date to format.
 * @returns The local ISO 8601 text.
 */
export const localIso = (date: Date): string => {
  const offset: number = -date.getTimezoneOffset();
  const sign: "-" | "+" = offset >= 0 ? "+" : "-";
  const hours: string = String(Math.floor(Math.abs(offset) / 60)).padStart(2, "0");
  const minutes: string = String(Math.abs(offset) % 60).padStart(2, "0");
  return `${String(date.getFullYear())}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}T${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}:${String(date.getSeconds()).padStart(2, "0")}${sign}${hours}:${minutes}`;
};
