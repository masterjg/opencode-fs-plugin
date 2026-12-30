import type { Spec as ToolSpec } from '@/core/contracts/tool/spec.js';

/**
 * Type-erased tool definition held by the plugin registry.
 */
export type AnyTool = ToolSpec<never>;
