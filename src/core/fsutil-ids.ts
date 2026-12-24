import {
  THREE,
  TWO,
  ZERO,
} from './numbers.js';
import { fs } from './runtime.js';
import { FsError } from './errors.js';
import { NO_VALUE } from './absent.js';

interface IdTable {
  readonly byId: Map<number, string>;
  readonly byName: Map<string, number>;
}
const idTables: Map<string, IdTable> = new Map<string, IdTable>();
const loadIds = async (file: string): Promise<IdTable | undefined> => {
  const cached: IdTable | undefined = idTables.get(file);
  if (typeof cached !== 'undefined') {
    return cached;
  }
  let text: string;
  try {
    text = await fs.readFile(file, 'utf8');
  } catch {
    return NO_VALUE;
  }
  const table: IdTable = { byId: new Map(), byName: new Map() };
  const lines: string[] = text.split('\n');
  for (const line of lines) {
    const fields: string[] = line.split(':');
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
const lookupId = async (file: string, id: number): Promise<string | undefined> => (await loadIds(file))?.byId.get(id);
const lookupName = async (file: string, id: number): Promise<string> => await lookupId(file, id) ?? String(id);
export const lookupGroup = async (gid: number): Promise<string> => {
  const name: string = await lookupName('/etc/group', gid);
  return name;
};
export const lookupUser = async (uid: number): Promise<string> => await lookupName('/etc/passwd', uid);
const resolveId = async (value: string, file: string, label: string): Promise<number> => {
  if ((/^\d+$/u).test(value)) {
    return Number(value);
  }
  const id: number | undefined = (await loadIds(file))?.byName.get(value);
  if (typeof id === 'undefined') {
    throw new FsError(`Unknown ${label}: "${value}".`, 'invalid');
  }
  return id;
};
export const resolveUid = async (value: string): Promise<number> => await resolveId(
  value.slice(),
  '/etc/passwd',
  'user',
);
export const resolveGid = async (value: string): Promise<number> => {
  const gid: number = await resolveId(
    value,
    '/etc/group',
    'group',
  );
  return gid;
};
