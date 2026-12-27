import { expect, it } from 'vitest';
import { TeeTool } from '@/tools/tee-tool.js';
import { textToolSupport } from '@support/tools/text-b/text-tool-support.js';
import { TWO } from '@/core/support/numbers/two.js';
import { ZERO } from '@/core/support/numbers/zero.js';

it('exposes tee tool metadata and schema', (): void => {
  const tool = new TeeTool();
  expect(tool.name).toBe('tee');
  expect(tool.mutates).toBe(true);
  expect(tool.pipeable).toBe('filter');
  expect(tool.description).toContain('tee');
  expect(tool.schema.type).toBe('object');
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
    expect(permission.requests.at(ZERO)).toHaveLength(TWO);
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
    expect(permission.requests).toHaveLength(ZERO);
    await expect(textToolSupport.run(
      tool,
      ctx,
      {},
    )).rejects.toMatchObject({ code: 'invalid' });
    await fixture.write('a.txt', 'x');
    await expect(textToolSupport.run(
      tool,
      ctx,
      { paths: ['a.txt'] },
    ))
      .rejects.toMatchObject({ code: 'invalid' });
  });
});
