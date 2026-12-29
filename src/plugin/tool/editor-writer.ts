import type { HostToolDefinition } from '../host/tool-definition.js';
import type { HostToolNamespace } from '../host/tool-namespace.js';
import type { Ro } from '../../core/support/readonly/ro.js';

/** Host editor surface used to register tools and their namespace. */
export interface ToolEditorWriter {
  readonly add: (tool: Ro<HostToolDefinition>) => void;
  readonly namespace: (namespace: Ro<HostToolNamespace>) => void;
}
