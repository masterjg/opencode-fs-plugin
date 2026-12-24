import type { Ctx } from '../core/types.js';
import { decodeSchema } from '../core/json-schema.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import type { TSchema } from '@sinclair/typebox';
export interface Target {
  full: string;
  requested: string;
}
export type SearchConfig = { after: number; before: number }
  & { maxCount: number | undefined };
export type SearchRun = { readonly count: number; readonly lastPrinted: number }
  & { readonly lines: readonly string[]; readonly matched: boolean };
export interface SearchResult {
  lines: string[];
  matched: boolean;
}
export interface SearchOutput {
  matchedAny: boolean;
  output: string[];
}
export type RowContext = { readonly config: SearchConfig; readonly input: Ro<Input> }
  & { readonly name: string; readonly regex: RegExp }
  & { readonly rows: readonly string[]; readonly showName: boolean };
export type TargetSearch = { readonly ctx: Ctx; readonly input: Ro<Input> }
  & { readonly isIncluded: (file: string) => boolean };
export type SearchSource = { readonly input: Ro<Input>; readonly regex: RegExp }
  & { readonly showName: boolean };
export type Input = InputSchemaInput;
export const SUMMARY_FLAGS: readonly (keyof Input)[] = [
  'filesWithMatches',
  'filesWithoutMatch',
  'count',
];
type InputSchemaSpec = `
after:i?
before:i?
context:i?
count:b?
exclude:s[]?
extended:b?
filesWithMatches:b?
filesWithoutMatch:b?
fixed:b?
ignoreCase:b?
include:s[]?
invert:b?
limit:i?
line:b?
lineNumbers:b?
maxCount:i?
noFilename:b?
noMessages:b?
onlyMatching:b?
path:s?
paths:s[]?
pattern:s
recursive:b?
withFilename:b?
word:b?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
export const inputSchema: TSchema = decodeSchema(`
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJyZXF1aXJlZCI6WyJwYXR0ZXJuIl0sInByb3Bl
  cnRpZXMiOnsiYWZ0ZXIiOnsiZGVzY3JpcHRpb24iOiJMaW5lcyBhZnRlciAoYC1BYCkuIiwibWluaW11bSI6MCwidHlwZSI6Imlu
  dGVnZXIifSwiYmVmb3JlIjp7Im1pbmltdW0iOjAsImRlc2NyaXB0aW9uIjoiTGluZXMgYmVmb3JlIChgLUJgKS4iLCJ0eXBlIjoi
  aW50ZWdlciJ9LCJjb250ZXh0Ijp7Im1pbmltdW0iOjAsImRlc2NyaXB0aW9uIjoiTGluZXMgb2YgY29udGV4dCAoYC1DYCkuIiwi
  dHlwZSI6ImludGVnZXIifSwiY291bnQiOnsiZGVzY3JpcHRpb24iOiJQcmludCBtYXRjaCBjb3VudHMgKGAtY2ApLiIsInR5cGUi
  OiJib29sZWFuIn0sImV4Y2x1ZGUiOnsiZGVzY3JpcHRpb24iOiJTa2lwIG1hdGNoaW5nIGdsb2JzIChgLS1leGNsdWRlYCkuIiwi
  dHlwZSI6ImFycmF5IiwiaXRlbXMiOnsibWluTGVuZ3RoIjoxLCJ0eXBlIjoic3RyaW5nIn19LCJleHRlbmRlZCI6eyJkZXNjcmlw
  dGlvbiI6IkV4dGVuZGVkIHJlZ3VsYXIgZXhwcmVzc2lvbnMgKGAtRWApLiIsInR5cGUiOiJib29sZWFuIn0sImZpbGVzV2l0aE1h
  dGNoZXMiOnsiZGVzY3JpcHRpb24iOiJPbmx5IHByaW50IG1hdGNoaW5nIGZpbGVuYW1lcyAoYC1sYCkuIiwidHlwZSI6ImJvb2xl
  YW4ifSwiZmlsZXNXaXRob3V0TWF0Y2giOnsiZGVzY3JpcHRpb24iOiJPbmx5IHByaW50IG5vbi1tYXRjaGluZyBmaWxlbmFtZXMg
  KGAtTGApLiIsInR5cGUiOiJib29sZWFuIn0sImZpeGVkIjp7ImRlc2NyaXB0aW9uIjoiVHJlYXQgdGhlIHBhdHRlcm4gYXMgbGl0
  ZXJhbCB0ZXh0IChgLUZgKS4iLCJ0eXBlIjoiYm9vbGVhbiJ9LCJpZ25vcmVDYXNlIjp7ImRlc2NyaXB0aW9uIjoiQ2FzZS1pbnNl
  bnNpdGl2ZSBzZWFyY2ggKGAtaWApLiIsInR5cGUiOiJib29sZWFuIn0sImluY2x1ZGUiOnsiZGVzY3JpcHRpb24iOiJPbmx5IHNl
  YXJjaCBtYXRjaGluZyBnbG9icyAoYC0taW5jbHVkZWApLiIsInR5cGUiOiJhcnJheSIsIml0ZW1zIjp7Im1pbkxlbmd0aCI6MSwi
  dHlwZSI6InN0cmluZyJ9fSwiaW52ZXJ0Ijp7ImRlc2NyaXB0aW9uIjoiU2VsZWN0IG5vbi1tYXRjaGluZyBsaW5lcyAoYC12YCku
  IiwidHlwZSI6ImJvb2xlYW4ifSwibGltaXQiOnsiZGVzY3JpcHRpb24iOiJBbGlhcyBmb3IgYG1heENvdW50YC4iLCJtaW5pbXVt
  IjoxLCJ0eXBlIjoiaW50ZWdlciJ9LCJsaW5lIjp7ImRlc2NyaXB0aW9uIjoiTWF0Y2ggd2hvbGUgbGluZXMgKGAteGApLiIsInR5
  cGUiOiJib29sZWFuIn0sImxpbmVOdW1iZXJzIjp7ImRlc2NyaXB0aW9uIjoiUHJpbnQgbGluZSBudW1iZXJzIChgLW5gKS4iLCJ0
  eXBlIjoiYm9vbGVhbiJ9LCJtYXhDb3VudCI6eyJtaW5pbXVtIjoxLCJkZXNjcmlwdGlvbiI6Ik1heGltdW0gbWF0Y2hlcyBwZXIg
  ZmlsZSAoYC1tYCkuIiwidHlwZSI6ImludGVnZXIifSwibm9GaWxlbmFtZSI6eyJkZXNjcmlwdGlvbiI6Ik5ldmVyIHByaW50IGZp
  bGVuYW1lcyAoYC1oYCkuIiwidHlwZSI6ImJvb2xlYW4ifSwibm9NZXNzYWdlcyI6eyJkZXNjcmlwdGlvbiI6IlN1cHByZXNzIGVy
  cm9yIG1lc3NhZ2VzIChgLXNgKS4iLCJ0eXBlIjoiYm9vbGVhbiJ9LCJvbmx5TWF0Y2hpbmciOnsiZGVzY3JpcHRpb24iOiJQcmlu
  dCBvbmx5IHRoZSBtYXRjaGluZyBwYXJ0cyAoYC1vYCkuIiwidHlwZSI6ImJvb2xlYW4ifSwicGF0aCI6eyJkZXNjcmlwdGlvbiI6
  IkFsaWFzIGZvciBhIHNpbmdsZSBlbGVtZW50IG9mIGBwYXRoc2AuIiwidHlwZSI6InN0cmluZyJ9LCJwYXRocyI6eyJkZXNjcmlw
  dGlvbiI6IkZpbGVzIG9yIGRpcmVjdG9yaWVzLiBPbWl0IHRvIHJlYWQgc3RkaW4uIiwidHlwZSI6ImFycmF5IiwiaXRlbXMiOnsi
  bWluTGVuZ3RoIjoxLCJ0eXBlIjoic3RyaW5nIn19LCJwYXR0ZXJuIjp7ImRlc2NyaXB0aW9uIjoiU2VhcmNoIHBhdHRlcm4uIiwi
  dHlwZSI6InN0cmluZyJ9LCJyZWN1cnNpdmUiOnsiZGVzY3JpcHRpb24iOiJTZWFyY2ggZGlyZWN0b3JpZXMgcmVjdXJzaXZlbHkg
  KGAtcmApLiIsInR5cGUiOiJib29sZWFuIn0sIndpdGhGaWxlbmFtZSI6eyJkZXNjcmlwdGlvbiI6IlByZWZpeCBtYXRjaGVzIHdp
  dGggZmlsZW5hbWVzIChgLUhgKS4iLCJ0eXBlIjoiYm9vbGVhbiJ9LCJ3b3JkIjp7ImRlc2NyaXB0aW9uIjoiTWF0Y2ggd2hvbGUg
  d29yZHMgKGAtd2ApLiIsInR5cGUiOiJib29sZWFuIn19fQ==
`);
