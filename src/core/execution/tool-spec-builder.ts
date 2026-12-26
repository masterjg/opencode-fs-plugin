import type { Ro } from '../support/readonly/ro.js';
import type { ToolSpec } from '../contracts/tool-spec.js';
import type { ToolSpecDefinition } from './tool-spec-definition.js';

/** Builds a validated tool specification from its definition. */
export interface ToolSpecBuilder {
  readonly build: <I>(definition: Ro<ToolSpecDefinition<I>>) => ToolSpec<I>;
}
