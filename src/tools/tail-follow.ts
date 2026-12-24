import {
  follow,
  type FollowOptions,
  followOptions,
} from './tail-follow-loop.js';
import type { Ctx } from '../core/types.js';
import { decodeSchema } from '../core/json-schema.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import type { TSchema } from '@sinclair/typebox';
type InputSchemaSpec = `
bytes:i?
follow:b?
fromStart:b?
intervalMs:i?
lines:i?
maxBytes:i?
paths:s[]?
quiet:b?
timeoutMs:i?
verbose:b?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
export const inputSchema: TSchema = decodeSchema(`
{"additionalProperties":false,"type":"object","properties":{"bytes":{"description":"Number of bytes from \
the end (\`-c\`).","minimum":1,"type":"integer"},"follow":{"description":"Follow appended data for a \
bounded interval (\`-f\`).","type":"boolean"},"fromStart":{"description":"Treat lines as a 1-based \
starting line (\`-n +N\`).","type":"boolean"},"intervalMs":{"description":"Follow poll interval. Default: \
250.","maximum":10000,"minimum":50,"type":"integer"},"lines":{"description":"Number of lines. Default: 10 \
(\`-n\`).","minimum":1,"type":"integer"},"maxBytes":{"description":"Maximum appended bytes to return. \
Default: 1048576.","minimum":1,"type":"integer"},"paths":{"description":"Files to read. Omit to read \
stdin.","type":"array","items":{"minLength":1,"type":"string"}},"quiet":{"description":"Never print file \
headers (\`-q\`).","type":"boolean"},"timeoutMs":{"description":"Follow duration. Default: 10000.",\
"maximum":600000,"minimum":100,"type":"integer"},"verbose":{"description":"Always print file headers \
(\`-v\`).","type":"boolean"}}}
`);
export type Input = InputSchemaInput;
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
