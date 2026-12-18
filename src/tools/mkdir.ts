import { closedObject, flagField, mutationTool } from "./cp.js";
import { fromErrno, FsError, isMissing } from "../core/errors.js";
import { ONE, ZERO } from "../core/numbers.js";
import { pathList, resolveCreate } from "./rm-shared.js";
import { type RunContext, textResult, type ToolResult, type ToolSpec } from "../core/types.js";
import type { Static, TArray, TBoolean, TObject, TOptional, TString } from "@sinclair/typebox";
import type { DeepReadonly } from "../core/readonly.js";
import { directoryPaths } from "../core/aliases.js";
import { eachSequential } from "../core/sequential.js";
import { fs } from "../core/runtime.js";
import { NO_VALUE } from "../core/absent.js";
import { OCTAL_777 } from "../core/numbers-base.js";
import { parseMode } from "../core/mode.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import { typebox } from "../core/typebox.js";
type Input = Static<typeof inputSchema>;
const inputSchema: TObject<{ mode: TOptional<TString>; parents: TOptional<TBoolean>; path: TOptional<TString>; paths: TOptional<TArray<TString>>; verbose: TOptional<TBoolean>; }> = (closedObject(({ mode: (typebox.optional((typebox.string(({ description: "Permission mode, like `755` or `u=rwx,go=rx`." }))))), parents: (flagField("Create missing parents like `mkdir -p`. Default: false.")), path: (typebox.optional((typebox.string(({ description: "Directory path, relative to the project or absolute.", minLength: ONE }))))), paths: (typebox.optional((pathList("Alias for one or more `path` values; do not combine with `path`.")))), verbose: (flagField("Report the created directory like `mkdir -v`.")) })));
interface MkdirOptions {
  parents?: boolean;
  verbose?: boolean;
}
interface PathState {
  exists: boolean;
  isDirectory: boolean;
}
/**
 * Handle a destination that already exists as a directory.
 *
 * @param requested - Requested path.
 * @param input - Tool input.
 * @returns Creation status and any verbose line.
 */
const existingDirectory = function existingDirectory(requested: (string), input: (DeepReadonly<MkdirOptions>)): (({ readonly created: boolean; readonly summary: string })) {
  if (!(input.parents ?? false)) {throw (new FsError(`Already exists: "${requested}"`, "exists"));}
  return ({ created: false, summary: `Directory already exists (no-op): ${requested}\n` });
};
/**
 * Inspect one path without failing on a missing target.
 *
 * @param full - Resolved path.
 * @returns Existence and directory flag.
 */
const pathState = async function pathState(full: (string)): ((Promise<PathState>)) {
  try {
    return ({ exists: true, isDirectory: (((await (fs.lstat(full)))).isDirectory()) });
  } catch (error: unknown) {
    if (!isMissing(error)) {throw (fromErrno(error, "access"));}
    return ({ exists: false, isDirectory: false });
  }
};
/**
 * Create the directory, mapping OS errors.
 *
 * @param full - Resolved path.
 * @param recursive - Whether to create missing parents.
 * @param mode - Parsed permission mode.
 * @returns Resolves once the directory exists.
 */
const makeDirectory = async function makeDirectory(full: (string), recursive: (boolean), mode: (number | undefined)): ((Promise<void>)) {
  try {
    (await (fs.mkdir(full, ({
      recursive,
      ...((typeof mode === "undefined" ? ({}) : ({ mode }))),
    }))));
  } catch (error: unknown) {
    throw (fromErrno(error));
  }
};
/**
 * Create one requested directory.
 *
 * @param ctx - Run context.
 * @param requested - Requested path.
 * @param input - Tool input.
 * @param mode - Parsed permission mode.
 * @returns Whether a directory was created and any verbose line.
 */
const createOne = async function createOne(
  ctx: (DeepReadonly<RunContext>),
  requested: (string),
  input: (DeepReadonly<MkdirOptions>),
  mode: (number | undefined),
): ((Promise<{ readonly created: boolean; readonly summary: string }>)) {
  const target: ResolvedTarget = (await (resolveCreate(ctx, requested)));
  const state: PathState = (await (pathState(target.full)));
  if (state.exists && state.isDirectory) {
    return (existingDirectory(
      requested,
      input,
    ));
  }
  if (state.exists) {throw (new FsError(`Already exists and is not a directory: "${requested}"`, "exists"));}
  (await (makeDirectory(
    target.full,
    input.parents ?? false,
    mode,
  )));
  return ({ created: true, summary: ((input.verbose ?? false) ? `Directory created: ${requested}\n` : "") });
};
export const mkdirTool: ToolSpec<Input> = (mutationTool("mkdir", "Create a directory with Linux `mkdir` semantics (`-p`, `-m`, `-v`). Targets outside the project, including through symlinks, require external_directory approval.", inputSchema, async (ctx: (DeepReadonly<RunContext>), input: (DeepReadonly<Input>)): ((Promise<ToolResult>)) => {
  const directories: string[] = (directoryPaths(input));
  const mode: number | undefined = (typeof input.mode === "undefined" ? NO_VALUE : (parseMode(
    input.mode,
    OCTAL_777,
    true,
  )));
  const summaries: string[] = ([]);
  let createdAny: boolean = false;
  (await (eachSequential(directories, async (requested): ((Promise<void>)) => {
    const outcome: { readonly created: boolean; readonly summary: string } = (await (createOne(
      ctx,
      requested,
      input,
      mode,
    )));
    createdAny ||= outcome.created;
    if (outcome.summary.length > ZERO) {(summaries.push(outcome.summary));}
  })));
  return (textResult((summaries.join("")), ({
    created: createdAny,
    ...((directories.length === ONE ? ({ path: directories[ZERO] }) : ({}))),
    mode: mode ?? null,
    paths: directories,
  })));
}));