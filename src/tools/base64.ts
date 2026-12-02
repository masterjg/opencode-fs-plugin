import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TInteger, TOptional, TString } from "@sinclair/typebox";
import { FsError } from "../core/errors.js";
import { collect, inputStream } from "../core/stream.js";
import { textResult, type ToolSpec, type ToolResult } from "../core/types.js";
import type { IO, RunContext } from "../core/types.js";
import { resolveReadTargets, type InputTarget } from "../core/targets.js";

const FIELDS = {
  bool: (description: string): TOptional<TBoolean> => Type.Optional(Type.Boolean({ description })),
  int: (minimum: number, maximum: number, description: string): TOptional<TInteger> => Type.Optional(Type.Integer({ minimum, maximum, description })),
  list: (description: string): TOptional<TArray<TString>> => Type.Optional(Type.Array(Type.String({ minLength: 1 }), { description })),
};

const Schema = Type.Object(
  {
    paths: FIELDS.list("Files to read. Omit to read stdin."),
    decode: FIELDS.bool("Decode base64 instead of encoding (`-d`)."),
    wrap: FIELDS.int(0, 4096, "Encoded line width; 0 disables wrapping. Default: 76."),
    ignoreGarbage: FIELDS.bool("Drop non-base64 characters while decoding (`-i`)."),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;

export const base64Tool: ToolSpec<Input> = {
  name: "base64",
  description:
    "Encode files or stdin as base64, or decode base64 (`-d`, `-i`, `-w`). Decoded bytes may be binary.",
  schema: Schema,
  pipeable: "source",
  mutates: false,
  async run(ctx: RunContext, input: Input, io: IO): Promise<ToolResult> {
    const targets: InputTarget[] = await resolveReadTargets(ctx, input.paths ?? []);
    const data: Buffer = await collect(
      inputStream(targets.map((entry: InputTarget): string => entry.full), io.stdin),
    );

    if (input.decode !== true) return encodeResult(data, input.wrap ?? 76);
    return decodeResult(data, input.ignoreGarbage === true);
  },
};

/**
 * Encodes one buffer at the requested line width.
 *
 * @param data - Input bytes.
 * @param wrap - Encoded line width; 0 disables wrapping.
 * @returns Encoded result.
 */
function encodeResult(data: Buffer, wrap: number): ToolResult {
  const encoded: string = data.toString("base64");
  const body: string = wrap > 0
    ? encoded.replace(new RegExp(`.{1,${String(wrap)}}`, "g"), "$&\n")
    : `${encoded}\n`;
  return textResult(body, { encoded: true, bytes: data.length });
}

/**
 * Decodes one buffer and validates the base64 alphabet.
 *
 * @param data - Input bytes.
 * @param ignoreGarbage - Whether non-base64 characters are dropped.
 * @returns Decoded result.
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
