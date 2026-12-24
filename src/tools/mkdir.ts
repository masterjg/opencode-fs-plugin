import {
  type Ctx,
  textResult,
  type ToolPromise,
  type ToolSpec,
} from '../core/types.js';
import { ONE, ZERO } from '../core/numbers.js';
import { createDirectories } from './mkdir-ops.js';
import { decodeSchema } from '../core/json-schema.js';
import { directoryPaths } from '../core/aliases.js';
import { mk } from '../core/marker.js';
import { NO_VALUE } from '../core/absent.js';
import { OCTAL_777 } from '../core/numbers-base.js';
import { parseMode } from '../core/mode.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import { toolSpec } from '../core/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
type Input = InputSchemaInput;
type InputSchemaSpec = `
mode:s?
parents:b?
path:s?
paths:s[]?
verbose:b?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
const inputSchema: TSchema = decodeSchema(`
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJwcm9wZXJ0aWVzIjp7Im1vZGUiOnsiZGVzY3Jp
  cHRpb24iOiJQZXJtaXNzaW9uIG1vZGUsIGxpa2UgYDc1NWAgb3IgYHU9cnd4LGdvPXJ4YC4iLCJ0eXBlIjoic3RyaW5nIn0sInBh
  cmVudHMiOnsiZGVzY3JpcHRpb24iOiJDcmVhdGUgbWlzc2luZyBwYXJlbnRzIGxpa2UgYG1rZGlyIC1wYC4gRGVmYXVsdDogZmFs
  c2UuIiwidHlwZSI6ImJvb2xlYW4ifSwicGF0aCI6eyJkZXNjcmlwdGlvbiI6IkRpcmVjdG9yeSBwYXRoLCByZWxhdGl2ZSB0byB0
  aGUgcHJvamVjdCBvciBhYnNvbHV0ZS4iLCJtaW5MZW5ndGgiOjEsInR5cGUiOiJzdHJpbmcifSwicGF0aHMiOnsibWluSXRlbXMi
  OjEsImRlc2NyaXB0aW9uIjoiQWxpYXMgZm9yIG9uZSBvciBtb3JlIGBwYXRoYCB2YWx1ZXM7IGRvIG5vdCBjb21iaW5lIHdpdGgg
  YHBhdGhgLiIsInR5cGUiOiJhcnJheSIsIml0ZW1zIjp7Im1pbkxlbmd0aCI6MSwidHlwZSI6InN0cmluZyJ9fSwidmVyYm9zZSI6
  eyJkZXNjcmlwdGlvbiI6IlJlcG9ydCB0aGUgY3JlYXRlZCBkaXJlY3RvcnkgbGlrZSBgbWtkaXIgLXZgLiIsInR5cGUiOiJib29s
  ZWFuIn19fQ==
`);
const MKDIR_META: string = `
  eyJkZXNjcmlwdGlvbiI6IkNyZWF0ZSBhIGRpcmVjdG9yeSB3aXRoIExpbnV4IGBta2RpcmAgc2VtYW50aWNzIChgLXBgLCBgLW1g
  LCBgLXZgKS4gVGFyZ2V0cyBvdXRzaWRlIHRoZSBwcm9qZWN0LCBpbmNsdWRpbmcgdGhyb3VnaCBzeW1saW5rcywgcmVxdWlyZSBl
  eHRlcm5hbF9kaXJlY3RvcnkgYXBwcm92YWwuIiwibXV0YXRlcyI6dHJ1ZSwibmFtZSI6Im1rZGlyIiwicGlwZWFibGUiOmZhbHNl
  fQ==
`;
export const mkdirTool: ToolSpec<Input> = toolSpec<Input>(MKDIR_META, [
  inputSchema,
  async (ctx: Ctx, input: Ro<Input>): ToolPromise => {
    const directories: string[] = directoryPaths(input);
    const mode: number | undefined
      = typeof input.mode === 'undefined'
        ? NO_VALUE
        : parseMode(
          input.mode,
          OCTAL_777,
          true,
        );
    const { created, summaries }: { readonly created: boolean; readonly summaries: string[] }
      = await createDirectories(
        ctx,
        directories,
        mk(input, /m127/u),
        mode,
      );
    return textResult(summaries.join(''), {
      created,
      ...directories.length === ONE ? { path: directories[ZERO] } : {},
      mode: mode ?? null,
      paths: directories,
    });
  },
]);
