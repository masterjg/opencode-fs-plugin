import * as path from 'node:path';
import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import {
  errnoCode,
  fromErrno,
  FsError,
} from '../core/errors.js';
import { fs, getRuntime } from '../core/runtime.js';
import { ONE, ZERO } from '../core/numbers.js';
import { decodeSchema } from '../core/json-schema.js';
import { eachSequential } from '../core/sequential.js';
import { mk } from '../core/marker.js';
import { NO_VALUE } from '../core/absent.js';
import { OCTAL_600 } from '../core/numbers-base.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
type InputSchemaSpec = `
force:b?
paths:s[]
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
{"additionalProperties":false,"type":"object","required":["paths"],\
"properties":{"force":{"description":"Trash even when a target looks unusual.","type":"boolean"},\
"paths":{"minItems":1,"type":"array","items":{"minLength":1,"type":"string"}}}}
`);
const uniqueNameStep = async function uniqueNameStep(dir: string, base: string, attempt: number): Promise<string> {
  const candidate: string = attempt === ZERO ? base : `${base}.${String(attempt)}`;
  try {
    await fs.lstat(path.join(dir, candidate));
    return await uniqueNameStep(
      dir,
      base,
      attempt + ONE,
    );
  } catch {
    return candidate;
  }
};
const uniqueName = async function uniqueName(dir: string, base: string): Promise<string> {
  return await uniqueNameStep(
    dir,
    base,
    ZERO,
  );
};
type TrashDirectories = Extract<Exclude<{ readonly files: string; readonly info: string }, never>, unknown>
  & { readonly root: string };
const trashDirectories = function trashDirectories(): TrashDirectories {
  const environment: NodeJS.ProcessEnv = getRuntime().env;
  const dataHome: string
    = environment.XDG_DATA_HOME ?? path.join(
      environment.HOME ?? getRuntime().homedir(),
      '.local',
      'share',
    );
  const root: string = path.join(dataHome, 'Trash');
  return { ...{ files: path.join(root, 'files'), info: path.join(root, 'info') }, ...{ root } };
};
const ensureTrashDirectories = async function ensureTrashDirectories(directories: Ro<TrashDirectories>): Promise<void> {
  try {
    await fs.mkdir(directories.files, { recursive: true });
    await fs.mkdir(directories.info, { recursive: true });
  } catch (error: unknown) {
    throw mk(fromErrno(error), /m139/u);
  }
};
const writeTrashInfo = async function writeTrashInfo(infoPath: string, body: string): Promise<void> {
  await fs.writeFile(
    infoPath,
    body,
    { mode: OCTAL_600 },
  ).catch((error: Exclude<Extract<unknown, unknown>, never>): never => {
    throw fromErrno(error);
  });
};
type TrashContext = Extract<Ctx, unknown>;
const trashOne = async (
  ctx: TrashContext,
  requested: Extract<string, unknown>,
  directories: Exclude<Extract<Ro<TrashDirectories>, unknown>, never>,
): Promise<void> => {
  const target: ResolvedTarget = await ctx.sandbox.resolveExisting(requested);
  ctx.sandbox.assertSafeToDelete(target.full);
  await ctx.permission.assert([{ boundary: target.full, target }]);
  const name: string = await uniqueName(directories.files, path.basename(target.full));
  const infoPath: string = path.join(directories.info, `${name}.trashinfo`);
  const encoded: string = encodeURIComponent(target.full);
  const deleted: string = new Date().toISOString();
  const body: string = `[Trash Info]\nPath=${encoded}\nDeletionDate=${deleted}\n`;
  await writeTrashInfo(infoPath, body);
  try {
    await fs.rename(target.full, path.join(directories.files, name));
  } catch (error: unknown) {
    if (errnoCode(error) === 'EXDEV') {
      await fs.unlink(infoPath).catch((): undefined => NO_VALUE);
      throw new FsError(`Cannot trash across filesystems: "${requested}".`, 'cross-device');
    }
    throw fromErrno(error);
  }
};
const TRASH_META: string = `
{"description":"Move files or directories to the XDG home trash instead of deleting them permanently. \
Cross-filesystem moves are refused; use \`rm\` or a mount trash helper for those.","mutates":true,\
"name":"trash","pipeable":false}
`;
export const trashTool: ToolSpec<InputSchemaInput> = toolSpec<InputSchemaInput>(TRASH_META, [
  mk(inputSchema, /m13v/u),
  async function runTool(ctx: Ctx, input: Ro<{ force?: boolean; paths: string[] }>): ToolPromise {
    const directories: TrashDirectories = trashDirectories();
    await ctx.permission.assertTrusted([`${directories.root}/*`]);
    await ensureTrashDirectories(directories);
    const trashed: string[] = [];
    await eachSequential(input.paths, async (requested): Promise<void> => {
      await trashOne(
        ctx,
        requested,
        directories,
      );
      trashed.push(requested);
    });
    return textResult('', { trash: directories.root, trashed });
  },
]);
