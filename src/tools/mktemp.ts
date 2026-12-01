/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { Type, type Static } from "@sinclair/typebox";
import type { TBoolean, TObject, TOptional, TString } from "@sinclair/typebox";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { randomBytes } from "node:crypto";
import { FsError, errnoCode, fromErrno } from "../core/errors.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const Schema: TObject<{ template: TOptional<TString>; directory: TOptional<TBoolean>; tmpdir: TOptional<TString>; suffix: TOptional<TString>; }> = Type.Object(
  {
    template: Type.Optional(Type.String({ description: "Template containing at least 3 X characters. Default: tmp.XXXXXXXXXX." })),
    directory: Type.Optional(Type.Boolean({ description: "Create a directory instead of a file (`-d`)." })),
    tmpdir: Type.Optional(Type.String({ description: "Directory for the temporary path (`-p`)." })),
    suffix: Type.Optional(Type.String({ description: "Suffix to append." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

export const mktempTool: ToolSpec<Input> = {
  name: "mktemp",
  description:
    "Create a unique temporary file or directory with Linux `mktemp` semantics (`-d`, `-p`, `-t`). " +
    "The default directory is the OS temp directory.",
  schema: Schema,
  pipeable: false,
  mutates: true,
  async run(ctx: RunContext, input: { directory?: boolean; suffix?: string; template?: string; tmpdir?: string; }): Promise<ToolResult> {
    const template: string = input.template ?? "tmp.XXXXXXXXXX";
    const tail: string = templateTail(template);
    assertComponent(template, "template");
    if (input.suffix !== undefined) assertComponent(input.suffix, "suffix");

    const dir: string = await resolveBaseDir(ctx, input.tmpdir);
    await ensureBaseDir(dir);
    const candidate: string = await createUnique(
      dir,
      template.slice(0, -tail.length),
      tail,
      input,
    );
    return textResult(`${candidate}\n`, { path: candidate, directory: input.directory === true });
  },
};

/**
 * Validate and return the trailing `X` run of a template.
 *
 * @param {string} template - Requested template.
 * @returns {string} The trailing `X` run.
 */
function templateTail(template: string): string {
  const tail: string = /X+$/.exec(template)?.[0] ?? "";
  if (tail.length < 3) throw new FsError("template must end with at least three X characters.", "invalid");
  return tail;
}

/**
 * Resolve the base directory and assert permission for new entries.
 *
 * @param {RunContext} ctx - Run context.
 * @param {string | undefined} tmpdir - Requested base directory.
 * @returns {Promise<string>} Resolved base directory.
 */
async function resolveBaseDir(ctx: RunContext, tmpdir: string | undefined): Promise<string> {
  const userTarget: ResolvedTarget | undefined = tmpdir === undefined
    ? undefined
    : await ctx.sandbox.resolveForWrite(tmpdir);
  const dir: string = userTarget?.full ?? path.resolve(ctx.tmpdir);
  if (userTarget === undefined) {
    await ctx.permission.assertTrusted([path.join(dir, "*")]);
    return dir;
  }
  await assertUnderTarget(
    ctx,
    userTarget,
    dir,
  );
  return dir;
}

/**
 * Assert permission for a user-selected base directory.
 *
 * @param {RunContext} ctx - Run context.
 * @param {ResolvedTarget} userTarget - Resolved base target.
 * @param {string} dir - Base directory path.
 * @returns {Promise<void>} Resolves once the gate passes.
 */
async function assertUnderTarget(ctx: RunContext, userTarget: ResolvedTarget, dir: string): Promise<void> {
  const relative: string = ctx.sandbox.resource(dir);
  await ctx.permission.assert([
    {
      target: { ...userTarget, full: path.join(dir, "*") },
      boundary: dir,
      resource: relative === "." ? "./*" : `${relative}/*`,
    },
  ]);
}

/**
 * Create the base directory, mapping OS errors.
 *
 * @param {string} dir - Base directory path.
 * @returns {Promise<void>} Resolves once the directory exists.
 */
async function ensureBaseDir(dir: string): Promise<void> {
  try {
    await fs.mkdir(dir, { recursive: true });
  } catch (error: unknown) {
    /* v8 ignore next */
    throw fromErrno(error);
  }
}

/**
 * Create a unique file or directory inside the base directory.
 *
 * @param {string} dir - Base directory path.
 * @param {string} prefix - Template prefix before the random run.
 * @param {string} tail - Trailing `X` run that fixes the random width.
 * @param {{ directory?: boolean; suffix?: string }} input - Tool input.
 * @returns {Promise<string>} Created path.
 */
async function createUnique(
  dir: string,
  prefix: string,
  tail: string,
  input: { directory?: boolean; suffix?: string },
): Promise<string> {
  for (let attempt: number = 0; attempt < 20; attempt++) {
    const candidate: string = path.join(dir, `${prefix}${randomToken(tail.length)}${input.suffix ?? ""}`);
    try {
      await createAt(candidate, input.directory === true);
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
 * @param {string} candidate - Candidate path.
 * @param {boolean} directory - Whether to create a directory.
 * @returns {Promise<void>} Resolves once the path exists.
 */
async function createAt(candidate: string, directory: boolean): Promise<void> {
  if (directory) {
    await fs.mkdir(candidate, { mode: 0o700 });
    return;
  }
  const handle: fs.FileHandle = await fs.open(
    candidate,
    "wx",
    0o600,
  );
  await handle.close();
}

function assertComponent(value: string, label: string): void {
  if (
    value === "." ||
    value === ".." ||
    value.includes("\0") ||
    value.includes("/") ||
    value.includes("\\")
  ) {
    throw new FsError(`${label} must be a single path component.`, "invalid");
  }
}

function randomToken(length: number): string {
  return randomBytes(Math.ceil(length / 2)).toString("hex").slice(0, length);
}
