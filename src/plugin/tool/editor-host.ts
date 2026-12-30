import type { Disposable } from '@/core/contracts/disposable.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { EditorWriter as ToolEditorWriter } from '@/plugin/tool/editor-writer.js';

/**
 * Host callback surface used to register tools during plugin setup.
 */
export interface EditorHost {
  readonly transform: (
    callback: (editor: Ro<ToolEditorWriter>) => void,
  ) => Promise<Disposable>;
}
