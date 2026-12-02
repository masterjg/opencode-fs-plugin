import { Type, type Static } from "@sinclair/typebox";
import type { TLiteral, TObject, TOptional, TUnion } from "@sinclair/typebox";
import * as fs from "node:fs/promises";
import * as os from "node:os";
import { lookupGroup, lookupUser } from "../core/fsutil.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";

const Schema: TObject<{ only: TOptional<TUnion<[
  TLiteral<"user">,
  TLiteral<"group">,
  TLiteral<"groups">,
]>>; }> = Type.Object(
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
  async run(ctx: RunContext, input: { only?: "user" | "group" | "groups"; }): Promise<ToolResult> {
    await ctx.permission.assertTrusted(["*"]);
    const uid: number = process.getuid?.() ?? os.userInfo().uid;
    const gid: number = process.getgid?.() ?? os.userInfo().gid;
    const user: string = await lookupUser(uid);
    const groups: { gid: number; name: string; }[] = await groupsFor(user, gid);

    if (input.only !== undefined) {
      return onlyResult(
        input.only,
        uid,
        gid,
        groups,
      );
    }
    return await fullResult({
      uid,
      gid,
      user,
      groups,
    });
  },
};

interface IdState {
  uid: number;
  gid: number;
  user: string;
  groups: { gid: number; name: string }[];
}

/**
 * Print only the requested id class.
 *
 * @param {"user" | "group" | "groups"} only - Requested class.
 * @param {number} uid - User id.
 * @param {number} gid - Group id.
 * @param {Array<{ gid: number; name: string }>} groups - Group memberships.
 * @returns {ToolResult} Command result.
 */
function onlyResult(
  only: "user" | "group" | "groups",
  uid: number,
  gid: number,
  groups: { gid: number; name: string }[],
): ToolResult {
  if (only === "user") return textResult(`${String(uid)}\n`, { uid });
  if (only === "group") return textResult(`${String(gid)}\n`, { gid });
  return textResult(`${groups.map((entry: { gid: number; name: string; }): number => entry.gid).join(" ")}\n`, { groups });
}

/**
 * Print the full uid, gid and group line.
 *
 * @param {IdState} state - Resolved identity.
 * @returns {Promise<ToolResult>} Command result.
 */
async function fullResult(state: IdState): Promise<ToolResult> {
  const group: string = await lookupGroup(state.gid);
  const members: string = state.groups.map((entry: { gid: number; name: string; }): string => `${String(entry.gid)}(${entry.name})`).join(",");
  return textResult(
    `uid=${String(state.uid)}(${state.user}) gid=${String(state.gid)}(${group}) groups=${members}\n`,
    {
      uid: state.uid,
      gid: state.gid,
      groups: state.groups,
    },
  );
}

/**
 * @param {string} user
 * @param {number} primary
 * @returns {Promise<{ gid: number; name: string }[]>}
 */
async function groupsFor(
  user: string,
  primary: number,
): Promise<{ gid: number; name: string }[]> {
  const entries: Map<number, string> = new Map<number, string>();
  const text: string = await fs.readFile("/etc/group", "utf8").catch(() : string => "");
  const lines: string[] = text.split("\n");
  for (const line of lines) {
    const fields: string[] = line.split(":");
    if (fields.length < 4) continue;
    const gid: number = Number(fields[2]);
    if (gid === primary || String(fields[3]).split(",").includes(user)) {
      entries.set(gid, String(fields[0]));
    }
  }
  if (!entries.has(primary)) entries.set(primary, await lookupGroup(primary));
  return [...entries.entries()]
    .sort((a: [number, string], b: [number, string]) : number => a[0] - b[0])
    .map(([gid, name]: [number, string]) : { gid: number; name: string; } => ({ gid, name }));
}
