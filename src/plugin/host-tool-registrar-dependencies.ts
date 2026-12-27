import type { BackgroundSchemaDecorator } from '../core/execution/background/background-schema-decorator.js';
import type { Ro } from '../core/support/readonly/ro.js';
import type { ToolEditorWriter } from './tool-editor-writer.js';
import type { ToolInvoker } from '../core/contracts/tool-invoker.js';

/** Collaborators required by the host-backed tool registrar. */
export interface HostToolRegistrarDependencies {
  readonly decorator: Ro<BackgroundSchemaDecorator>;
  readonly editor: Ro<ToolEditorWriter>;
  readonly invoker: Ro<ToolInvoker>;
}
