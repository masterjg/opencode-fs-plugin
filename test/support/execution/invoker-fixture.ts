import type { Manager as JobManager } from '@/core/jobs/manager/manager.js';
import type { Context as PermissionContext } from '@/core/permissions/context.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import type { SpecToolInvoker } from '@/core/execution/spec-tool-invoker.js';
import type { Spec as ToolSpec } from '@/core/contracts/tool/spec.js';

interface DemoInput {
  readonly value?: string;
}

/** Execution fixture contract shared by invocation helpers and tests. */
export interface InvokerFixture {
  readonly calls: readonly {
    readonly input: DemoInput;
    readonly tmpdir: string;
  }[];
  readonly gateActions: readonly string[];
  readonly gateCalls: readonly PermissionContext[];
  readonly invoker: SpecToolInvoker;
  readonly jobs: JobManager;
  readonly outsideTool: ToolSpec<DemoInput>;
  readonly runtime: Ro<Runtime>;
  readonly sandbox: Sandbox;
  readonly tool: ToolSpec<DemoInput>;
}
