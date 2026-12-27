/* eslint-disable @typescript-eslint/prefer-readonly-parameter-types -- yauzl entry types are mutable */
import type * as yauzl from 'yauzl';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Lists ZIP archive entry names as a tool result. */
export interface ZipMemberListing {
  readonly list: (
    ctx: Ro<RunContext>,
    archive: string,
    entries: readonly yauzl.Entry[],
  ) => ToolResult;
}
