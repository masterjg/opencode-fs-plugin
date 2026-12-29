import { DdTool } from '@/tools/filesystem/create/dd-tool.js';
import { it } from 'vitest';
import { toolRunnerSupport as textToolSupport } from '@support/tools/text/tool-runner-support.js';
import { metadataSupport as toolMetadataSupport } from '@support/tool/metadata-support.js';

it('rejects missing dd input and exposes tool metadata', async (): Promise<void> => {
  await textToolSupport.withContextOnly(async (ctx): Promise<void> => {
    const tool = new DdTool();
    await textToolSupport.rejects(
      tool,
      ctx,
      {},
    );
    await textToolSupport.rejects(
      tool,
      ctx,
      { input: 'missing.txt' },
      'not-found',
    );
    toolMetadataSupport.assert(
      tool,
      'dd',
      true,
      'filter',
    );
  });
});
