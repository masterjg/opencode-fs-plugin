import { expect, it } from 'vitest';
import { runtimeOverrideSupport } from '@support/environment/runtime-override-support.js';
import { SedTool } from '@/tools/sed-tool.js';
import { textToolSupport } from '@support/tools/text-b/text-tool-support.js';
import { TWO } from '@/core/support/numbers/two.js';

it('transforms stdin scripts and quiet mode', async (): Promise<void> => {
  await textToolSupport.withContextOnly(async (ctx): Promise<void> => {
    const tool = new SedTool();
    const scripted = await textToolSupport.run(
      tool,
      ctx,
      { script: 's/a/b/g' },
      textToolSupport.stdin('a a\n'),
    );
    expect(textToolSupport.text(scripted)).toBe('b b\n');
    expect(scripted.metadata).toEqual({ lines: TWO });
    const quiet = await textToolSupport.run(
      tool,
      ctx,
      { quiet: true, script: 's/a/b/g' },
      textToolSupport.stdin('a\n'),
    );
    expect(textToolSupport.text(quiet)).toBe('\n');
  });
});

it('transforms stdin expressions and extended regexps', async (): Promise<void> => {
  await textToolSupport.withContextOnly(async (ctx): Promise<void> => {
    const tool = new SedTool();
    const single = await textToolSupport.run(
      tool,
      ctx,
      { expression: 's/a/z/' },
      textToolSupport.stdin('a\n'),
    );
    expect(textToolSupport.text(single)).toBe('z\n');
    const listed = await textToolSupport.run(
      tool,
      ctx,
      { expressions: ['s/a/y/'] },
      textToolSupport.stdin('a\n'),
    );
    expect(textToolSupport.text(listed)).toBe('y\n');
    const extended = await textToolSupport.run(
      tool,
      ctx,
      { extendedRegexp: true, script: 's/A/b/i' },
      textToolSupport.stdin('a\n'),
    );
    expect(textToolSupport.text(extended)).toBe('b\n');
  });
});

it('transforms file paths and edits files in place', async (): Promise<void> => {
  await textToolSupport.withContext(async (fixture, ctx): Promise<void> => {
    await fixture.write('f.txt', 'a\n');
    const tool = new SedTool();
    const streamed = await textToolSupport.run(tool, ctx, {
      paths: ['f.txt'],
      script: 's/a/b/g',
    });
    expect(textToolSupport.text(streamed)).toBe('b\n');
    const edited = await textToolSupport.run(tool, ctx, {
      inPlace: true,
      paths: ['f.txt'],
      script: 's/a/c/g',
    });
    expect(textToolSupport.text(edited)).toBe('');
    expect(edited.metadata).toEqual({ files: ['f.txt'] });
    expect(await fixture.runtime.fs.readFile(`${fixture.root}/f.txt`, 'utf8')).toBe('c\n');
  });
});

it('rejects missing scripts and in-place paths', async (): Promise<void> => {
  await textToolSupport.withContextOnly(async (ctx): Promise<void> => {
    const tool = new SedTool();
    await expect(textToolSupport.run(
      tool,
      ctx,
      {},
    )).rejects.toMatchObject({ code: 'invalid' });
    await expect(textToolSupport.run(
      tool,
      ctx,
      { inPlace: true, script: 's/a/b/' },
    ))
      .rejects.toMatchObject({ code: 'invalid' });
    expect(tool.description).toBeTypeOf('string');
    expect(tool.name).toBe('sed');
    expect(tool.mutates).toBe(false);
    expect(tool.pipeable).toBe('filter');
    expect(tool.schema.type).toBe('object');
  });
});

it('tolerates chmod failure during in-place rewrites', async (): Promise<void> => {
  await textToolSupport.withContext(async (fixture): Promise<void> => {
    await fixture.write('f.txt', 'a\n');
    const runtime = runtimeOverrideSupport.overrideRuntime(fixture.runtime, {
      chmod: async (): Promise<void> => await Promise.reject(new Error('chmod failed')),
    });
    const faultCtx = textToolSupport.contextFor(runtime, fixture.sandbox);
    const result = await textToolSupport.run(new SedTool(), faultCtx, {
      inPlace: true,
      paths: ['f.txt'],
      script: 's/a/d/g',
    });
    expect(textToolSupport.text(result)).toBe('');
    expect(await fixture.runtime.fs.readFile(`${fixture.root}/f.txt`, 'utf8')).toBe('d\n');
  });
});
