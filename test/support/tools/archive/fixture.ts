import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import type { Spec as ToolSpec } from '@/core/contracts/tool/spec.js';
import type { Fixture as WriteFixture } from '@support/tools/filesystem/write/fixture/fixture.js';

/**
 * Archive fixture extending the writable fixture with invocations and bytes.
 */
export interface Fixture extends Omit<WriteFixture, 'stat' | 'utimes'> {
  readonly invoke: <I>(
    tool: Ro<ToolSpec<I>>,
    input: NoInfer<Ro<I>>,
    io?: Ro<IO>,
  ) => Promise<ToolResult>;
  readonly readBytes: (relative: string) => Promise<Buffer>;
  readonly text: (result: Ro<ToolResult>) => string;
}
