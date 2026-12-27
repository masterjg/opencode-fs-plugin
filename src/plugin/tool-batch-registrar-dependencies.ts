import type { InvocationServices } from '../core/execution/invocation-services.js';
import type { Ro } from '../core/support/readonly/ro.js';
import type { ToolCatalog } from '../core/contracts/tool-catalog.js';

/** Collaborators required by the full catalog registration step. */
export interface ToolBatchRegistrarDependencies extends InvocationServices {
  readonly catalog: Ro<ToolCatalog>;
}
