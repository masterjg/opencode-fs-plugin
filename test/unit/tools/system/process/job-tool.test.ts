import { expect, it } from 'vitest';
import { Handler as JobHandler } from '@/tools/system/job/handler.js';
import type { Manager as JobManager } from '@/core/jobs/manager/manager.js';
import { jobManagerSupport } from '@support/tools/system/process/job-manager-support.js';
import { JobTool } from '@/tools/system/job-tool.js';
import { contextSupport as processContextSupport } from '@support/tools/system/process/context-support.js';
import type { Ro } from '@/core/readonly/ro.js';
import { metadataSupport as toolMetadataSupport } from '@support/tool/metadata-support.js';

it('runs job tool commands through the session-scoped handler', async (): Promise<void> => {
  const tool = new JobTool();
  toolMetadataSupport.assert(
    tool,
    'job',
    true,
    false,
    'background fs jobs',
  );
  const fixture = jobManagerSupport.create({ list: [jobManagerSupport.runningStatus()] });

  const manager: Ro<JobManager> = fixture.manager;
  await processContextSupport.withContext(async ({ ctx }): Promise<void> => {
    const payload = await tool.run(
      ctx,
      { list: true },
      {},
    );
    expect(JSON.parse(payload.stdout.toString('utf8'))).toEqual({ jobs: [jobManagerSupport.runningStatus()] });
    expect(payload.metadata).toEqual({ ok: true });
    expect(fixture.records).toEqual(['list:session-job']);
  }, 'session-job', manager);
});

it('rejects job tool runs without a session id', async (): Promise<void> => {
  await processContextSupport.withContext(async ({ ctx }): Promise<void> => {
    await expect(new JobHandler().execute(ctx, { list: true }))
      .rejects.toMatchObject({ code: 'invalid' });
  });
});
