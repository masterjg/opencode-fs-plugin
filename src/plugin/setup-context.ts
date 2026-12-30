import type { AgentInfoSource } from '@/core/permissions/agent-info-source.js';
import type { OptionsContext } from '@/plugin/options-context.js';
import type { Assert as PermissionAssert } from '@/core/permissions/assert.js';
import type { RootContext } from '@/plugin/root-context.js';
import type { SessionInfoSource } from '@/core/permissions/session-info-source.js';
import type { EditorHost as ToolEditorHost } from '@/plugin/tool/editor-host.js';

/**
 * Host surface required to initialize and register the plugin.
 */
export interface SetupContext extends RootContext, OptionsContext {
  readonly agent?: AgentInfoSource;
  readonly permission: PermissionAssert;
  readonly session?: SessionInfoSource;
  readonly tool: ToolEditorHost;
}
