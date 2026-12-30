import type { Input as FindmntInput } from '@/tools/search/findmnt/input.js';
import { FindmntTool } from '@/tools/search/findmnt-tool.js';
import type { RecordingPermissionGate } from '@support/fs/recording-permission-gate.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import { support as writeFixtureSupport } from '@support/tools/filesystem/write/fixture/support.js';

const MOUNT_INFO = `${[
  '36 25 0:32 / / rw - ext4 /dev/sda1 rw',
  '37 25 0:33 / /tmp rw - tmpfs tmpfs rw',
  '38 25 0:34 / /tmp/inner rw - tmpfs tmpfs rw',
  '39 25 0:35 / /mnt/with\\040space rw - vfat /dev/sdb1 rw',
].join('\n')}\n`;

interface FindmntFixture {
  readonly invoke: (input: Ro<FindmntInput>) => Promise<ToolResult>;
  readonly permission: Ro<RecordingPermissionGate>;
  readonly text: (result: Ro<ToolResult>) => string;
}

interface FindmntOptions {
  readonly readFile?: () => Promise<string>;
}

/**
 * Reads the mount info.
 *
 * @returns The resulting value.
 */
const readMountInfo = async (): Promise<string> => await Promise.resolve(MOUNT_INFO);

/**
 * Handles the with fixture operation.
 *
 * @param run The run input.
 * @param options The options input.
 */
const withFixture = async (
  run: (fixture: Ro<FindmntFixture>) => void | Promise<void>,
  options: Ro<FindmntOptions> = {},
): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (base): Promise<void> => {
    const tool = new FindmntTool();
    await run({
      /**
       * Handles the invoke operation.
       *
       * @param input The input argument.
       * @returns The resulting value.
       */
      invoke: async (input: Ro<FindmntInput>): Promise<ToolResult> => await writeFixtureSupport.invoke(
        tool,
        base,
        input,
      ),
      permission: base.permission,
      text: writeFixtureSupport.text,
    });
  }, {
    runtimeOverrides: { readFile: options.readFile ?? readMountInfo },
  });
};

/**
 * Shared mount-info fixture helpers for findmnt tool tests.
 */
export const findmntSupport = { withFixture };
