import type { Disposable } from '@/core/contracts/disposable.js';
import type { Ro } from '../core/support/readonly/ro.js';
import type { ToolEditorWriter } from './tool-editor-writer.js';

/** Host callback surface used to register tools during plugin setup. */
export interface ToolEditorHost {
  readonly transform: (
    callback: (editor: Ro<ToolEditorWriter>) => void,
  ) => Promise<Disposable>;
}
