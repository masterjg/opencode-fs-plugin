import type { DfInput } from '@/tools/df/df-input.js';
import { DfTool } from '@/tools/df-tool.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { writeFixtureSupport } from '@support/tools/fs-write/write-fixture-support.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const BLOCKS = 1000;
const BLOCK_SIZE = 1024;
const FREE_BLOCKS = 500;
const AVAILABLE_BLOCKS = 250;
const FILES = 1000;
const FREE_FILES = 250;
const FS_TYPE = 61267;

const STATS = {
  bavail: AVAILABLE_BLOCKS,
  bfree: FREE_BLOCKS,
  blocks: BLOCKS,
  bsize: BLOCK_SIZE,
  ffree: FREE_FILES,
  files: FILES,
  frsize: BLOCK_SIZE,
  type: FS_TYPE,
};

const ZERO_STATS = {
  ...STATS,
  bavail: ZERO,
  bfree: ZERO,
  blocks: ZERO,
  ffree: ZERO,
  files: ZERO,
};

interface DfFixture {
  readonly invoke: (input: Ro<DfInput>) => Promise<ToolResult>;
  readonly text: (result: Ro<ToolResult>) => string;
  readonly write: (relative: string, content?: string) => Promise<string>;
}

interface DfOptions {
  readonly statfs?: () => Promise<unknown>;
}

const defaultStatfs = async (): Promise<unknown> => await Promise.resolve(STATS);

const withFixture = async (
  run: (fixture: Ro<DfFixture>) => void | Promise<void>,
  options: Ro<DfOptions> = {},
): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (base): Promise<void> => {
    const tool = new DfTool();
    await run({
      invoke: async (input: Ro<DfInput>): Promise<ToolResult> => await writeFixtureSupport.invoke(
        tool,
        base,
        input,
      ),
      text: writeFixtureSupport.text,
      write: base.write,
    });
  }, {
    runtimeOverrides: { statfs: options.statfs ?? defaultStatfs },
  });
};

/** Shared statfs fixture helpers for df tool tests. */
export const dfSupport = {
  stats: STATS,
  withFixture,
  zeroStats: ZERO_STATS,
};
