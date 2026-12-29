import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { lsSupport } from '@support/tools/filesystem/ls-support.js';
import { LsTool } from '@/tools/filesystem/inspect/ls-tool.js';

it('lists subdirectories recursively with requested path headers', async (): Promise<void> => {
  await lsSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.write('tree/sub/leaf', 'l');
    await fixture.write('tree/top', 't');
    const tool = new LsTool();
    const tree = lsSupport.text(await fixture.run(tool, { paths: ['tree'], recursive: true }));
    expect(tree).toContain('tree:');
    expect(tree).toContain('tree/sub:');
    expect(tree.match(/tree\/sub:/gu)).toHaveLength(CollectionSizes.single);
    expect(tree).toContain('leaf');
    const root = lsSupport.text(await fixture.run(tool, { paths: ['.'], recursive: true }));
    expect(root).toContain('.:');
    expect(root).toContain('./tree:');
    expect(root).toContain('leaf');
  });
});

it('skips dot entries while recursing with all', async (): Promise<void> => {
  await lsSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.write('tree/sub/leaf', 'l');
    const result = await fixture.run(new LsTool(), {
      all: true,
      paths: ['tree'],
      recursive: true,
    });
    const lines = lsSupport.text(result).split('\n');
    expect(lines).toContain('tree/sub:');
    expect(lines).toContain('leaf');
  });
});
