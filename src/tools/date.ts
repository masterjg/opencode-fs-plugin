/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { Type, type Static } from "@sinclair/typebox";
import type { TBoolean, TLiteral, TObject, TOptional, TString, TUnion } from "@sinclair/typebox";
import { FsError } from "../core/errors.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";

const Schema: TObject<{ value: TOptional<TString>; utc: TOptional<TBoolean>; format: TOptional<TUnion<[
  TLiteral<"iso">,
  TLiteral<"unix">,
  TLiteral<"rfc">,
  TLiteral<"date">,
]>>; }> = Type.Object(
  {
    value: Type.Optional(Type.String({ description: "Date string parsed by Date.parse, or @epoch seconds (`-d`)." })),
    utc: Type.Optional(Type.Boolean({ description: "Use UTC (`-u`)." })),
    format: Type.Optional(
      Type.Union(
        [
          Type.Literal("iso"),
          Type.Literal("unix"),
          Type.Literal("rfc"),
          Type.Literal("date"),
        ],
        { description: "Output style. Default: iso." },
      ),
    ),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

export const dateTool: ToolSpec<Input> = {
  name: "date",
  description: "Print the current date or a parsed date as ISO, Unix seconds, RFC 2822, or JS date text (`-u`, `-d`, `-I`).",
  schema: Schema,
  pipeable: false,
  mutates: false,
  async run(ctx: RunContext, input: { value?: string; utc?: boolean; format?: "date" | "iso" | "unix" | "rfc"; }) : Promise<ToolResult> {
    await ctx.permission.assertTrusted(["*"]);
    const date: Date = parseDate(input.value);
    const utc: boolean = input.utc === true;
    const format: "date" | "iso" | "unix" | "rfc" = input.format ?? "iso";
    if (format === "unix") return textResult(`${Math.floor(date.getTime() / 1000)}\n`, { epoch: date.getTime() });
    if (format === "rfc") return textResult(`${date.toUTCString()}\n`, { epoch: date.getTime() });
    if (format === "date") {
      return textResult(`${utc ? date.toUTCString() : date.toString()}\n`, { epoch: date.getTime() });
    }
    return textResult(`${utc ? date.toISOString() : localIso(date)}\n`, { epoch: date.getTime() });
  },
};

function parseDate(value: string | undefined): Date {
  if (value === undefined) return new Date();
  const date: Date = value.startsWith("@")
    ? new Date(Number(value.slice(1)) * 1000)
    : new Date(value);
  if (Number.isNaN(date.getTime())) throw new FsError(`Invalid date: "${value}".`, "invalid");
  return date;
}

/**
 * Formats a date as a local ISO string.
 *
 * @param {Date} date
 * @returns {string}
 */
export function localIso(date: Date): string {
  const offset: number = -date.getTimezoneOffset();
  const sign: "-" | "+" = offset >= 0 ? "+" : "-";
  const hours: string = String(Math.floor(Math.abs(offset) / 60)).padStart(2, "0");
  const minutes: string = String(Math.abs(offset) % 60).padStart(2, "0");
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}T${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}:${String(date.getSeconds()).padStart(2, "0")}${sign}${hours}:${minutes}`;
}
