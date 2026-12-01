/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { Type, type Static } from "@sinclair/typebox";
import type { TArray, TBoolean, TObject, TOptional, TRecord, TString, TUnknown } from "@sinclair/typebox";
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
import type { RunContext } from "../core/types.js";
import type { PermissionGate } from "../core/permissions.js";
import type { ResolvedTarget } from "../core/sandbox.js";

const Stage: TObject<{ tool: TString; args: TOptional<TRecord<TString, TUnknown>>; }> = Type.Object(
  {
    tool: Type.String({ minLength: 1, description: "Pipe stage tool name, e.g. cat, grep, sort." }),
    args: Type.Optional(Type.Record(Type.String(), Type.Unknown())),
  },
  { additionalProperties: false },
);

const Schema: TObject<{ stages: TArray<TObject<{ tool: TString; args: TOptional<TRecord<TString, TUnknown>>; }>>; input: TOptional<TString>; output: TOptional<TString>; append: TOptional<TBoolean>; }> = Type.Object(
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
    base64Tool,
    catTool,
    commandTool,
    cpioTool,
    curlTool,
    cutTool,
    ddTool,
    foldTool,
    grepTool,
    gunzipTool,
    gzipTool,
    hashTool,
    headTool,
    nlTool,
    odTool,
    pasteTool,
    revTool,
    sedTool,
    shufTool,
    sortTool,
    stringsTool,
    tacTool,
    tailTool,
    tarTool,
    teeTool,
    trTool,
    uniqTool,
    wcTool,
    zipTool,
  ].map((tool: ToolSpec<{ paths?: string[]; decode?: boolean; wrap?: number; ignoreGarbage?: boolean; }> | ToolSpec<{ number?: boolean; paths?: string[]; path?: string; numberNonBlank?: boolean; squeezeBlank?: boolean; showEnds?: boolean; showTabs?: boolean; showNonPrinting?: boolean; }> | ToolSpec<{ timeoutMs?: number; args?: string[]; cwd?: string; stdin?: string; envVars?: { [x: string]: unknown; }; command: string; }> | ToolSpec<{ directory?: string; input?: string; paths?: string[]; members?: string[]; member?: string; verbose?: boolean; archive: string; mode: "list" | "create" | "extract"; }> | ToolSpec<{ output?: string; checksum?: string; timeoutMs?: number; method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD"; headers?: { [x: string]: string; }; body?: string; json?: unknown; maxBytes?: number; failOnError?: boolean; followRedirects?: boolean; maxRedirects?: number; url: string; }> | ToolSpec<{ paths?: string[]; outputDelimiter?: string; bytes?: string; fields?: string; characters?: string; delimiter?: string; complement?: boolean; onlyDelimited?: boolean; }> | ToolSpec<{ input?: string; output?: string; status?: boolean; blockSize?: number; count?: number; skip?: number; seek?: number; }> | ToolSpec<{ paths?: string[]; width?: number; spaces?: boolean; }> | ToolSpec<{ fixed?: boolean; recursive?: boolean; paths?: string[]; path?: string; count?: boolean; ignoreCase?: boolean; exclude?: string[]; context?: number; include?: string[]; invert?: boolean; lineNumbers?: boolean; withFilename?: boolean; noFilename?: boolean; filesWithMatches?: boolean; filesWithoutMatch?: boolean; onlyMatching?: boolean; word?: boolean; line?: boolean; extended?: boolean; before?: number; after?: number; maxCount?: number; limit?: number; noMessages?: boolean; pattern: string; }> | ToolSpec<{ force?: boolean; paths?: string[]; stdout?: boolean; keep?: boolean; level?: number; }> | ToolSpec<{ force?: boolean; paths?: string[]; stdout?: boolean; keep?: boolean; suffix?: string; }> | ToolSpec<{ paths?: string[]; path?: string; algorithm?: "sha256" | "md5" | "sha1" | "sha512"; files?: string[]; tag?: boolean; }> | ToolSpec<{ paths?: string[]; verbose?: boolean; lines?: number; bytes?: number; skip?: number; quiet?: boolean; }> | ToolSpec<{ paths?: string[]; all?: boolean; width?: number; start?: number; separator?: string; }> | ToolSpec<{ length?: number; paths?: string[]; width?: number; offset?: number; }> | ToolSpec<{ paths?: string[]; delimiters?: string; serial?: boolean; }> | ToolSpec<{ paths?: string[]; path?: string; quiet?: boolean; script?: string; expression?: string; expressions?: string[]; inPlace?: boolean; extendedRegexp?: boolean; }> | ToolSpec<{ paths?: string[]; headCount?: number; zeroTerminated?: boolean; }> | ToolSpec<{ reverse?: boolean; keys?: string[]; paths?: string[]; ignoreCase?: boolean; separator?: string; zeroTerminated?: boolean; numeric?: boolean; generalNumeric?: boolean; humanNumeric?: boolean; version?: boolean; unique?: boolean; dictionary?: boolean; ignoreNonPrinting?: boolean; ignoreLeadingBlanks?: boolean; stable?: boolean; check?: boolean; checkQuiet?: boolean; field?: number; }> | ToolSpec<{ minLength?: number; paths?: string[]; }> | ToolSpec<{ timeoutMs?: number; paths?: string[]; verbose?: boolean; lines?: number; maxBytes?: number; bytes?: number; follow?: boolean; quiet?: boolean; fromStart?: boolean; intervalMs?: number; }> | ToolSpec<{ directory?: string; input?: string; paths?: string[]; member?: string; verbose?: boolean; exclude?: string[]; gzip?: boolean; stripComponents?: number; archive: string; mode: "list" | "create" | "extract"; }> | ToolSpec<{ content?: string; paths?: string[]; path?: string; append?: boolean; }> | ToolSpec<{ paths?: string[]; complement?: boolean; delete?: boolean; set2?: string; squeeze?: boolean; set1: string; }> | ToolSpec<{ paths?: string[]; count?: boolean; ignoreCase?: boolean; repeated?: boolean; uniqueOnly?: boolean; skipFields?: number; skipChars?: number; }> | ToolSpec<{ paths?: string[]; lines?: boolean; bytes?: boolean; words?: boolean; chars?: boolean; maxLineLength?: boolean; }> | ToolSpec<{ input?: string; paths?: string[]; member?: string; level?: number; archive: string; }>) : [string, ToolSpec<{ paths?: string[]; decode?: boolean; wrap?: number; ignoreGarbage?: boolean; }> | ToolSpec<{ number?: boolean; paths?: string[]; path?: string; numberNonBlank?: boolean; squeezeBlank?: boolean; showEnds?: boolean; showTabs?: boolean; showNonPrinting?: boolean; }> | ToolSpec<{ timeoutMs?: number; args?: string[]; cwd?: string; stdin?: string; envVars?: { [x: string]: unknown; }; command: string; }> | ToolSpec<{ directory?: string; input?: string; paths?: string[]; members?: string[]; member?: string; verbose?: boolean; archive: string; mode: "list" | "create" | "extract"; }> | ToolSpec<{ output?: string; checksum?: string; timeoutMs?: number; method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD"; headers?: { [x: string]: string; }; body?: string; json?: unknown; maxBytes?: number; failOnError?: boolean; followRedirects?: boolean; maxRedirects?: number; url: string; }> | ToolSpec<{ paths?: string[]; outputDelimiter?: string; bytes?: string; fields?: string; characters?: string; delimiter?: string; complement?: boolean; onlyDelimited?: boolean; }> | ToolSpec<{ input?: string; output?: string; status?: boolean; blockSize?: number; count?: number; skip?: number; seek?: number; }> | ToolSpec<{ paths?: string[]; width?: number; spaces?: boolean; }> | ToolSpec<{ fixed?: boolean; recursive?: boolean; paths?: string[]; path?: string; count?: boolean; ignoreCase?: boolean; exclude?: string[]; context?: number; include?: string[]; invert?: boolean; lineNumbers?: boolean; withFilename?: boolean; noFilename?: boolean; filesWithMatches?: boolean; filesWithoutMatch?: boolean; onlyMatching?: boolean; word?: boolean; line?: boolean; extended?: boolean; before?: number; after?: number; maxCount?: number; limit?: number; noMessages?: boolean; pattern: string; }> | ToolSpec<{ force?: boolean; paths?: string[]; stdout?: boolean; keep?: boolean; level?: number; }> | ToolSpec<{ force?: boolean; paths?: string[]; stdout?: boolean; keep?: boolean; suffix?: string; }> | ToolSpec<{ paths?: string[]; path?: string; algorithm?: "sha256" | "md5" | "sha1" | "sha512"; files?: string[]; tag?: boolean; }> | ToolSpec<{ paths?: string[]; verbose?: boolean; lines?: number; bytes?: number; skip?: number; quiet?: boolean; }> | ToolSpec<{ paths?: string[]; all?: boolean; width?: number; start?: number; separator?: string; }> | ToolSpec<{ length?: number; paths?: string[]; width?: number; offset?: number; }> | ToolSpec<{ paths?: string[]; delimiters?: string; serial?: boolean; }> | ToolSpec<{ paths?: string[]; path?: string; quiet?: boolean; script?: string; expression?: string; expressions?: string[]; inPlace?: boolean; extendedRegexp?: boolean; }> | ToolSpec<{ paths?: string[]; headCount?: number; zeroTerminated?: boolean; }> | ToolSpec<{ reverse?: boolean; keys?: string[]; paths?: string[]; ignoreCase?: boolean; separator?: string; zeroTerminated?: boolean; numeric?: boolean; generalNumeric?: boolean; humanNumeric?: boolean; version?: boolean; unique?: boolean; dictionary?: boolean; ignoreNonPrinting?: boolean; ignoreLeadingBlanks?: boolean; stable?: boolean; check?: boolean; checkQuiet?: boolean; field?: number; }> | ToolSpec<{ minLength?: number; paths?: string[]; }> | ToolSpec<{ timeoutMs?: number; paths?: string[]; verbose?: boolean; lines?: number; maxBytes?: number; bytes?: number; follow?: boolean; quiet?: boolean; fromStart?: boolean; intervalMs?: number; }> | ToolSpec<{ directory?: string; input?: string; paths?: string[]; member?: string; verbose?: boolean; exclude?: string[]; gzip?: boolean; stripComponents?: number; archive: string; mode: "list" | "create" | "extract"; }> | ToolSpec<{ content?: string; paths?: string[]; path?: string; append?: boolean; }> | ToolSpec<{ paths?: string[]; complement?: boolean; delete?: boolean; set2?: string; squeeze?: boolean; set1: string; }> | ToolSpec<{ paths?: string[]; count?: boolean; ignoreCase?: boolean; repeated?: boolean; uniqueOnly?: boolean; skipFields?: number; skipChars?: number; }> | ToolSpec<{ paths?: string[]; lines?: boolean; bytes?: boolean; words?: boolean; chars?: boolean; maxLineLength?: boolean; }> | ToolSpec<{ input?: string; paths?: string[]; member?: string; level?: number; archive: string; }>] => [tool.name, tool]),
);

export const pipeTool: ToolSpec<Input> = {
  name: "pipe",
  description:
    "Compose fs tools into a Linux-style pipeline. Stages run sequentially; stdin/stdout are buffers; " +
    "only pipeable tools are allowed. `output` and `append` act as a final tee.",
  schema: Schema,
  pipeable: false,
  mutates: true,
  async run(ctx: RunContext, input: { input?: string; output?: string; append?: boolean; stages: { args?: { [x: string]: unknown; }; tool: string; }[]; }): Promise<ToolResult> {
    let data: Buffer | undefined = input.input === undefined ? undefined : Buffer.from(input.input, "utf8");
    const stages: StageSummary[] = [];
    for (let index: number = 0; index < input.stages.length; index++) {
      const stage: Static<typeof Stage> = input.stages[index] as Static<typeof Stage>;
      const outcome: StageOutcome = await runStage(
        ctx,
        stage,
        index,
        data,
      );
      stages.push(outcome.summary);
      data = outcome.stdout;
    }

    // A stage always yields a Buffer; non-Buffer output was normalized to an
    // empty Buffer in the stage loop above.
    const stdout: Buffer<ArrayBufferLike> = data as Buffer;
    if (input.output !== undefined) {
      await writeFinal(
        ctx,
        input.output,
        stdout,
        input.append === true,
      );
    }

    return textResult(stdout.toString("utf8"), { stages, output: input.output ?? null });
  },
};

interface StageSummary {
  tool: string;
  bytesIn: number;
  bytesOut: number;
  exitCode: number;
}

interface StageOutcome {
  stdout: Buffer<ArrayBufferLike>;
  summary: StageSummary;
}

/**
 * Run one pipe stage and report its outcome.
 *
 * @param {RunContext} ctx - Run context.
 * @param {Static<typeof Stage>} stage - Stage definition.
 * @param {number} index - Stage index.
 * @param {Buffer | undefined} data - Input bytes of this stage.
 * @returns {Promise<StageOutcome>} Stage stdout and summary.
 */
async function runStage(
  ctx: RunContext,
  stage: Static<typeof Stage>,
  index: number,
  data: Buffer | undefined,
): Promise<StageOutcome> {
  throwIfAborted(ctx.signal);
  const tool: AnyTool | undefined = REGISTRY.get(stage.tool);
  if (tool === undefined) {
    throw new FsError(`Unknown pipe stage: ${stage.tool}`, "unsupported");
  }
  assertHasInput(
    index,
    data,
    tool,
  );
  const result: ToolResult = await runTool(
    ctx,
    stage,
    tool,
    data,
  );
  return stageOutcome(
    stage.tool,
    data,
    result,
  );
}

/**
 * Reject a filtering stage that has no input.
 *
 * @param {number} index - Stage index.
 * @param {Buffer | undefined} data - Input bytes of this stage.
 * @param {AnyTool} tool - Stage tool.
 * @returns {void}
 */
function assertHasInput(index: number, data: Buffer | undefined, tool: AnyTool): void {
  /* v8 ignore next */
  if (index > 0 && data === undefined && tool.pipeable !== "source") {
    throw new FsError(`Pipe stage "${tool.name}" has no input.`, "invalid");
  }
}

/**
 * Parse the stage arguments and run the tool.
 *
 * @param {RunContext} ctx - Run context.
 * @param {Static<typeof Stage>} stage - Stage definition.
 * @param {AnyTool} tool - Stage tool.
 * @param {Buffer | undefined} data - Input bytes of this stage.
 * @returns {Promise<ToolResult>} Stage result.
 */
async function runTool(
  ctx: RunContext,
  stage: Static<typeof Stage>,
  tool: AnyTool,
  data: Buffer | undefined,
): Promise<ToolResult> {
  const parsed: unknown = parseSchema(
    tool.schema,
    stage.args ?? {},
    `${stage.tool} arguments`,
  );
  const gate: PermissionGate = ctx.permissionFor(`fs_${tool.name}`);
  const stdin: { stdin?: AsyncIterable<Buffer> } = data === undefined ? {} : { stdin: fromBuffer(data) };
  return await tool.run(
    { ...ctx, permission: gate },
    parsed,
    { ...stdin, piped: true },
  ) as ToolResult;
}

/**
 * Summarize one completed stage.
 *
 * @param {string} name - Stage tool name.
 * @param {Buffer | undefined} data - Input bytes of this stage.
 * @param {ToolResult} result - Stage result.
 * @returns {StageOutcome} Stage stdout and summary.
 */
function stageOutcome(name: string, data: Buffer | undefined, result: ToolResult): StageOutcome {
  const stdout: Buffer<ArrayBufferLike> = Buffer.isBuffer(result.stdout) ? result.stdout : Buffer.alloc(0);
  return {
    stdout,
    summary: {
      tool: name,
      /* v8 ignore next */
      bytesIn: data?.length ?? 0,
      bytesOut: stdout.length,
      /* v8 ignore next */
      exitCode: result.exitCode ?? 0,
    },
  };
}

/**
 * Write the pipeline result through the final tee.
 *
 * @param {RunContext} ctx - Run context.
 * @param {string} output - Requested output path.
 * @param {Buffer} stdout - Final pipeline bytes.
 * @param {boolean} append - Whether to append instead of overwriting.
 * @returns {Promise<void>} Resolves once the output is written.
 */
async function writeFinal(
  ctx: RunContext,
  output: string,
  stdout: Buffer,
  append: boolean,
): Promise<void> {
  const target: ResolvedTarget = await resolveOutputTarget(ctx.sandbox, output);
  const gate: PermissionGate = ctx.permissionFor("fs_tee");
  await gate.assert([{ target, boundary: outputBoundary(target.full) }]);
  await writeOutput(
    target.full,
    stdout,
    append,
    0o666,
    ctx.signal,
  );
}

async function* fromBuffer(data: Buffer): AsyncGenerator<Buffer> {
  yield data;
}
