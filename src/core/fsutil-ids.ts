import { THREE, TWO, ZERO } from "./numbers.js";
import { fs } from "./runtime.js";
import { FsError } from "./errors.js";
import { NO_VALUE } from "./absent.js";

interface IdTable {
  readonly byId: Map<number, string>;
  readonly byName: Map<string, number>;
}

const idTables: Map<string, IdTable> = new Map<string, IdTable>();

/**
 * @param file -
 * @returns
 */
const loadIds = async function loadIds(file: string): Promise<IdTable | undefined> {
  const cached: IdTable | undefined = idTables.get(file);
  if (typeof cached !== "undefined") {return cached;}
  let text: string;
  try {
    text = await fs.readFile(file, "utf8");
  } catch {
    return NO_VALUE;
  }
  const table: IdTable = { byId: new Map(), byName: new Map() };
  const lines: string[] = text.split("\n");
  for (const line of lines) {
    const fields: string[] = line.split(":");
    if (fields.length >= THREE) {
      const id: number = Number(fields[TWO]);
      const name: string = String(fields[ZERO]);
      table.byId.set(id, name);
      table.byName.set(name, id);
    }
  }
  idTables.set(file, table);
  return table;
};

/**
 * @param file -
 * @param id -
 * @returns
 */
const lookupId = async function lookupId(file: string, id: number): Promise<string | undefined> {
  return (await loadIds(file))?.byId.get(id);
};

/**
 * Returns the name for an id, falling back to its numeric text.
 *
 * @param file -
 * @param id -
 * @returns
 */
const lookupName = async function lookupName(file: string, id: number): Promise<string> {
  return (await lookupId(file, id)) ?? String(id);
};

/**
 * Looks up a group name for a gid.
 *
 * @param gid -
 * @returns
 */
export const lookupGroup = async function lookupGroup(gid: number): Promise<string> {
  const name: string = await lookupName("/etc/group", gid);
  return name;
};

/**
 * Looks up a user name for a uid.
 *
 * @param uid -
 * @returns
 */
export const lookupUser = async function lookupUser(uid: number): Promise<string> {
  return await lookupName("/etc/passwd", uid);
};

/**
 * Resolves a numeric id or a name from a passwd/group file.
 *
 * @param value - Numeric id or name.
 * @param file - Source file.
 * @param label - Kind label for errors.
 * @returns The numeric id.
 */
const resolveId = async function resolveId(value: string, file: string, label: string): Promise<number> {
  if (/^\d+$/u.test(value)) {return Number(value);}
  const id: number | undefined = (await loadIds(file))?.byName.get(value);
  if (typeof id === "undefined") {throw new FsError(`Unknown ${label}: "${value}".`, "invalid");}
  return id;
};

/**
 * Resolves a user name or numeric uid.
 *
 * @param value -
 * @returns
 */
export const resolveUid = async function resolveUid(value: string): Promise<number> {
  return await resolveId(value, "/etc/passwd", "user");
};

/**
 * Resolves a group name or numeric gid.
 *
 * @param value -
 * @returns
 */
export const resolveGid = async function resolveGid(value: string): Promise<number> {
  const gid: number = await resolveId(value, "/etc/group", "group");
  return gid;
};
