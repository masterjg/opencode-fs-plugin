import { gunzipTool, gzipTool } from './gzip.js';
import {
  NUMBER_50,
  ONE,
  ZERO,
} from '../core/numbers.js';
import {
  outputBoundary,
  resolveOutputTarget,
  throwIfAborted,
  writeOutput,
} from '../core/safe-output.js';
import {
  type RunContext,
  textResult,
  type ToolResult,
  type ToolSpec,
} from '../core/types.js';
import type {
  Static,
  TArray,
  TBoolean,
  TObject,
  TOptional,
  TRecord,
  TString,
  TUnknown,
} from '@sinclair/typebox';
import assert from 'node:assert/strict';
import { base64Tool } from './base64.js';
import { catTool } from './cat.js';
import { commandTool } from './command.js';
import { cpioTool } from './cpio.js';
import { curlTool } from './curl.js';
import { cutTool } from './cut.js';
import { ddTool } from './dd.js';
import type { DeepReadonly } from '../core/readonly.js';
import { foldTool } from './fold.js';
import { FsError } from '../core/errors.js';
import { grepTool } from './grep.js';
import { hashTool } from './hash.js';
import { headTool } from './head.js';
import { nlTool } from './nl.js';
import { NO_VALUE } from '../core/absent.js';
import { OCTAL_666 } from '../core/numbers-base.js';
import { odTool } from './od.js';
import { parseSchema } from '../core/schema.js';
import { pasteTool } from './paste.js';
import type { PermissionGate } from '../core/permissions.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import { revTool } from './rev.js';
import { sedTool } from './sed.js';
import { shufTool } from './shuf.js';
import { singleChunk } from '../core/stream.js';
import { sortTool } from './sort.js';
import { stringsTool } from './strings.js';
import { tacTool } from './tac.js';
import { tailTool } from './tail.js';
import { tarTool } from './tar.js';
import { teeTool } from './tee.js';
import { trTool } from './tr.js';
import { typebox } from '../core/typebox.js';
import { uniqTool } from './uniq.js';
import { wcTool } from './wc.js';
import { zipTool } from './zip.js';
const stageSchema: TObject<{ args: TOptional<TRecord<TString, TUnknown>>; tool: TString }> = typebox.object(
  {
    args: typebox.optional(typebox.record(typebox.string(), typebox.unknown())),
    tool: typebox.string({ description: 'Pipe stage tool name, e.g. cat, grep, sort.', minLength: ONE }),
  },
  { additionalProperties: false },
);
const inputSchema: TObject<{
  append: TOptional<TBoolean>;
  input: TOptional<TString>;
  output: TOptional<TString>;
  stages: TArray<TObject<{ args: TOptional<TRecord<TString, TUnknown>>; tool: TString }>>;
}> = typebox.object(
  {
    append: typebox.optional(
      typebox.boolean({ description: 'Append to output instead of overwriting, like `>> file`.' }),
    ),
    input: typebox.optional(
      typebox.string({ description: 'Initial stdin text when the first stage reads from stdin.' }),
    ),
    output: typebox.optional(typebox.string({ description: 'Write final stdout to this file, like `> file`.' })),
    stages: typebox.array(stageSchema, { maxItems: NUMBER_50, minItems: ONE }),
  },
  { additionalProperties: false },
);
type AnyTool = ToolSpec<never>;
interface StageSummary {
  bytesIn: number;
  bytesOut: number;
  exitCode: number;
  tool: string;
}
interface StageOutcome {
  stdout: Buffer;
  summary: StageSummary;
}
interface PipelineState {
  readonly data: Buffer | undefined;
  readonly stages: readonly StageSummary[];
}
const REGISTRY: ReadonlyMap<string, DeepReadonly<AnyTool>> = new Map(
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
  ].map((tool: DeepReadonly<AnyTool>): [string, DeepReadonly<AnyTool>] => [tool.name, tool]),
);

/** Parse the stage arguments and run the tool. @param ctx - Context whose permission gate is replaced. @param stage - Raw stage fields from the pipe call. @param tool - Registered tool implementation. @param data - Piped stdin for this stage. @returns The tool's result. */
const runTool = async (
  ctx: DeepReadonly<RunContext>,
  stage: DeepReadonly<Static<typeof stageSchema>>,
  tool: DeepReadonly<AnyTool>,
  data: DeepReadonly<Buffer | undefined>,
): Promise<ToolResult> => {
  const parsed: never = parseSchema<never>(
    tool.schema,
    stage.args ?? {},
    `${stage.tool} arguments`,
  );
  const gate: DeepReadonly<PermissionGate> = ctx.permissionFor(`fs_${tool.name}`);
  const stdin: { stdin?: AsyncIterable<Buffer> } = typeof data === 'undefined' ? {} : { stdin: singleChunk(data) };
  return await tool.run(
    { ...ctx, permission: gate },
    parsed,
    { ...stdin, piped: true },
  );
};

/** Summarize one completed stage. @param name - Stage tool name. @param data - Input bytes of this stage. @param result - Stage result. @returns Stage stdout and summary. */
const normalizedStdout = function normalizedStdout(stdout: unknown): Buffer {
  return Buffer.isBuffer(stdout) ? stdout : Buffer.alloc(ZERO);
};

const stageOutcome = function stageOutcome(
  name: string,
  data: DeepReadonly<Buffer | undefined>,
  result: DeepReadonly<ToolResult>,
): StageOutcome {
  const stdout: Buffer = normalizedStdout(result.stdout);
  return {
    stdout,
    summary: {
      bytesIn: data?.length ?? ZERO,
      bytesOut: stdout.length,
      exitCode: result.exitCode ?? ZERO,
      tool: name,
    },
  };
};

/** Run one pipe stage and report its outcome. @param ctx - Shared run context for the stage. @param stage - Requested tool name and arguments. @param data - Bytes produced by the previous stage. @returns The stage's stdout and summary. */
const runStage = async function runStage(
  ctx: DeepReadonly<RunContext>,
  stage: DeepReadonly<Static<typeof stageSchema>>,
  data: DeepReadonly<Buffer | undefined>,
): Promise<StageOutcome> {
  throwIfAborted(ctx.signal);
  const tool: DeepReadonly<AnyTool> | undefined = REGISTRY.get(stage.tool);
  if (typeof tool === 'undefined') {
    throw new FsError(`Unknown pipe stage: ${stage.tool}`, 'unsupported');
  }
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
};

/** Runs the remaining pipeline stages recursively. @param ctx - Shared run context for the stages. @param stages - Requested stage definitions. @param index - Next stage index. @param state - Data and summaries accumulated so far. @returns Final pipeline state. */
const runStages = async function runStages(
  ctx: DeepReadonly<RunContext>,
  stages: DeepReadonly<readonly Static<typeof stageSchema>[]>,
  index: number,
  state: DeepReadonly<PipelineState>,
): Promise<PipelineState> {
  const stage: DeepReadonly<Static<typeof stageSchema>> | undefined = stages[index];
  if (typeof stage === 'undefined') {
    return state;
  }
  const outcome: StageOutcome = await runStage(
    ctx,
    stage,
    state.data,
  );
  return await runStages(ctx, stages, index + ONE, {
    data: outcome.stdout,
    stages: [...state.stages, outcome.summary],
  });
};

/** Write the pipeline result through the final tee. @param ctx - Context supplying the sandbox and output gate. @param output - Caller-supplied tee path. @param stdout - Complete pipeline output. @param append - True for `>>` semantics. @returns Resolves after the tee write. */
const writeFinal = async (
  ctx: DeepReadonly<RunContext>,
  output: string,
  stdout: DeepReadonly<Buffer>,
  append: boolean,
): Promise<void> => {
  const target: ResolvedTarget = await resolveOutputTarget(ctx.sandbox, output);
  const gate: DeepReadonly<PermissionGate> = ctx.permissionFor('fs_tee');
  await gate.assert([{ boundary: outputBoundary(target.full), target }]);
  await writeOutput(target.full, stdout, {
    append,
    mode: OCTAL_666,
    signal: ctx.signal,
  });
};
export const pipeTool: ToolSpec<Static<typeof inputSchema>> = {
  description:
    'Compose fs tools into a Linux-style pipeline. Stages run sequentially; stdin/stdout are buffers; only pipeable tools are allowed. `output` and `append` act as a final tee.',
  mutates: true,
  name: 'pipe',
  pipeable: false,
  async run(
    ctx: DeepReadonly<RunContext>,
    input: DeepReadonly<{
      append?: boolean;
      input?: string;
      output?: string;
      stages: { args?: Record<string, unknown>; tool: string }[];
    }>,
  ): Promise<ToolResult> {
    const initialData: Buffer | undefined
      = typeof input.input === 'undefined' ? NO_VALUE : Buffer.from(input.input, 'utf8');
    const state: PipelineState = await runStages(
      ctx,
      input.stages,
      ZERO,
      { data: initialData, stages: [] },
    );

    /*
     * A stage always yields a Buffer; a non-Buffer result is normalized to an
     * Empty Buffer so the pipeline still reports an empty output.
     */
    assert(typeof state.data !== 'undefined');
    const stdout: Buffer = state.data;
    if (typeof input.output !== 'undefined') {
      await writeFinal(
        ctx,
        input.output,
        stdout,
        input.append ?? false,
      );
    }
    return textResult(stdout.toString('utf8'), { output: input.output ?? null, stages: [...state.stages] });
  },
  schema: inputSchema,
};
