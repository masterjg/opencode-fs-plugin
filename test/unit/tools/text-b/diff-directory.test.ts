import { expect, it } from 'vitest';
import { DiffTool } from '@/tools/diff-tool.js';
import { ONE } from '@/core/support/numbers/one.js';
import { textToolSupport } from '@support/tools/text-b/text-tool-support.js';
import { ZERO } from '@/core/support/numbers/zero.js';

it('compares recursive directories with excludes and patches', async (): Promise<void> => {
  await textToolSupport.withContext(async (fixture, ctx): Promise<void> => {
    await textToolSupport.seedDiffTrees(fixture);
    const result = await textToolSupport.run(new DiffTool(), ctx, {
      exclude: ['ignored*'],
      left: 'left',
      recursive: true,
      right: 'right',
    });
    const text = textToolSupport.text(result);
    expect(result.exitCode).toBe(ONE);
    expect(result.metadata).toEqual({ differences: true });
    expect(text).toContain(`Only in ${fixture.root}/left: only.txt\n`);
    expect(text).toContain(`Only in ${fixture.root}/right: rightonly.txt\n`);
    const kindMessage = `File ${fixture.root}/left/kind is a directory while `
      + `file ${fixture.root}/right/kind is not\n`;
    expect(text).toContain(kindMessage);
    expect(text).toContain(`--- ${fixture.root}/left/diff.txt`);
    expect(text).toContain(`--- ${fixture.root}/left/nest/a.txt`);
    expect(text).not.toContain('ignored');
  });
});

it('handles equal directories with explicit unified context', async (): Promise<void> => {
  await textToolSupport.withContext(async (fixture, ctx): Promise<void> => {
    await textToolSupport.seedDiffTrees(fixture);
    const equal = await textToolSupport.run(new DiffTool(), ctx, {
      left: 'eqleft',
      recursive: true,
      right: 'eqright',
      unified: ONE,
    });
    expect(equal.exitCode).toBe(ZERO);
    expect(equal.metadata).toEqual({ differences: false });
    expect(textToolSupport.text(equal)).toBe('');
  });
});

it('handles non-recursive directories and directory mismatch', async (): Promise<void> => {
  await textToolSupport.withContext(async (fixture, ctx): Promise<void> => {
    await textToolSupport.seedDiffTrees(fixture);
    const tool = new DiffTool();
    const nonRecursive = await textToolSupport.run(
      tool,
      ctx,
      { left: 'left', right: 'right' },
    );
    expect(textToolSupport.text(nonRecursive)).toBe('Common subdirectories: left and right\n');
    const mismatch = await textToolSupport.run(tool, ctx, {
      left: 'left',
      right: 'left/diff.txt',
    });
    expect(textToolSupport.text(mismatch))
      .toBe('File left is a directory while file left/diff.txt is not\n');
    expect(tool.description).toBeTypeOf('string');
    expect(tool.name).toBe('diff');
    expect(tool.mutates).toBe(false);
    expect(tool.pipeable).toBe(false);
    expect(tool.schema.type).toBe('object');
  });
});
