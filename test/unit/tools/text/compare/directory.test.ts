import { expect, it } from 'vitest';
import { DiffTool } from '@/tools/text/compare/diff-tool.js';
import { ExitCodes } from '@/core/support/exit-codes.js';
import { toolRunnerSupport as textToolSupport } from '@support/tools/text/tool-runner-support.js';
import { metadataSupport as toolMetadataSupport } from '@support/tool/metadata-support.js';

const UNIFIED_CONTEXT_LINES = 1;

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
    expect(result.exitCode).toBe(ExitCodes.failure);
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
      unified: UNIFIED_CONTEXT_LINES,
    });
    expect(equal.exitCode).toBe(ExitCodes.success);
    expect(equal.metadata).toEqual({ differences: false });
    expect(textToolSupport.text(equal)).toBe('');
  });
});

it('reports top-level non-recursive differences and common subdirectories', async (): Promise<void> => {
  await textToolSupport.withContext(async (fixture, ctx): Promise<void> => {
    await textToolSupport.seedDiffTrees(fixture);
    const nonRecursive = await textToolSupport.run(
      new DiffTool(),
      ctx,
      { left: 'left', right: 'right' },
    );
    const text = textToolSupport.text(nonRecursive);
    expect(nonRecursive.exitCode).toBe(ExitCodes.failure);
    expect(text).toContain(
      `Common subdirectories: ${fixture.root}/left/nest and ${fixture.root}/right/nest\n`,
    );
    expect(text).toContain(`Only in ${fixture.root}/left: only.txt\n`);
    expect(text).toContain(`Only in ${fixture.root}/right: rightonly.txt\n`);
    expect(text).toContain(`--- ${fixture.root}/left/diff.txt`);
    expect(text).not.toContain('nest/a.txt');
  });
});

it('exits zero when non-recursive differences are only common subdirectories', async (): Promise<void> => {
  await textToolSupport.withContext(async (fixture, ctx): Promise<void> => {
    await fixture.write('eqleft/sub/a.txt', 'a');
    await fixture.write('eqright/sub/a.txt', 'a');
    await fixture.write('eqleft/same.txt', 'same');
    await fixture.write('eqright/same.txt', 'same');
    const commonOnly = await textToolSupport.run(new DiffTool(), ctx, {
      left: 'eqleft',
      right: 'eqright',
    });
    expect(commonOnly.exitCode).toBe(ExitCodes.success);
    expect(textToolSupport.text(commonOnly)).toBe(
      `Common subdirectories: ${fixture.root}/eqleft/sub and ${fixture.root}/eqright/sub\n`,
    );
  });
});

it('reports directory/file mismatches and metadata', async (): Promise<void> => {
  await textToolSupport.withContext(async (fixture, ctx): Promise<void> => {
    await textToolSupport.seedDiffTrees(fixture);
    const tool = new DiffTool();
    const mismatch = await textToolSupport.run(tool, ctx, {
      left: 'left',
      right: 'left/diff.txt',
    });
    expect(textToolSupport.text(mismatch))
      .toBe('File left is a directory while file left/diff.txt is not\n');
    toolMetadataSupport.assert(
      tool,
      'diff',
      false,
      false,
    );
  });
});
