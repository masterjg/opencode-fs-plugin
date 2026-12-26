import {
  follow,
  type FollowOptions,
  followOptions,
} from './tail-follow-loop.js';
import {
  HUNDRED,
  NUMBER_10000,
  NUMBER_50,
  NUMBER_600000,
  ONE,
} from '../core/numbers.js';
import {
  QUIET_HEADERS_FIELD,
  READ_PATHS_FIELD,
  VERBOSE_HEADERS_FIELD,
} from '../core/schema-fields.js';
import {
  schemaBoolean,
  schemaInteger,
  schemaObject,
  schemaOptional,
} from '../core/schema-builder.js';
import type { Ctx } from '../core/types.js';
import type { Ro } from '../core/readonly.js';
import type { Static } from '@sinclair/typebox';

export type Input = Static<typeof inputSchema>;
export const inputSchema = schemaObject(
  {
    bytes: schemaOptional(
      schemaInteger({ description: 'Number of bytes from the end (`-c`).', minimum: ONE }),
    ),
    follow: schemaOptional(
      schemaBoolean({ description: 'Follow appended data for a bounded interval (`-f`).' }),
    ),
    fromStart: schemaOptional(
      schemaBoolean({ description: 'Treat lines as a 1-based starting line (`-n +N`).' }),
    ),
    intervalMs: schemaOptional(
      schemaInteger(
        {
          description: 'Follow poll interval. Default: 250.',
          maximum: NUMBER_10000,
          minimum: NUMBER_50,
        },
      ),
    ),
    lines: schemaOptional(
      schemaInteger({ description: 'Number of lines. Default: 10 (`-n`).', minimum: ONE }),
    ),
    maxBytes: schemaOptional(
      schemaInteger({ description: 'Maximum appended bytes to return. Default: 1048576.', minimum: ONE }),
    ),
    paths: READ_PATHS_FIELD,
    quiet: QUIET_HEADERS_FIELD,
    timeoutMs: schemaOptional(
      schemaInteger(
        {
          description: 'Follow duration. Default: 10000.',
          maximum: NUMBER_600000,
          minimum: HUNDRED,
        },
      ),
    ),
    verbose: VERBOSE_HEADERS_FIELD,
  },
  { additionalProperties: false },
);

export interface TailView {
  readonly count: number;
  readonly input: Ro<Input>;
}
export const followOutput = async (
  ctx: Ctx,
  target: Ro<{ readonly full: string; readonly requested: string }>,
  view: Ro<TailView>,
): Promise<Buffer[]> => {
  const output: Buffer[] = [];
  const options: FollowOptions = followOptions(view.input);
  if (!(view.input.quiet ?? false) && (view.input.verbose ?? false)) {
    output.push(Buffer.from(`==> ${target.requested} <==\n`));
  }
  output.push(
    await follow({
      ...{ deadline: Date.now() + options.timeoutMs, full: target.full },
      ...{ options, signal: ctx.signal },
      ...{ view },
    }),
  );
  return output;
};
export * from './tail-follow-exports-0.js';
