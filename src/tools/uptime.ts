/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { Type, type Static } from "@sinclair/typebox";
import type { TBoolean, TObject, TOptional } from "@sinclair/typebox";
import * as os from "node:os";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";

const Schema: TObject<{ pretty: TOptional<TBoolean>; loadAverage: TOptional<TBoolean>; }> = Type.Object(
  {
    pretty: Type.Optional(Type.Boolean({ description: "Human-readable duration instead of seconds (`-p`)." })),
    loadAverage: Type.Optional(Type.Boolean({ description: "Append the 1/5/15-minute load averages." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

export const uptimeTool: ToolSpec<Input> = {
  name: "uptime",
  description: "Print system uptime in seconds or human-readable form, optionally with load averages.",
  schema: Schema,
  pipeable: false,
  mutates: false,
  async run(ctx: RunContext, input: { pretty?: boolean; loadAverage?: boolean; }) : Promise<ToolResult> {
    await ctx.permission.assertTrusted(["*"]);
    const seconds: number = os.uptime();
    const base: string = input.pretty === true ? pretty(seconds) : `${seconds.toFixed(2)} seconds`;
    const load: string = input.loadAverage === true
      ? ` load average: ${os.loadavg().map((value: number) : string => value.toFixed(2)).join(", ")}`
      : "";
    return textResult(`${base}${load}\n`, { seconds, load: os.loadavg() });
  },
};

/**
 * Formats an uptime duration in human units.
 *
 * @param {number} seconds
 * @returns {string}
 */
export function pretty(seconds: number): string {
  const days: number = Math.floor(seconds / 86_400);
  const hours: number = Math.floor((seconds % 86_400) / 3_600);
  const minutes: number = Math.floor((seconds % 3_600) / 60);
  const parts: string[] = [];
  if (days > 0) parts.push(`${days} day${days === 1 ? "" : "s"}`);
  if (hours > 0) parts.push(`${hours} hour${hours === 1 ? "" : "s"}`);
  parts.push(`${minutes} minute${minutes === 1 ? "" : "s"}`);
  return `up ${parts.join(", ")}`;
}
