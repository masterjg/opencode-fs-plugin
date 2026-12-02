import type { FileHandle } from "node:fs/promises";
import type { Static } from "@sinclair/typebox";
import type { TBoolean, TObject, TOptional, TString } from "@sinclair/typebox";
import { fs, getRuntime } from "../core/runtime.js";
import * as path from "node:path";
import { FsError, errnoCode, fromErrno } from "../core/errors.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";
import { boolField, closedObject, textField } from "../core/text-tool.js";

interface Inputs { template?: string; directory?: boolean; tmpdir?: string; suffix?: string; }
const Schema: TObject<{ template: TOptional<TString>; directory: TOptional<TBoolean>; tmpdir: TOptional<TString>; suffix: TOptional<TString>; }> = closedObject({ template: textField("Template containing at least 3 X characters. Default: tmp.XXXXXXXXXX."), directory: boolField("Create a directory instead of a file (`-d`)."), tmpdir: textField("Directory for the temporary path (`-p`)."), suffix: textField("Suffix to append.") });

export const mktempTool: ToolSpec<Static<typeof Schema>> = {
  schema: Schema, pipeable: false,
  mutates: true, name: "mktemp",
  description: "Create a unique temporary file or directory with Linux `mktemp` semantics (`-d`, `-p`, `-t`). " + "The default directory is the OS temp directory.",
  async run(ctx: RunContext, input: Inputs): Promise<ToolResult> {
    const template: string = input.template ?? "tmp.XXXXXXXXXX";
    const tail: string = templateTail(template);
    assertComponent(template, "template");
    if (input.suffix !== undefined) assertComponent(input.suffix, "suffix");
    const dir: string = await resolveBaseDir(ctx, input.tmpdir);
    await ensureBaseDir(dir);
    const candidate: string = await createUnique({ dir, prefix: template.slice(0, -tail.length), tail, directory: input.directory === true, suffix: input.suffix });
    return textResult(`${candidate}\n`, { path: candidate, directory: input.directory === true });
  },
};

/**
 * Validate and return the trailing `X` run of a template.
 *
 * @param template - Requested template.
 * @returns The trailing `X` run.
 */
function templateTail(template: string): string {
  const tail: string = /X+$/.exec(template)?.[0] ?? "";
  if (tail.length < 3) throw new FsError("template must end with at least three X characters.", "invalid");
  return tail;
}

/**
 * Resolve the base directory and assert permission for new entries.
 *
 * @param ctx - Run context.
 * @param tmpdir - Requested base directory.
 * @returns Resolved base directory.
 */
async function resolveBaseDir(ctx: RunContext, tmpdir: string | undefined): Promise<string> {
  const userTarget: ResolvedTarget | undefined = tmpdir === undefined ? undefined : await ctx.sandbox.resolveForWrite(tmpdir);
  const dir: string = userTarget?.full ?? path.resolve(ctx.tmpdir);
  if (userTarget === undefined) {
    await ctx.permission.assertTrusted([path.join(dir, "*")]);
    return dir;
  }
  await assertUnderTarget(ctx, userTarget, dir);
  return dir;
}

/**
 * Assert permission for a user-selected base directory.
 *
 * @param ctx - Run context.
 * @param userTarget - Resolved base target.
 * @param dir - Base directory path.
 * @returns Resolves once the gate passes.
 */
async function assertUnderTarget(ctx: RunContext, userTarget: ResolvedTarget, dir: string): Promise<void> {
  const relative: string = ctx.sandbox.resource(dir);
  await ctx.permission.assert([{
    target: { ...userTarget, full: path.join(dir, "*") }, boundary: dir, resource: relative === "." ? "./*" : `${relative}/*`,
  }]);
}

/**
 * Create the base directory, mapping OS errors.
 *
 * @param dir - Base directory path.
 * @returns Resolves once the directory exists.
 */
async function ensureBaseDir(dir: string): Promise<void> {
  await fs.mkdir(dir, { recursive: true }).catch((error: unknown): never => { throw fromErrno(error); });
}

/**
 * Create a unique file or directory inside the base directory.
 *
 * @param request - Directory, name stem, and creation flags.
 * @returns The created temporary path.
 */
async function createUnique(request: { readonly dir: string; readonly prefix: string; readonly tail: string; readonly directory: boolean; readonly suffix: string | undefined }): Promise<string> {
  for (let attempt: number = 0; attempt < 20; attempt++) {
    const candidate: string = path.join(request.dir, `${request.prefix}${randomToken(request.tail.length)}${request.suffix ?? ""}`);
    try {
      await createAt(candidate, request.directory);
      return candidate;
    } catch (error: unknown) {
      if (errnoCode(error) === "EEXIST") continue;
      throw fromErrno(error);
    }
  }
  throw new FsError("could not create a unique temporary path.", "exists");
}

/**
 * Exclusively create one candidate path.
 *
 * @param candidate - Candidate path.
 * @param directory - Whether to create a directory.
 * @returns Resolves once the path exists.
 */
async function createAt(candidate: string, directory: boolean): Promise<void> {
  if (directory) {
    await fs.mkdir(candidate, { mode: 0o700 });
    return;
  }
  const handle: FileHandle = await fs.open(candidate, "wx", 0o600);
  await handle.close();
}

/**
 * Reject a value that is not exactly one path component.
 *
 * @param value - Template or suffix component.
 * @param label - Field name used in the error.
 * @returns Nothing; throws on a separator or traversal value.
 */
function assertComponent(value: string, label: string): void {
  if (value === "." || value === ".." || value.includes("\0") || value.includes("/") || value.includes("\\")) throw new FsError(`${label} must be a single path component.`, "invalid");
}

/**
 * Render the random run of a template at its requested width.
 *
 * @param length - Number of X characters to replace.
 * @returns Lowercase hex characters of the requested length.
 */
function randomToken(length: number): string {
  return getRuntime().randomBytes(Math.ceil(length / 2)).toString("hex").slice(0, length);
}
