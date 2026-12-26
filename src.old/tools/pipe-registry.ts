import { gunzipTool, gzipTool } from './gzip.js';
import { base64Tool } from './base64.js';
import { catTool } from './cat.js';
import { commandTool } from './command.js';
import { cpioTool } from './cpio.js';
import { curlTool } from './curl.js';
import { cutTool } from './cut.js';
import { ddTool } from './dd.js';
import { foldTool } from './fold.js';
import { grepTool } from './grep.js';
import { hashTool } from './hash.js';
import { headTool } from './head.js';
import { nlTool } from './nl.js';
import { odTool } from './od.js';
import { pasteTool } from './paste.js';
import { revTool } from './rev.js';
import type { Ro } from '../core/readonly.js';
import { sedTool } from './sed.js';
import { shufTool } from './shuf.js';
import { sortTool } from './sort.js';
import { stringsTool } from './strings.js';
import { tacTool } from './tac.js';
import { tailTool } from './tail.js';
import { tarTool } from './tar.js';
import { teeTool } from './tee.js';
import type { ToolSpec } from '../core/types.js';
import { trTool } from './tr.js';
import { uniqTool } from './uniq.js';
import { wcTool } from './wc.js';
import { zipTool } from './zip.js';

export type AnyTool = ToolSpec<never>;

/** Input accepted by one pipe stage. */
export interface StageInput { args?: Record<string, unknown>; tool: string }
type StageSummary = { bytesIn: number; bytesOut: number }
  & { exitCode: number; tool: string };
export interface StageOutcome {
  stdout: Buffer;
  summary: StageSummary;
}
export interface PipelineState {
  readonly data: Buffer | undefined;
  readonly stages: readonly StageSummary[];
}
export const REGISTRY: ReadonlyMap<string, Ro<AnyTool>> = new Map(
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
  ].map((tool: Ro<AnyTool>): [string, Ro<AnyTool>] => [tool.name, tool]),
);
