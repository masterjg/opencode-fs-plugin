/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { Type, type Static } from "@sinclair/typebox";
import { FsError } from "../core/errors.js";
import {
  outputBoundary,
  resolveOutputTarget,
  throwIfAborted,
  writeOutput,
} from "../core/safe-output.js";
import { parseSchema } from "../core/schema.js";
import { textResult, type ToolSpec, type ToolResult } from "../core/types.js";
import { base64Tool } from "./base64.js";
import { catTool } from "./cat.js";
import { commandTool } from "./command.js";
import { cpioTool } from "./cpio.js";
import { curlTool } from "./curl.js";
import { cutTool } from "./cut.js";
import { ddTool } from "./dd.js";
import { foldTool } from "./fold.js";
import { grepTool } from "./grep.js";
import { gunzipTool, gzipTool } from "./gzip.js";
import { hashTool } from "./hash.js";
import { headTool } from "./head.js";
import { nlTool } from "./nl.js";
import { odTool } from "./od.js";
import { pasteTool } from "./paste.js";
import { revTool } from "./rev.js";
import { sedTool } from "./sed.js";
import { shufTool } from "./shuf.js";
import { sortTool } from "./sort.js";
import { stringsTool } from "./strings.js";
import { tacTool } from "./tac.js";
import { tailTool } from "./tail.js";
import { tarTool } from "./tar.js";
import { teeTool } from "./tee.js";
import { trTool } from "./tr.js";
import { uniqTool } from "./uniq.js";
import { wcTool } from "./wc.js";
import { zipTool } from "./zip.js";

const Stage = Type.Object(
  {
    tool: Type.String({ minLength: 1, description: "Pipe stage tool name, e.g. cat, grep, sort." }),
    args: Type.Optional(Type.Record(Type.String(), Type.Unknown())),
  },
  { additionalProperties: false },
);

const Schema = Type.Object(
  {
    stages: Type.Array(Stage, { minItems: 1, maxItems: 50 }),
    input: Type.Optional(Type.String({ description: "Initial stdin text when the first stage reads from stdin." })),
    output: Type.Optional(Type.String({ description: "Write final stdout to this file, like `> file`." })),
    append: Type.Optional(Type.Boolean({ description: "Append to output instead of overwriting, like `>> file`." })),
  },
  { additionalProperties: false },
);

type Input = Static<typeof Schema>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the registry stores tools with different input types
type AnyTool = ToolSpec<any>;

const REGISTRY: ReadonlyMap<string, AnyTool> = new Map(
  [
    base64Tool, catTool, commandTool, cpioTool, curlTool, cutTool,
    ddTool, foldTool, grepTool, gunzipTool, gzipTool, hashTool,
    headTool, nlTool, odTool, pasteTool, revTool, sedTool,
    shufTool, sortTool, stringsTool, tacTool, tailTool, tarTool,
    teeTool, trTool, uniqTool, wcTool, zipTool,
  ].map((tool) => [tool.name, tool]),
);

export const pipeTool: ToolSpec<Input> = {
  name: "pipe",
  description:
    "Compose fs tools into a Linux-style pipeline. Stages run sequentially; stdin/stdout are buffers; " +
    "only pipeable tools are allowed. `output` and `append` act as a final tee.",
  schema: Schema,
  pipeable: false,
  mutates: true,
  async run(ctx, input) {
    let data: Buffer | undefined = input.input === undefined ? undefined : Buffer.from(input.input, "utf8");
    const stages: Array<{ tool: string; bytesIn: number; bytesOut: number; exitCode: number }> = [];

    for (let index = 0; index < input.stages.length; index++) {
      throwIfAborted(ctx.signal);
      const stage = input.stages[index] as Static<typeof Stage>;
      const tool = REGISTRY.get(stage.tool);
      if (tool === undefined) {
        throw new FsError(`Unknown pipe stage: ${stage.tool}`, "unsupported");
      }
      /* v8 ignore next */
      if (index > 0 && data === undefined && tool.pipeable !== "source") {
        throw new FsError(`Pipe stage "${stage.tool}" has no input.`, "invalid");
      }
      const parsed = parseSchema(tool.schema, stage.args ?? {}, `${stage.tool} arguments`);
      const gate = ctx.permissionFor(`fs_${tool.name}`);
      const result = await tool.run(
        { ...ctx, permission: gate },
        parsed,
        { ...(data === undefined ? {} : { stdin: fromBuffer(data) }), piped: true },
      ) as ToolResult;
      const stdout = Buffer.isBuffer(result.stdout) ? result.stdout : Buffer.alloc(0);
      stages.push({
        tool: stage.tool,
        /* v8 ignore next */
        bytesIn: data?.length ?? 0,
        bytesOut: stdout.length,
        /* v8 ignore next */
        exitCode: result.exitCode ?? 0,
      });
      data = stdout;
    }

    // A stage always yields a Buffer; non-Buffer output was normalized to an
    // empty Buffer in the stage loop above.
    const stdout = data as Buffer;
    if (input.output !== undefined) {
      const target = await resolveOutputTarget(ctx.sandbox, input.output);
      const gate = ctx.permissionFor("fs_tee");
      await gate.assert([{ target, boundary: outputBoundary(target.full) }]);
      await writeOutput(target.full, stdout, input.append === true, 0o666, ctx.signal);
    }

    return textResult(stdout.toString("utf8"), { stages, output: input.output ?? null });
  },
};

async function* fromBuffer(data: Buffer): AsyncGenerator<Buffer> {
  yield data;
}
