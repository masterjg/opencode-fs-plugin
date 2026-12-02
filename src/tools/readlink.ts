import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TLiteral, TObject, TOptional, TString, TUnion } from "@sinclair/typebox";
import { fs } from "../core/runtime.js";
import * as path from "node:path";
import { FsError, errnoCode, fromErrno, isMissing } from "../core/errors.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

type Mode = "raw" | "canonical" | "existing" | "missing";
const MODES: ReadonlySet<Mode> = new Set(["raw", "canonical", "existing", "missing"]);

const Schema: TObject<{ paths: TArray<TString>; noNewline: TOptional<TBoolean>; mode: TOptional<TUnion<TLiteral<Mode>[]>> }> = Type.Object(
  {
    paths: Type.Array(Type.String({ minLength: 1 }), { minItems: 1 }),
    noNewline: Type.Optional(Type.Boolean({ description: "Do not append a newline (`-n`)." })),
    mode: Type.Optional(Type.Union([...MODES].map((value: Mode): TLiteral<Mode> => Type.Literal(value)), { description: "raw, canonical (-f), existing (-e), or missing (-m). Default: raw." })),
  },
  { additionalProperties: false });

const DEFAULT_MODE = "raw";

type Input = Static<typeof Schema>;

export const readlinkTool = {
  pipeable: false,
  schema: Schema,
  name: "readlink",
  description: "Print symbolic-link targets or canonical paths with Linux `readlink` semantics (`-f`, `-e`, `-m`, `-n`).",
  async run(ctx: RunContext, input: Input): Promise<ToolResult> {
    const mode: Mode = input.mode ?? DEFAULT_MODE;
    const results: string[] = [];
    for (const requested of input.paths) {
      const target: ResolvedTarget = await resolveRequested(ctx, { requested, mode });
      await ctx.permission.assert([{ target, boundary: target.full }]);
      results.push(await resolveLink(ctx, { requested, full: target.full, mode }));
    }
    const text: string = results.join(input.noNewline === true ? "" : "\n");
    return textResult(input.noNewline === true ? text : `${text}\n`, { paths: input.paths, mode });
  },
  mutates: false,
} satisfies ToolSpec<Input>;

/**
 * Resolve the requested path with the mode-specific sandbox resolver.
 *
 * @param ctx - Run context.
 * @param requested - Requested path.
 * @param mode - Readlink mode.
 * @returns Resolved target.
 */
async function resolveRequested(ctx: RunContext, { requested, mode }: { requested: string; mode: Mode }): Promise<ResolvedTarget> {
  return mode === "missing"
    ? await ctx.sandbox.resolveForCreate(requested)
    : await ctx.sandbox.resolveExisting(requested, { allowRoot: true });
}

/**
 * Render one path in the requested readlink mode.
 *
 * @param ctx - Run context.
 * @param requested - Requested path.
 * @param full - Resolved path.
 * @param mode - Readlink mode.
 * @returns Rendered path.
 */
async function resolveLink(ctx: RunContext, { requested, full, mode }: { requested: string; full: string; mode: Mode }): Promise<string> {
  if (mode === "raw") return await rawLink({ requested, full });
  if (mode === "existing") {
    return await fs.realpath(full).catch((error: unknown): never => {
      if (!isMissing(error)) throw fromErrno(error, "access");
      throw new FsError(`Not found: "${requested}"`, "not-found");
    });
  }
  if (mode === "canonical") return await canonicalLink({ ctx, requested, full });
  return (await ctx.sandbox.resolveForCreate(requested)).full;
}

/**
 * Print the raw symlink target.
 *
 * @param requested - Requested path.
 * @param full - Resolved path.
 * @returns Link target.
 */
async function rawLink({ requested, full }: Readonly<{ requested: string; full: string }>): Promise<string> {
  return fs.readlink(full).catch((error: unknown): never => {
    if (errnoCode(error) === "EINVAL") throw new FsError(`"${requested}" is not a symbolic link.`, "not-file");
    throw fromErrno(error);
  });
}

/**
 * Print the canonical path, resolving a dangling tail manually.
 *
 * @param ctx - Run context.
 * @param requested - Requested path.
 * @param full - Resolved path.
 * @returns Canonical path.
 */
async function canonicalLink({ ctx, requested, full }: Readonly<{ ctx: RunContext; requested: string; full: string }>): Promise<string> {
  try {
    return await fs.realpath(full);
  } catch (error: unknown) {
    if (!isMissing(error)) throw fromErrno(error);
  }
  const parent: ResolvedTarget = await ctx.sandbox.resolveParent(requested);
  return await resolveDangling({ start: path.join(parent.full, path.basename(full)), requested });
}

/** A canonical path tail and the requested path used in errors. */
interface DanglingRequest { readonly start: string; readonly requested: string; }

/**
 * Follow a canonical path tail until the first missing component.
 *
 * @param request - Path to resolve and the requested path for errors.
 * @returns Resolved path.
 */
async function resolveDangling({ start, requested }: DanglingRequest): Promise<string> {
  let current: string = start;
  for (let depth: number = 0; depth < 40; depth++) {
    const stats: Awaited<ReturnType<typeof fs.lstat>> | undefined = await fs.lstat(current).catch((): undefined => undefined);
    if (!stats?.isSymbolicLink()) return current;
    const link: string = await fs.readlink(current);
    current = path.resolve(path.dirname(current), link);
  }
  throw new FsError(`Too many symbolic links: "${requested}".`, "io");
}
