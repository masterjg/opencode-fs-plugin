import type { Input as DfInput } from '@/tools/filesystem/inspect/df/input.js';
import { DfTool } from '@/tools/filesystem/inspect/df-tool.js';
import { Digits } from '@/core/support/numbers/digits.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import { fixtureSupport as writeFixtureSupport } from '@support/tools/filesystem/write/fixture-support.js';

const BLOCKS = 1000;
const BLOCK_SIZE = 1024;
const FREE_BLOCKS = 500;
const AVAILABLE_BLOCKS = 250;
const FILES = 1000;
const FREE_FILES = 250;
const FS_TYPE = 61267;
const MOUNTINFO = '1 0 8:1 / / rw - ext4 /dev/mock rw';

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
  bavail: Digits.zero,
  bfree: Digits.zero,
  blocks: Digits.zero,
  ffree: Digits.zero,
  files: Digits.zero,
};

interface DfFixture {
  readonly invoke: (input: Ro<DfInput>) => Promise<ToolResult>;
  readonly text: (result: Ro<ToolResult>) => string;
  readonly write: (relative: string, content?: string) => Promise<string>;
}

interface DfOptions {
  readonly readFile?: () => Promise<unknown>;
  readonly statfs?: () => Promise<unknown>;
}

const defaultStatfs = async (): Promise<unknown> => await Promise.resolve(STATS);

const defaultReadFile = async (): Promise<unknown> => await Promise.resolve(MOUNTINFO);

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
    runtimeOverrides: {
      readFile: options.readFile ?? defaultReadFile,
      statfs: options.statfs ?? defaultStatfs,
    },
  });
};

/** Shared statfs fixture helpers for df tool tests. */
export const dfSupport = {
  mountinfo: MOUNTINFO,
  stats: STATS,
  withFixture,
  zeroStats: ZERO_STATS,
};
