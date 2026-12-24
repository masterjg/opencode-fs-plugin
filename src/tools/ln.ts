import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { ONE, ZERO } from '../core/numbers.js';
import { createLinks } from './ln-ops.js';
import { decodeSchema } from '../core/json-schema.js';
import { FsError } from '../core/errors.js';
import { isDirectory } from './ln-target.js';
import { mk } from '../core/marker.js';
import { reportText } from './rm-shared.js';
import type { ResolvedTarget } from '../core/sandbox.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import { sourcesFrom } from '../core/aliases.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
type Input = InputSchemaInput;
type InputSchemaSpec = `
destination:s
force:b?
noDereference:b?
relative:b?
source:s?
sources:s[]?
symbolic:b?
verbose:b?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJyZXF1aXJlZCI6WyJkZXN0aW5hdGlvbiJdLCJw
  cm9wZXJ0aWVzIjp7ImRlc3RpbmF0aW9uIjp7ImRlc2NyaXB0aW9uIjoiTGluayBwYXRoLCBvciBhbiBleGlzdGluZyBkaXJlY3Rv
  cnkgZm9yIG11bHRpcGxlIHNvdXJjZXMuIiwibWluTGVuZ3RoIjoxLCJ0eXBlIjoic3RyaW5nIn0sImZvcmNlIjp7ImRlc2NyaXB0
  aW9uIjoiUmVwbGFjZSBleGlzdGluZyBkZXN0aW5hdGlvbnMgKGAtZmApLiIsInR5cGUiOiJib29sZWFuIn0sIm5vRGVyZWZlcmVu
  Y2UiOnsiZGVzY3JpcHRpb24iOiJIYXJkLWxpbmsgYSBzeW1saW5rIGl0c2VsZiAoYC1QYCkuIiwidHlwZSI6ImJvb2xlYW4ifSwi
  cmVsYXRpdmUiOnsiZGVzY3JpcHRpb24iOiJDcmVhdGUgcmVsYXRpdmUgc3ltYm9saWMgbGlua3MgKGAtcmApLiIsInR5cGUiOiJi
  b29sZWFuIn0sInNvdXJjZSI6eyJkZXNjcmlwdGlvbiI6IkFsaWFzIGZvciBhIHNpbmdsZSBlbGVtZW50IG9mIGBzb3VyY2VzYC4i
  LCJtaW5MZW5ndGgiOjEsInR5cGUiOiJzdHJpbmcifSwic291cmNlcyI6eyJtaW5JdGVtcyI6MSwidHlwZSI6ImFycmF5IiwiaXRl
  bXMiOnsibWluTGVuZ3RoIjoxLCJ0eXBlIjoic3RyaW5nIn19LCJzeW1ib2xpYyI6eyJkZXNjcmlwdGlvbiI6IkNyZWF0ZSBzeW1i
  b2xpYyBsaW5rcyAoYC1zYCkuIiwidHlwZSI6ImJvb2xlYW4ifSwidmVyYm9zZSI6eyJkZXNjcmlwdGlvbiI6IlJlcG9ydCBjcmVh
  dGVkIGxpbmtzIChgLXZgKS4iLCJ0eXBlIjoiYm9vbGVhbiJ9fX0=
`);
const LN_META: string = `
  eyJkZXNjcmlwdGlvbiI6IkNyZWF0ZSBoYXJkIG9yIHN5bWJvbGljIGxpbmtzIHdpdGggTGludXggYGxuYCBzZW1hbnRpY3MgKGAt
  c2AsIGAtZmAsIGAtUGAsIGAtcmAsIGAtdmApLiBTeW1ib2xpYyB0YXJnZXRzIG1heSBiZSBkYW5nbGluZzsgaGFyZC1saW5rIHNv
  dXJjZXMgbXVzdCBleGlzdC4iLCJtdXRhdGVzIjp0cnVlLCJuYW1lIjoibG4iLCJwaXBlYWJsZSI6ZmFsc2V9
`;
export const lnTool: ToolSpec<Input> = toolSpec<Input>(LN_META, [
  inputSchema,
  async (ctx: Ctx, input: Ro<Input>): ToolPromise => {
    const sourcePaths: string[] = sourcesFrom(input);
    if (sourcePaths.length === ZERO) {
      throw mk(new FsError('ln needs sources: [...]', 'invalid'), /mrg/u);
    }
    const destTarget: ResolvedTarget = await ctx.sandbox.resolveForCreate(input.destination);
    const destIsDirectory: boolean = await isDirectory(destTarget.full);
    if (sourcePaths.length > ONE && !destIsDirectory) {
      throw new FsError('Multiple sources require an existing directory destination.', 'not-directory');
    }
    const joinInto: boolean = destIsDirectory || sourcePaths.length > ONE;
    const created: string[] = await createLinks(
      ctx,
      sourcePaths,
      destTarget.full,
      joinInto,
      input,
    );
    return textResult(
      reportText(
        created.map((item: string): string => `'${item}' created`),
        input.verbose,
      ),
      { created },
    );
  },
]);
