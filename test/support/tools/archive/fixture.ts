import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { ToolResult } from '@/core/contracts/tool/result.js';
import type { ToolSpec } from '@/core/contracts/tool/spec.js';
import type { WriteFixture } from '@support/tools/filesystem/write/fixture.js';

/** Archive fixture extending the writable fixture with invocations and bytes. */
export interface ArchiveFixture extends Omit<WriteFixture, 'stat' | 'utimes'> {
  readonly invoke: <I>(
    tool: Ro<ToolSpec<I>>,
    input: NoInfer<Ro<I>>,
    io?: Ro<IO>,
  ) => Promise<ToolResult>;
  readonly readBytes: (relative: string) => Promise<Buffer>;
  readonly text: (result: Ro<ToolResult>) => string;
}
