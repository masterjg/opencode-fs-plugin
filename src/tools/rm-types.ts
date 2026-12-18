import type { BigIntStats, Stats } from "node:fs";
import type { ResolvedTarget } from "../core/sandbox.js";
import type { RunContext } from "../core/types.js";

/** One per-path action with its position. */
export type PathAction = (requested: string, index: number) => Promise<void>;
interface RemovalOptions { dir?: ((boolean)); force?: ((boolean)); recursive?: ((boolean)); verbose?: ((boolean)); }
export interface RemovalReport {
  removed: ((string[]));
  warnings: ((string[]));
}
export interface RemovalOutcome {
  readonly removed: ((string[]));
  readonly warnings: ((string[]));
}
export interface RemovalRequest<Options extends { verbose?: ((boolean)) } = RemovalOptions> {
  ctx: ((RunContext));
  input: ((Options));
  requested: ((string));
}
export interface RemovalTask<Options extends { verbose?: ((boolean)) } = RemovalOptions> extends RemovalRequest<Options> {
  stats: ((Stats | BigIntStats));
  target: ((ResolvedTarget));
}
export interface RmdirOptions { ignoreNonEmpty?: ((boolean)); parents?: ((boolean)); verbose?: ((boolean)); }
