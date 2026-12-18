import * as path from "node:path";
import { boolField, closedObject, textField } from "../core/text-tool.js";
import { errnoCode, fromErrno, FsError } from "../core/errors.js";
import { fs, getRuntime } from "../core/runtime.js";
import { OCTAL_600, OCTAL_700 } from "../core/numbers-base.js";
import { ONE, THREE, TWENTY, TWO, ZERO } from "../core/numbers.js";
import { type RunContext, textResult, type ToolResult, type ToolSpec } from "../core/types.js";
import type { Static, TBoolean, TObject, TOptional, TString } from "@sinclair/typebox";
import type { DeepReadonly } from "../core/readonly.js";
import type { FileHandle } from "node:fs/promises";
import { NO_VALUE } from "../core/absent.js";
import type { ResolvedTarget } from "../core/sandbox.js";

interface Inputs { directory?: boolean; suffix?: string; template?: string; tmpdir?: string; }
const inputSchema: TObject<{ directory: TOptional<TBoolean>; suffix: TOptional<TString>; template: TOptional<TString>; tmpdir: TOptional<TString>; }> = closedObject({ directory: boolField("Create a directory instead of a file (`-d`)."), suffix: textField("Suffix to append."), template: textField("Template containing at least 3 X characters. Default: tmp.XXXXXXXXXX."), tmpdir: textField("Directory for the temporary path (`-p`).") });

/**
 * Validate and return the trailing `X` run of a template.
 *
 * @param template - Requested template.
 * @returns The trailing `X` run.
 */
const templateTail = function templateTail(template: string): string {
  const tail: string = /X+$/u.exec(template)?.[ZERO] ?? "";
  if (tail.length < THREE) {throw new FsError("template must end with at least three X characters.", "invalid");}
  return tail;
};

/**
 * Assert permission for a user-selected base directory.
 *
 * @param ctx - Run context.
 * @param userTarget - Resolved base target.
 * @param dir - Base directory path.
 * @returns Resolves once the gate passes.
 */
const assertUnderTarget = async function assertUnderTarget(ctx: DeepReadonly<RunContext>, userTarget: DeepReadonly<ResolvedTarget>, dir: string): Promise<void> {
  const relative: string = ctx.sandbox.resource(dir);
  await ctx.permission.assert([{
    boundary: dir, resource: relative === "." ? "./*" : `${relative}/*`, target: { ...userTarget, full: path.join(dir, "*") },
  }]);
};

/**
 * Resolve the base directory and assert permission for new entries.
 *
 * @param ctx - Run context.
 * @param tmpdir - Requested base directory.
 * @returns Resolved base directory.
 */
const resolveBaseDir = async function resolveBaseDir(ctx: DeepReadonly<RunContext>, tmpdir: string | undefined): Promise<string> {
  const userTarget: ResolvedTarget | undefined = typeof tmpdir === "undefined" ? NO_VALUE : await ctx.sandbox.resolveForWrite(tmpdir);
  const dir: string = userTarget?.full ?? path.resolve(ctx.tmpdir);
  if (typeof userTarget === "undefined") {
    await ctx.permission.assertTrusted([path.join(dir, "*")]);
    return dir;
  }
  await assertUnderTarget(ctx, userTarget, dir);
  return dir;
};

/**
 * Create the base directory, mapping OS errors.
 *
 * @param dir - Base directory path.
 * @returns Resolves once the directory exists.
 */
const ensureBaseDir = async function ensureBaseDir(dir: string): Promise<void> {
  await fs.mkdir(dir, { recursive: true }).catch((error: unknown): never => { throw fromErrno(error); });
};

/**
 * Exclusively create one candidate path.
 *
 * @param candidate - Candidate path.
 * @param directory - Whether to create a directory.
 * @returns Resolves once the path exists.
 */
const createAt = async function createAt(candidate: string, directory: boolean): Promise<void> {
  if (directory) {
    await fs.mkdir(candidate, { mode: OCTAL_700 });
    return;
  }
  const handle: FileHandle = await fs.open(candidate, "wx", OCTAL_600);
  await handle.close();
};

/**
 * Reject a value that is not exactly one path component.
 *
 * @param value - Template or suffix component.
 * @param label - Field name used in the error.
 * @returns Nothing; throws on a separator or traversal value.
 */
const assertComponent = function assertComponent(value: string, label: string): void {
  if (value === "." || value === ".." || value.includes("\0") || value.includes("/") || value.includes("\\")) {throw new FsError(`${label} must be a single path component.`, "invalid");}
};

/**
 * Render the random run of a template at its requested width.
 *
 * @param length - Number of X characters to replace.
 * @returns Lowercase hex characters of the requested length.
 */
const randomToken = function randomToken(length: number): string {
  return getRuntime().randomBytes(Math.ceil(length / TWO)).toString("hex").slice(ZERO, length);
};

/**
 * Create a unique file or directory inside the base directory.
 *
 * @param request - Directory, name stem, and creation flags.
 * @returns The created temporary path.
 */
const createUniqueStep = async function createUniqueStep(
  request: { readonly dir: string; readonly directory: boolean; readonly prefix: string; readonly suffix: string | undefined ;readonly tail: string; },
  attempt: number,
): Promise<string> {
  if (attempt >= TWENTY) {throw new FsError("could not create a unique temporary path.", "exists");}
  const candidate: string = path.join(request.dir, `${request.prefix}${randomToken(request.tail.length)}${request.suffix ?? ""}`);
  try {
    await createAt(candidate, request.directory);
    return candidate;
  } catch (error: unknown) {
    if (errnoCode(error) === "EEXIST") {return await createUniqueStep(request, attempt + ONE);}
    throw fromErrno(error);
  }
};
const createUnique = async function createUnique(request: { readonly dir: string; readonly directory: boolean; readonly prefix: string; readonly suffix: string | undefined ;readonly tail: string; }): Promise<string> {
  return await createUniqueStep(request, ZERO);
};

export const mktempTool: ToolSpec<Static<typeof inputSchema>> = {
  description: "Create a unique temporary file or directory with Linux `mktemp` semantics (`-d`, `-p`, `-t`). The default directory is the OS temp directory.", mutates: true,
  name: "mktemp", pipeable: false,
  async run(ctx: DeepReadonly<RunContext>, input: DeepReadonly<Inputs>): Promise<ToolResult> {
    const template: string = input.template ?? "tmp.XXXXXXXXXX";
    const tail: string = templateTail(template);
    assertComponent(template, "template");
    if (typeof input.suffix !== "undefined") {assertComponent(input.suffix, "suffix");}
    const dir: string = await resolveBaseDir(ctx, input.tmpdir);
    await ensureBaseDir(dir);
    const candidate: string = await createUnique({ dir, directory: input.directory ?? false, prefix: template.slice(ZERO, -tail.length), suffix: input.suffix, tail });
    return textResult(`${candidate}\n`, { directory: input.directory ?? false, path: candidate });
  },
  schema: inputSchema,
};
