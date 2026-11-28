/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { Type, type Static } from "@sinclair/typebox";
import type { TLiteral, TObject, TOptional, TUnion } from "@sinclair/typebox";
import * as fs from "node:fs/promises";
import * as os from "node:os";
import { lookupGroup, lookupUser } from "../core/fsutil.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";

const Schema: TObject<{ only: TOptional<TUnion<[TLiteral<"user">, TLiteral<"group">, TLiteral<"groups">]>>; }> = Type.Object(
  {
    only: Type.Optional(
      Type.Union([
                   Type.Literal("user"),
                   Type.Literal("group"),
                   Type.Literal("groups"),
                 ], {
        description: "Print only uid, gid, or group list (`-u`, `-g`, `-G`).",
      }),
    ),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

export const idTool: ToolSpec<Input> = {
  name: "id",
  description: "Print the current uid, gid, and group memberships with names (`-u`, `-g`, `-G`).",
  schema: Schema,
  pipeable: false,
  mutates: false,
  async run(ctx: RunContext, input: { only?: "user" | "group" | "groups"; }) : Promise<ToolResult> {
    await ctx.permission.assertTrusted(["*"]);
    /* v8 ignore next -- process.getuid exists on supported platforms */
    const uid: number = process.getuid?.() ?? os.userInfo().uid;
    /* v8 ignore next -- process.getgid exists on supported platforms */
    const gid: number = process.getgid?.() ?? os.userInfo().gid;
    const user: string = await lookupUser(uid);
    const groups: { gid: number; name: string; }[] = await groupsFor(user, gid);

    if (input.only === "user") return textResult(`${uid}\n`, { uid });
    if (input.only === "group") return textResult(`${gid}\n`, { gid });
    if (input.only === "groups") return textResult(`${groups.map((entry: { gid: number; name: string; }) : number => entry.gid).join(" ")}\n`, { groups });
    return textResult(
      `uid=${uid}(${user}) gid=${gid}(${await lookupGroup(gid)}) groups=${groups.map((entry: { gid: number; name: string; }) : string => `${entry.gid}(${entry.name})`).join(",")}\n`,
      { uid, gid, groups },
    );
  },
};

async function groupsFor(
  user: string,
  primary: number,
): Promise<Array<{ gid: number; name: string }>> {
  const entries: Map<number, string> = new Map<number, string>();
  /* v8 ignore next -- /etc/group exists on supported Linux systems */
  const text: string = await fs.readFile("/etc/group", "utf8").catch(() : string => "");
  for (const line of (((text.split("\n") as unknown as Iterable<string>) as unknown as Iterable<string>) as unknown as Iterable<string>)) {
    const fields: string[] = line.split(":");
    if (fields.length < 4) continue;
    const gid: number = Number(fields[2]);
    if (gid === primary || (fields[3] as string).split(",").includes(user)) {
      entries.set(gid, fields[0] as string);
    }
  }
  /* v8 ignore next -- the primary group is normally present in /etc/group */
  if (!entries.has(primary)) entries.set(primary, await lookupGroup(primary));
  return [...entries.entries()]
    .sort((a: [number, string], b: [number, string]) : number => a[0] - b[0])
    .map(([gid, name]: [number, string]) : { gid: number; name: string; } => ({ gid, name }));
}
