import type { AnyTool } from '@/core/contracts/any-tool.js';
import type { PipeCatalog } from '@/core/execution/pipe-catalog.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Resolves a pipe stage tool name through the pipe catalog. */
export interface PipeStageResolver {
  readonly resolve: (catalog: Ro<PipeCatalog>, name: string) => Ro<AnyTool>;
}
