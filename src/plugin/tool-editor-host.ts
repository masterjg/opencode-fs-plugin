import type { Ro } from '../core/support/readonly/ro.js';
import type { ToolEditorWriter } from './tool-editor-writer.js';
import type { ToolTransformHandle } from './tool-transform-handle.js';

/** Host callback surface used to register tools during plugin setup. */
export interface ToolEditorHost {
  readonly transform: (
    callback: (editor: Ro<ToolEditorWriter>) => void,
  ) => Promise<ToolTransformHandle>;
}
