import { expect, it } from 'vitest';
import { lsSupport } from '@support/tools/filesystem/ls-support.js';
import { LsTool } from '@/tools/filesystem/inspect/ls-tool.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

it('exposes ls metadata and schema', (): void => {
  const tool: LsTool = new LsTool();
  expect(tool.name).toBe('ls');
  expect(tool.mutates).toBe(false);
  expect(tool.pipeable).toBe(false);
  expect(tool.description).toContain('List files');
  expect(tool.schema).toMatchObject({ type: 'object' });
});

it('lists sorted entries and asserts permission entries', async (): Promise<void> => {
  await lsSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha', 'a');
    await fixture.mkdir('dir');
    await fixture.link('link', 'alpha');
    await fixture.write('.hidden', 'h');
    const result = await fixture.run(new LsTool(), {});
    expect(lsSupport.text(result)).toBe('alpha\ndir\nlink');
    expect(result.metadata).toEqual({ paths: ['.'] });
    expect(fixture.permission.requests).toHaveLength(ONE);
    const entries = fixture.permission.requests.at(ZERO);
    expect(entries?.at(ZERO)?.boundary).toBe(fixture.sandbox.root);
  });
});

it('supports path aliases, empty paths, and directory totals', async (): Promise<void> => {
  await lsSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha', 'a');
    await fixture.write('beta', 'b');
    await fixture.mkdir('empty');
    const tool = new LsTool();
    expect(lsSupport.text(await fixture.run(tool, { path: 'alpha' }))).toBe('alpha');
    const many = await fixture.run(tool, { paths: ['alpha', 'beta'] });
    expect(lsSupport.text(many)).toBe('alpha\n\nbeta');
    const none = await fixture.run(tool, { paths: [] });
    expect(lsSupport.text(none)).toBe('');
    expect(none.metadata).toEqual({ paths: [] });
    expect(lsSupport.text(await fixture.run(tool, { paths: ['empty'] }))).toBe('');
    const total = await fixture.run(tool, { long: true, paths: ['empty'] });
    expect(lsSupport.text(total)).toMatch(/^total \d+$/u);
  });
});

it('formats directory targets and trailing slashes', async (): Promise<void> => {
  await lsSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('empty');
    const tool = new LsTool();
    const itself = await fixture.run(tool, {
      classify: true,
      directory: true,
      paths: ['empty'],
    });
    expect(lsSupport.text(itself)).toBe('empty/');
    const slash = await fixture.run(tool, {
      directory: true,
      paths: ['empty'],
      slash: true,
    });
    expect(lsSupport.text(slash)).toBe('empty/');
  });
});

it('reports a total for populated long listings', async (): Promise<void> => {
  await lsSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha', 'a');
    const result = await fixture.run(new LsTool(), { long: true, paths: ['.'] });
    const lines = lsSupport.text(result).split('\n');
    expect(lines.at(ZERO)).toMatch(/^total \d+$/u);
    expect(lines.join('\n')).toContain('alpha');
  });
});
