import type { Ro } from './readonly.js';
import type { ToolSpec } from './types.js';
import type { TSchema } from '@sinclair/typebox';

type PipeMode = ToolSpec<never>['pipeable'];
type Run<I> = ToolSpec<I>['run'];

/** Builds a tool specification from its metadata, schema, and run callback. */
type ToolBuilder = <I>(
  name: string,
  description: string,
  call: readonly [Ro<TSchema>, Run<I>],
) => ToolSpec<I>;

const makeToolBuilder = function makeToolBuilder(
  mutates: boolean,
  pipeable: PipeMode,
): ToolBuilder {
  /** Builds one tool with fixed mutation and pipe metadata. */
  const buildTool = function buildTool<I>(
    name: string,
    description: string,
    call: readonly [Ro<TSchema>, Run<I>],
  ): ToolSpec<I> {
    const [schema, run]: readonly [Ro<TSchema>, Run<I>] = call;
    return {
      description,
      mutates,
      name,
      pipeable,
      run,
      schema,
    };
  };
  return buildTool;
};

/** Read-only tool that is not a pipe stage. */
export const readOnlyTool: ToolBuilder = makeToolBuilder(false, false);

/** Read-only pipe source. */
export const sourceTool: ToolBuilder = makeToolBuilder(false, 'source');

/** Read-only pipe filter. */
export const filterTool: ToolBuilder = makeToolBuilder(false, 'filter');

/** Read-only pipe sink. */
export const sinkTool: ToolBuilder = makeToolBuilder(false, 'sink');

/** Mutating tool that is not a pipe stage. */
export const mutatingTool: ToolBuilder = makeToolBuilder(true, false);

/** Mutating pipe source. */
export const mutatingSourceTool: ToolBuilder = makeToolBuilder(true, 'source');

/** Mutating pipe filter. */
export const mutatingFilterTool: ToolBuilder = makeToolBuilder(true, 'filter');

/** Mutating pipe sink. */
export const mutatingSinkTool: ToolBuilder = makeToolBuilder(true, 'sink');
