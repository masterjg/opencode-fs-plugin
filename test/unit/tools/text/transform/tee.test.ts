import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { SequenceIndexes } from '@/core/support/sequence-indexes.js';
import { TeeTool } from '@/tools/text/transform/tee-tool.js';
import { toolRunnerSupport as textToolSupport } from '@support/tools/text/tool-runner-support.js';
import { metadataSupport as toolMetadataSupport } from '@support/tool/metadata-support.js';

const REQUESTED_PATH_COUNT = 2;

it('exposes tee tool metadata and schema', (): void => {
  toolMetadataSupport.assert(
    new TeeTool(),
    'tee',
    true,
    'filter',
    'tee',
  );
});

it('writes content, appends, and supports path aliases', async (): Promise<void> => {
  await textToolSupport.withContext(async (fixture, ctx, permission): Promise<void> => {
    await fixture.write('a.txt', 'old');
    const tool = new TeeTool();
    const appended = await textToolSupport.run(tool, ctx, {
      append: true,
      content: 'new',
      paths: ['a.txt', 'b.txt'],
    });
    expect(textToolSupport.text(appended)).toBe('new');
    expect(appended.metadata).toEqual({
      append: true,
      files: ['a.txt', 'b.txt'],
    });
    expect(await fixture.runtime.fs.readFile(`${fixture.root}/a.txt`, 'utf8')).toBe('oldnew');
    expect(await fixture.runtime.fs.readFile(`${fixture.root}/b.txt`, 'utf8')).toBe('new');
    expect(permission.requests.at(SequenceIndexes.first)).toHaveLength(REQUESTED_PATH_COUNT);
    const alias = await textToolSupport.run(tool, ctx, {
      content: 'alias',
      path: 'c.txt',
    });
    expect(alias.metadata).toEqual({
      append: false,
      files: ['c.txt'],
    });
    expect(await fixture.runtime.fs.readFile(`${fixture.root}/c.txt`, 'utf8')).toBe('alias');
  });
});

it('passes stdin through without files and rejects missing data', async (): Promise<void> => {
  await textToolSupport.withContext(async (fixture, ctx, permission): Promise<void> => {
    const tool = new TeeTool();
    const piped = await textToolSupport.run(
      tool,
      ctx,
      {},
      textToolSupport.stdin('piped'),
    );
    expect(textToolSupport.text(piped)).toBe('piped');
    expect(piped.metadata).toEqual({
      append: false,
      files: [],
    });
    expect(permission.requests).toHaveLength(CollectionSizes.empty);
    await textToolSupport.rejects(
      tool,
      ctx,
      {},
    );
    await fixture.write('a.txt', 'x');
    await textToolSupport.rejects(
      tool,
      ctx,
      { paths: ['a.txt'] },
    );
  });
});
