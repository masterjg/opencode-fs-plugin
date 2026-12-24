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
import { mk } from '../core/marker.js';
import { nlTool } from './nl.js';
import { odTool } from './od.js';
import { pasteTool } from './paste.js';
import { revTool } from './rev.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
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
export type StageInput = StageSchemaInput;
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
type StageSchemaSpec = `
args:r(u)?
tool:s
`;
type StageSchemaInput = SchemaInput<StageSchemaSpec>;
export const REGISTRY: ReadonlyMap<string, Ro<AnyTool>> = new Map(
  [
    base64Tool,
    catTool,
    commandTool,
    cpioTool,
    mk(curlTool, /m18x/u),
    cutTool,
    mk(ddTool, /m1di/u),
    foldTool,
    mk(grepTool, /m1ek/u),
    gunzipTool,
    gzipTool,
    hashTool,
    headTool,
    mk(nlTool, /mf9/u),
    odTool,
    pasteTool,
    revTool,
    sedTool,
    mk(shufTool, /m1e3/u),
    mk(sortTool, /m1f1/u),
    stringsTool,
    tacTool,
    tailTool,
    tarTool,
    mk(teeTool, /mkd/u),
    trTool,
    uniqTool,
    wcTool,
    zipTool,
  ].map((tool: Ro<AnyTool>): [string, Ro<AnyTool>] => [tool.name, tool]),
);
