import { expect, it } from 'vitest';
import { DuTool } from '@/tools/filesystem/inspect/du-tool.js';
import { support as writeFixtureSupport } from '@support/tools/filesystem/write/fixture/support.js';

const ROOT_DEPTH = 0;

const CHILD_DEPTH = 1;

const GRANDCHILD_DEPTH = 2;

const ROOT_ROWS = 1;

const CHILD_ROWS = 2;

const FULL_ROWS = 3;

interface DepthCase {
  readonly child: boolean;
  readonly depth: number;
  readonly file: boolean;
  readonly rows: number;
}

const DEPTH_CASES: readonly DepthCase[] = [
  {
    child: false,
    depth: ROOT_DEPTH,
    file: false,
    rows: ROOT_ROWS,
  },
  {
    child: true,
    depth: CHILD_DEPTH,
    file: false,
    rows: CHILD_ROWS,
  },
  {
    child: true,
    depth: GRANDCHILD_DEPTH,
    file: true,
    rows: FULL_ROWS,
  },
];

it('limits printed rows by maxDepth without changing totals', async (): Promise<void> => {
  await Promise.all(DEPTH_CASES.map(async (item: DepthCase): Promise<void> => {
    await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
      await fixture.mkdir('tree/sub');
      await fixture.write('tree/sub/file.txt', 'x');
      const tool = new DuTool();
      const full = await writeFixtureSupport.invoke(
        tool,
        fixture,
        { all: true, paths: ['tree'] },
      );
      const result = await writeFixtureSupport.invoke(tool, fixture, {
        all: true,
        maxDepth: item.depth,
        paths: ['tree'],
      });
      const text = writeFixtureSupport.text(result);
      expect(text.trim()
        .split('\n')).toHaveLength(item.rows);
      expect(text.includes('/tree/sub')).toBe(item.child);
      expect(text.includes('file.txt')).toBe(item.file);
      expect(result.metadata).toEqual(full.metadata);
    });
  }));
});
