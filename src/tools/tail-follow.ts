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
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJwcm9wZXJ0aWVzIjp7ImJ5dGVzIjp7ImRlc2Ny
  aXB0aW9uIjoiTnVtYmVyIG9mIGJ5dGVzIGZyb20gdGhlIGVuZCAoYC1jYCkuIiwibWluaW11bSI6MSwidHlwZSI6ImludGVnZXIi
  fSwiZm9sbG93Ijp7ImRlc2NyaXB0aW9uIjoiRm9sbG93IGFwcGVuZGVkIGRhdGEgZm9yIGEgYm91bmRlZCBpbnRlcnZhbCAoYC1m
  YCkuIiwidHlwZSI6ImJvb2xlYW4ifSwiZnJvbVN0YXJ0Ijp7ImRlc2NyaXB0aW9uIjoiVHJlYXQgbGluZXMgYXMgYSAxLWJhc2Vk
  IHN0YXJ0aW5nIGxpbmUgKGAtbiArTmApLiIsInR5cGUiOiJib29sZWFuIn0sImludGVydmFsTXMiOnsiZGVzY3JpcHRpb24iOiJG
  b2xsb3cgcG9sbCBpbnRlcnZhbC4gRGVmYXVsdDogMjUwLiIsIm1heGltdW0iOjEwMDAwLCJtaW5pbXVtIjo1MCwidHlwZSI6Imlu
  dGVnZXIifSwibGluZXMiOnsiZGVzY3JpcHRpb24iOiJOdW1iZXIgb2YgbGluZXMuIERlZmF1bHQ6IDEwIChgLW5gKS4iLCJtaW5p
  bXVtIjoxLCJ0eXBlIjoiaW50ZWdlciJ9LCJtYXhCeXRlcyI6eyJkZXNjcmlwdGlvbiI6Ik1heGltdW0gYXBwZW5kZWQgYnl0ZXMg
  dG8gcmV0dXJuLiBEZWZhdWx0OiAxMDQ4NTc2LiIsIm1pbmltdW0iOjEsInR5cGUiOiJpbnRlZ2VyIn0sInBhdGhzIjp7ImRlc2Ny
  aXB0aW9uIjoiRmlsZXMgdG8gcmVhZC4gT21pdCB0byByZWFkIHN0ZGluLiIsInR5cGUiOiJhcnJheSIsIml0ZW1zIjp7Im1pbkxl
  bmd0aCI6MSwidHlwZSI6InN0cmluZyJ9fSwicXVpZXQiOnsiZGVzY3JpcHRpb24iOiJOZXZlciBwcmludCBmaWxlIGhlYWRlcnMg
  KGAtcWApLiIsInR5cGUiOiJib29sZWFuIn0sInRpbWVvdXRNcyI6eyJkZXNjcmlwdGlvbiI6IkZvbGxvdyBkdXJhdGlvbi4gRGVm
  YXVsdDogMTAwMDAuIiwibWF4aW11bSI6NjAwMDAwLCJtaW5pbXVtIjoxMDAsInR5cGUiOiJpbnRlZ2VyIn0sInZlcmJvc2UiOnsi
  ZGVzY3JpcHRpb24iOiJBbHdheXMgcHJpbnQgZmlsZSBoZWFkZXJzIChgLXZgKS4iLCJ0eXBlIjoiYm9vbGVhbiJ9fX0=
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
