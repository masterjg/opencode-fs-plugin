import { guarded, runJobTool } from './core/job-tool-run.js';
import { JOB_SCHEMA } from './core/job-tool-schema.js';
import type { JobManager } from './core/jobs.js';
import type { RenderedResult } from './core/format.js';
import type { Ro } from './core/readonly.js';
import type { ToolEditor } from '@opencode/plugin/promise/tool';

const JOB_DESCRIPTION: string = [
  'Inspect, wait for, cancel, or list background fs jobs.',
  'Jobs are created by passing background: true to any fs tool.',
  'wait returns the original tool result when the job completes;',
  'a timeout returns the current status.',
].join(' ');
export const registerJobTool = (editor: Ro<ToolEditor>, jobs: Ro<JobManager>): void => {
  editor.add({
    description: JOB_DESCRIPTION,
    execute: async (input: unknown, context: { readonly sessionID: string }): Promise<RenderedResult> => await guarded(
      async (): Promise<RenderedResult> => await runJobTool({ ...{ context, input }, ...{ jobs } }),
    ),
    input: JOB_SCHEMA,
    name: 'job',
    options: { namespace: 'fs', permission: 'fs_job' },
  });
};
