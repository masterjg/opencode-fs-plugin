import type { Ro } from '../core/support/readonly/ro.js';
import type { ToolEditor } from '@opencode/plugin/promise/tool';
import type { ToolTransformHandle } from './tool-transform-handle.js';

/** Host callback surface used to register tools during plugin setup. */
export interface ToolEditorHost {
  readonly transform: (
    callback: (editor: Ro<ToolEditor>) => void,
  ) => Promise<ToolTransformHandle>;
}
