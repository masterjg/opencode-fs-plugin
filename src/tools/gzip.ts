import { pathExists } from "../core/fsutil.js";
import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TInteger, TObject, TOptional, TString } from "@sinclair/typebox";
import { fs } from "../core/runtime.js";
import { gzip as gzipBuffer, gunzip as gunzipBuffer } from "node:zlib";
import { promisify } from "node:util";
import type { InputType, ZlibOptions } from "node:zlib";
import { FsError, fromErrno } from "../core/errors.js";
import { mapLimit } from "../core/parallel.js";
import { outputBoundary, resolveOutputTarget, writeOutput } from "../core/safe-output.js";
import { collect } from "../core/stream.js";
import { boolField } from "../core/text-tool.js";
import { textResult, type ToolSpec } from "../core/types.js";
import type { IO, RunContext, ToolResult } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

type Zipper = (buffer: InputType, options?: ZlibOptions) => Promise<Buffer>;

const gzipAsync: Zipper = promisify(gzipBuffer);
const gunzipAsync: Zipper = promisify(gunzipBuffer);

const keepField: TOptional<TBoolean> = boolField("Keep the input file (`-k`).");
const forceField: TOptional<TBoolean> = boolField("Overwrite existing output (`-f`).");

/**
 * Builds the shared path list field for one direction.
 *
 * @param verb - Operation verb used in the description.
 * @returns The optional path array field.
 */
function pathsField(verb: string): TOptional<TArray<TString>> {
  return Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: `Files to ${verb}. Omit to read stdin.` }));
}

/**
 * Builds the shared stdout field for one direction.
 *
 * @param verb - Operation verb used in the description.
 * @returns The optional boolean field.
 */
function stdoutField(verb: string): TOptional<TBoolean> {
  return Type.Optional(Type.Boolean({ description: `Write ${verb} data to stdout (\`-c\`).` }));
}

const GzipSchema: TObject<{ paths: TOptional<TArray<TString>>; keep: TOptional<TBoolean>; force: TOptional<TBoolean>; stdout: TOptional<TBoolean>; level: TOptional<TInteger>; }> = Type.Object({ paths: pathsField("compress"), keep: keepField, force: forceField, stdout: stdoutField("compressed"), level: Type.Optional(Type.Integer({ minimum: 0, maximum: 9, description: "Compression level (`-1`..`-9`)." })) }, { additionalProperties: false }); const GunzipSchema: TObject<{ paths: TOptional<TArray<TString>>; keep: TOptional<TBoolean>; force: TOptional<TBoolean>; stdout: TOptional<TBoolean>; suffix: TOptional<TString>; }> = Type.Object({ paths: pathsField("decompress"), keep: keepField, force: forceField, stdout: stdoutField("decompressed"), suffix: Type.Optional(Type.String({ description: "Input suffix. Default: .gz." })) }, { additionalProperties: false });

export const gzipTool: ToolSpec<GzipInput> = { name: "gzip", description: "Compress files or stdin with gzip semantics (`-k`, `-f`, `-c`, `-1`..`-9`). File mode writes `<name>.gz` and removes the source unless keep is true.", schema: GzipSchema, pipeable: "filter", mutates: true, run: async (ctx: RunContext, input: GzipInput, io: IO): Promise<ToolResult> => await runTransform(ctx, { input, io, mode: { transform: (data: Buffer): Promise<Buffer> => gzipAsync(data, { level: input.level ?? 6 }), destination: (requested: string): string => `${requested}.gz` } }) };

export const gunzipTool: ToolSpec<GunzipInput> = { name: "gunzip", description: "Decompress gzip files or stdin (`-k`, `-f`, `-c`, suffix). File mode strips the suffix and removes the source unless keep is true.", schema: GunzipSchema, pipeable: "filter", mutates: true, run: async (ctx: RunContext, input: GunzipInput, io: IO): Promise<ToolResult> => { const suffix: string = input.suffix ?? ".gz"; return await runTransform(ctx, { input, io, mode: { transform: async (data: Buffer): Promise<Buffer> => await gunzipAsync(data).catch((error: unknown): never => { throw fromErrno(error); }), destination: (requested: string): string => { if (!requested.endsWith(suffix)) throw new FsError(`"${requested}" does not end with ${suffix}.`, "invalid"); return requested.slice(0, -suffix.length); } } }); } };

type GzipInput = Static<typeof GzipSchema>;
type GunzipInput = Static<typeof GunzipSchema>;

interface TransformInput { force?: boolean; keep?: boolean; stdout?: boolean; paths?: string[] }

interface Task { requested: string; source: ResolvedTarget; destination: ResolvedTarget; }

interface TransformMode { readonly transform: (data: Buffer) => Promise<Buffer>; readonly destination: (requested: string) => string; }

interface TransformRequest { readonly input: TransformInput; readonly io: IO; readonly mode: TransformMode; }

/**
 * Reads one source, transforming and then writing it.
 *
 * @param call - Run context, resolved task, tool input and direction.
 * @returns Transformed bytes, or an empty buffer in file mode.
 */
const transformOne = async ({ ctx, task, input, mode }: { ctx: RunContext; task: Task; input: TransformInput; mode: TransformMode }): Promise<Buffer> => {
  const data: Buffer = await fs.readFile(task.source.full).catch((error: unknown): never => { throw fromErrno(error); });
  const result: Buffer = await mode.transform(data);
  if (input.stdout === true) return result;
  if (input.force !== true && (await pathExists(task.destination.full))) throw new FsError(`Output exists: "${task.destination.full}"`, "exists");
  await writeOutput(task.destination.full, result, false, 0o666, ctx.signal);
  if (input.keep !== true) await fs.unlink(task.source.full).catch((): undefined => undefined);
  return Buffer.alloc(0);
};

/**
 * Resolves the source and destination of every input path.
 *
 * @param ctx - Run context.
 * @param paths - Requested input paths.
 * @param stdout - Whether output goes to stdout.
 * @param mode - Direction-specific transform.
 * @returns Resolved tasks.
 */
async function transformTargets(ctx: RunContext, paths: string[], stdout: boolean, mode: TransformMode): Promise<Task[]> {
  const targets: Task[] = [];
  for (const requested of paths) {
    const outputPath: string | undefined = stdout ? undefined : mode.destination(requested);
    const source: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
    const destination: ResolvedTarget = outputPath === undefined ? source : await resolveOutputTarget(ctx.sandbox, outputPath);
    targets.push({ requested, source, destination });
  }
  return targets;
}

/**
 * Runs the shared stdin/file transform pipeline.
 *
 * @param ctx - Run context.
 * @param request - Tool input, IO streams and direction.
 * @returns Command result.
 */
const runTransform = async (ctx: RunContext, request: TransformRequest): Promise<ToolResult> => {
  const { input, io, mode } = request;
  const paths: string[] = input.paths ?? [];
  if (paths.length === 0) {
    if (io.stdin === undefined) throw new FsError("no input files and no stdin.", "invalid");
    return { stdout: await mode.transform(await collect(io.stdin)), exitCode: 0, metadata: { stdin: true } };
  }
  const stdout: boolean = input.stdout === true;
  const targets: Task[] = await transformTargets(ctx, paths, stdout, mode);
  await ctx.permission.assert(targets.flatMap((task: Task): { target: ResolvedTarget; boundary: string; }[] => [{ target: task.source, boundary: outputBoundary(task.source.full) }, ...(stdout ? [] : [{ target: task.destination, boundary: outputBoundary(task.destination.full) }])]));
  const results: Buffer[] = await mapLimit(targets, ctx.concurrency, async (task: Task): Promise<Buffer> => await transformOne({ ctx, task, input, mode }), ctx.signal);
  return stdout ? { stdout: Buffer.concat(results), exitCode: 0, metadata: { files: paths } } : textResult("", { files: paths });
};
