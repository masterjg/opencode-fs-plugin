import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TInteger, TObject, TOptional, TString } from "@sinclair/typebox";
import { FsError } from "../core/errors.js";
import { collect, inputStream } from "../core/stream.js";
import { textResult, type ToolSpec, type ToolResult } from "../core/types.js";
import type { IO, RunContext } from "../core/types.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const Schema: TObject<{ paths: TOptional<TArray<TString>>; decode: TOptional<TBoolean>; wrap: TOptional<TInteger>; ignoreGarbage: TOptional<TBoolean>; }> = Type.Object(
  {
    paths: Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description: "Files to read. Omit to read stdin." })),
    decode: Type.Optional(Type.Boolean({ description: "Decode base64 instead of encoding (`-d`)." })),
    wrap: Type.Optional(
      Type.Integer({
        minimum: 0,
        maximum: 4096,
        description: "Encoded line width; 0 disables wrapping. Default: 76.",
      }),
    ),
    ignoreGarbage: Type.Optional(Type.Boolean({ description: "Drop non-base64 characters while decoding (`-i`)." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

interface InputTarget {
  readonly requested: string;
  readonly full: string;
  readonly target: ResolvedTarget;
}

export const base64Tool: ToolSpec<Input> = {
  name: "base64",
  description:
    "Encode files or stdin as base64, or decode base64 (`-d`, `-i`, `-w`). Decoded bytes may be binary.",
  schema: Schema,
  pipeable: "source",
  mutates: false,
  async run(ctx: RunContext, input: { paths?: string[]; decode?: boolean; wrap?: number; ignoreGarbage?: boolean; }, io: IO): Promise<ToolResult> {
    const targets: InputTarget[] = await resolveInputs(ctx, input.paths ?? []);
    const data: Buffer = await collect(
      inputStream(targets.map((entry: InputTarget) : string => entry.full), io.stdin),
    );

    if (input.decode !== true) return encodeResult(data, input.wrap ?? 76);
    return decodeResult(data, input.ignoreGarbage === true);
  },
};

/**
 * @param {RunContext} ctx
 * @param {readonly string[]} paths
 * @returns {Promise<InputTarget[]>}
 */
async function resolveInputs(ctx: RunContext, paths: readonly string[]): Promise<InputTarget[]> {
  const targets: InputTarget[] = [];
  for (const requested of paths) {
    const target: ResolvedTarget = await ctx.sandbox.resolveFollow(requested);
    targets.push({
      requested,
      full: target.full,
      target,
    });
  }
  if (targets.length > 0) {
    await ctx.permission.assert(targets.map((entry: InputTarget) : { target: ResolvedTarget; boundary: string; } => ({ target: entry.target, boundary: entry.target.full })));
  }
  return targets;
}

/**
 * @param {Buffer} data
 * @param {number} wrap
 * @returns {ToolResult}
 */
function encodeResult(data: Buffer, wrap: number): ToolResult {
  const encoded: string = data.toString("base64");
  const body: string = wrap > 0
    ? encoded.replace(new RegExp(`.{1,${String(wrap)}}`, "g"), "$&\n")
    : `${encoded}\n`;
  return textResult(body, { encoded: true, bytes: data.length });
}

/**
 * @param {Buffer} data
 * @param {boolean} ignoreGarbage
 * @returns {ToolResult}
 */
function decodeResult(data: Buffer, ignoreGarbage: boolean): ToolResult {
  const cleaned: string = ignoreGarbage
    ? data.toString("latin1").replaceAll(/[^A-Za-z0-9+/=]/g, "")
    : data.toString("latin1").replaceAll(/\s+/g, "");
  if (cleaned.length % 4 === 1 || !/^[A-Za-z0-9+/]*={0,2}$/.test(cleaned)) {
    throw new FsError("Invalid base64 input.", "invalid");
  }
  const decoded: Buffer<ArrayBuffer> = Buffer.from(cleaned, "base64");
  return {
    stdout: decoded,
    exitCode: 0,
    metadata: { encoded: false, bytes: decoded.length },
  };
}
