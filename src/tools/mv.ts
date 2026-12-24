import {
  collectSources,
  type Job,
  planJobs,
  type SourceEntry,
  verboseOutput,
} from './mv-plan.js';
import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { decodeSchema } from '../core/json-schema.js';
import { FsError } from '../core/errors.js';
import { mk } from '../core/marker.js';
import type { Ro } from '../core/readonly.js';
import { runMoves } from './mv-copy.js';
import type { SchemaInput } from '../core/schema-input.js';
import { sourcesFrom } from '../core/aliases.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
import { ZERO } from '../core/numbers.js';
type Input = InputSchemaInput;
type InputSchemaSpec = `
destination:s
source:s?
sources:s[]?
force:b?
noClobber:b?
update:b?
verbose:b?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJyZXF1aXJlZCI6WyJkZXN0aW5hdGlvbiJdLCJw
  cm9wZXJ0aWVzIjp7ImRlc3RpbmF0aW9uIjp7Im1pbkxlbmd0aCI6MSwidHlwZSI6InN0cmluZyJ9LCJzb3VyY2UiOnsiZGVzY3Jp
  cHRpb24iOiJBbGlhcyBmb3IgYSBzaW5nbGUgZWxlbWVudCBvZiBgc291cmNlc2AuIiwibWluTGVuZ3RoIjoxLCJ0eXBlIjoic3Ry
  aW5nIn0sInNvdXJjZXMiOnsibWluSXRlbXMiOjEsInR5cGUiOiJhcnJheSIsIml0ZW1zIjp7Im1pbkxlbmd0aCI6MSwidHlwZSI6
  InN0cmluZyJ9fSwiZm9yY2UiOnsiZGVzY3JpcHRpb24iOiJPdmVyd3JpdGUgZXhpc3RpbmcgZGVzdGluYXRpb25zIChgLWZgKS4i
  LCJ0eXBlIjoiYm9vbGVhbiJ9LCJub0Nsb2JiZXIiOnsiZGVzY3JpcHRpb24iOiJOZXZlciBvdmVyd3JpdGUgKGAtbmApLiIsInR5
  cGUiOiJib29sZWFuIn0sInVwZGF0ZSI6eyJkZXNjcmlwdGlvbiI6Ik1vdmUgb25seSB3aGVuIHRoZSBzb3VyY2UgaXMgbmV3ZXIg
  KGAtdWApLiIsInR5cGUiOiJib29sZWFuIn0sInZlcmJvc2UiOnsiZGVzY3JpcHRpb24iOiJSZXBvcnQgbW92ZWQgcGF0aHMgKGAt
  dmApLiIsInR5cGUiOiJib29sZWFuIn19fQ==
`);
const MV_META: string = `
  eyJkZXNjcmlwdGlvbiI6Ik1vdmUgb3IgcmVuYW1lIGZpbGVzIGFuZCBkaXJlY3RvcmllcyB3aXRoIExpbnV4IGBtdmAgc2VtYW50
  aWNzIChgLWZgLCBgLW5gLCBgLXVgLCBgLXZgKS4gQ3Jvc3MtZGV2aWNlIG1vdmVzIGZhbGwgYmFjayB0byBjb3B5LXRoZW4tcmVt
  b3ZlLiIsIm11dGF0ZXMiOnRydWUsIm5hbWUiOiJtdiIsInBpcGVhYmxlIjpmYWxzZX0=
`;
export const mvTool: ToolSpec<Input> = toolSpec<Input>(MV_META, [
  inputSchema,
  async (ctx: Ctx, input: Ro<Input>): ToolPromise => {
    const requestedSources: readonly string[] = sourcesFrom(input);
    if (requestedSources.length === ZERO) {
      throw mk(new FsError('mv needs sources: [...]', 'invalid'), /mro/u);
    }
    const sources: SourceEntry[] = await collectSources(ctx, requestedSources);
    const jobs: Job[] = await planJobs(
      ctx,
      sources,
      input.destination,
    );
    const moved: string[] = await runMoves(
      mk(ctx, /mf/u),
      jobs,
      input,
    );
    return textResult(verboseOutput(
      jobs,
      moved,
      input.verbose ?? false,
    ), { moved: moved.length });
  },
]);
