import type { AnyTool } from '../contracts/any-tool.js';

/** Resolves and lists pipeable tools by name. */
export interface PipeCatalog {
  readonly all: () => readonly AnyTool[];
  readonly resolve: (name: string) => AnyTool | undefined;
}
