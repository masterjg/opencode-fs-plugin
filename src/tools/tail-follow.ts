import {
  follow,
  type FollowOptions,
  followOptions,
} from './tail-follow-loop.js';
import {
  NUMBER_10000,
  NUMBER_50,
  ONE,
} from '../core/numbers.js';
import { closedObject } from '../core/text-tool.js';
import type { DeepReadonly } from '../core/readonly.js';
import type { RunContext } from '../core/types.js';
import type { Static } from '@sinclair/typebox';
import { timeoutMsField } from '../core/schema-fields.js';
import { typebox } from '../core/typebox.js';

export const inputSchema = closedObject({
  bytes: typebox.optional(typebox.integer({ description: 'Number of bytes from the end (`-c`).', minimum: ONE })),
  follow: typebox.optional(typebox.boolean({ description: 'Follow appended data for a bounded interval (`-f`).' })),
  fromStart: typebox.optional(typebox.boolean({ description: 'Treat lines as a 1-based starting line (`-n +N`).' })),
  intervalMs: typebox.optional(
    typebox.integer({
      description: 'Follow poll interval. Default: 250.',
      maximum: NUMBER_10000,
      minimum: NUMBER_50,
    }),
  ),
  lines: typebox.optional(typebox.integer({ description: 'Number of lines. Default: 10 (`-n`).', minimum: ONE })),
  maxBytes: typebox.optional(
    typebox.integer({ description: 'Maximum appended bytes to return. Default: 1048576.', minimum: ONE }),
  ),
  paths: typebox.optional(
    typebox.array(typebox.string({ minLength: ONE }), { description: 'Files to read. Omit to read stdin.' }),
  ),
  quiet: typebox.optional(typebox.boolean({ description: 'Never print file headers (`-q`).' })),
  timeoutMs: timeoutMsField('Follow duration. Default: 10000.'),
  verbose: typebox.optional(typebox.boolean({ description: 'Always print file headers (`-v`).' })),
});
export type Input = Static<typeof inputSchema>;
export interface TailView {
  readonly count: number;
  readonly input: DeepReadonly<Input>;
}

/**
 * Renders the follow-mode headers and appended data.
 *
 * @param ctx - Run context.
 * @param target - Resolved follow target.
 * @param view - Output settings.
 * @returns Rendered headers and appended data.
 */
export const followOutput = async (
  ctx: DeepReadonly<RunContext>,
  target: DeepReadonly<{ readonly full: string; readonly requested: string }>,
  view: DeepReadonly<TailView>,
): Promise<Buffer[]> => {
  const output: Buffer[] = [];
  const options: FollowOptions = followOptions(view.input);
  if (!(view.input.quiet ?? false) && (view.input.verbose ?? false)) {
    output.push(Buffer.from(`==> ${target.requested} <==\n`));
  }
  output.push(
    await follow({
      deadline: Date.now() + options.timeoutMs,
      full: target.full,
      options,
      signal: ctx.signal,
      view,
    }),
  );
  return output;
};
export { tailBuffer } from './tail-follow-buffer.js';
