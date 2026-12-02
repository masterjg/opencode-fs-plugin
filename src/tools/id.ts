import { Type } from "@sinclair/typebox";
import type { Static, TLiteral, TObject, TOptional, TUnion } from "@sinclair/typebox";
import * as os from "node:os";
import { lookupGroup, lookupUser } from "../core/fsutil.js";
import { fs } from "../core/runtime.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import { closedObject, readTool } from "./cp.js";
import { literalOf } from "./df.js";

type Input = Static<typeof Schema>;

const Schema: TObject<{ only: TOptional<TUnion<[TLiteral<"user">, TLiteral<"group">, TLiteral<"groups">]>> }> = closedObject({ only: Type.Optional(Type.Union([literalOf("user"), literalOf("group"), literalOf("groups")], { description: "Print only uid, gid, or group list (`-u`, `-g`, `-G`)." })) });
export const idTool: ToolSpec<Input> = readTool<Input>("id", "Print the current uid, gid, and group memberships with names (`-u`, `-g`, `-G`).", Schema, async (ctx: RunContext, input: Input): Promise<ToolResult> => {
  await ctx.permission.assertTrusted(["*"]);
  const uid: number = process.getuid?.() ?? os.userInfo().uid;
  const gid: number = process.getgid?.() ?? os.userInfo().gid;
  const user: string = await lookupUser(uid);
  const groups: { gid: number; name: string; }[] = await groupsFor(user, gid);
  if (input.only !== undefined) return onlyResult(input.only, uid, gid, groups);
  return await fullResult({
    uid,
    gid,
    user,
    groups,
  });
});

/** Identity class selected by the `only` switch. */
type IdClass = "user" | "group" | "groups";

interface IdState { uid: number; gid: number; user: string; groups: { gid: number; name: string }[]; }

/**
 * Prints only the requested id class.
 *
 * @param only - Requested class.
 * @param uid - User id.
 * @param gid - Group id.
 * @param groups - Group memberships.
 * @returns Command result.
 */
const onlyResult = (only: IdClass, uid: number, gid: number, groups: { gid: number; name: string; }[]): ToolResult => {
  if (only === "user") return textResult(`${String(uid)}\n`, { uid });
  if (only === "group") return textResult(`${String(gid)}\n`, { gid });
  return textResult(`${groups.map((entry: { gid: number; name: string; }): number => entry.gid).join(" ")}\n`, { groups });
};

/**
 * Prints the full uid, gid and group line.
 *
 * @param state - Resolved identity.
 * @returns Command result.
 */
const fullResult = async (state: IdState): Promise<ToolResult> => {
  const group: string = await lookupGroup(state.gid);
  const members: string = state.groups.map((entry: { gid: number; name: string; }): string => `${String(entry.gid)}(${entry.name})`).join(",");
  return textResult(
    `uid=${String(state.uid)}(${state.user}) gid=${String(state.gid)}(${group}) groups=${members}\n`,
    { uid: state.uid, gid: state.gid, groups: state.groups },
  );
};

/**
 * Collects the group memberships of one user.
 *
 * @param user - User name.
 * @param primary - Primary group id.
 * @returns Group ids and names sorted by id.
 */
const groupsFor = async (user: string, primary: number): Promise<{ gid: number; name: string }[]> => {
  const entries: Map<number, string> = new Map<number, string>();
  const text: string = await fs.readFile("/etc/group", "utf8").catch((): string => "");
  const rows: string[][] = text.split("\n").map((line: string): string[] => line.split(":"));
  for (const fields of rows) {
    if (fields.length < 4) continue;
    const gid: number = Number(fields[2]);
    if (gid === primary || String(fields[3]).split(",").includes(user)) entries.set(gid, String(fields[0]));
  }
  if (!entries.has(primary)) entries.set(primary, await lookupGroup(primary));
  return [...entries.entries()]
    .sort((a: [number, string], b: [number, string]): number => a[0] - b[0])
    .map(([gid, name]: [number, string]): { gid: number; name: string; } => ({ gid, name }));
};
