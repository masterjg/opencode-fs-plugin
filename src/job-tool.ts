import {
  guarded,
  runJobTool,
  sessionOwner,
} from './core/job-tool-run.js';
import type { DeepReadonly } from './core/readonly.js';
import { JOB_SCHEMA } from './core/job-tool-schema.js';
import type { JobManager } from './core/jobs.js';
import type { RenderedResult } from './core/format.js';
import type { ToolEditor } from '@opencode/plugin/promise/tool';
export { guarded, sessionOwner };
export { jsonResult } from './core/job-tool-results.js';

const JOB_DESCRIPTION: string = [
  'Inspect, wait for, cancel, or list background fs jobs.',
  'Jobs are created by passing background: true to any fs tool.',
  'wait returns the original tool result when the job completes;',
  'a timeout returns the current status.',
].join(' ');

/**
 * Registers the `fs.job` tool.
 * @param editor - Tool editor.
 * @param jobs - Job manager.
 */
export const registerJobTool = (editor: DeepReadonly<ToolEditor>, jobs: DeepReadonly<JobManager>): void => {
  editor.add({
    description: JOB_DESCRIPTION,
    execute: async (input: unknown, context: { readonly sessionID: string }): Promise<RenderedResult> => await guarded(
      async (): Promise<RenderedResult> => await runJobTool({
        context,
        input,
        jobs,
      }),
    ),
    input: JOB_SCHEMA,
    name: 'job',
    options: { namespace: 'fs', permission: 'fs_job' },
  });
};
