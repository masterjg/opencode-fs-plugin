import type { ToolDefinition as HostToolDefinition } from '@/plugin/host/tool-definition.js';
import type { ToolNamespace as HostToolNamespace } from '@/plugin/host/tool-namespace.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Host editor surface used to register tools and their namespace.
 */
export interface EditorWriter {
  readonly add: (tool: Ro<HostToolDefinition>) => void;
  readonly namespace: (namespace: Ro<HostToolNamespace>) => void;
}
