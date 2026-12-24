import { decodeSchema } from '../core/json-schema.js';
import type { fs } from '../core/runtime.js';
import type { Ro } from '../core/readonly.js';
import type { RunContext } from '../core/types.js';
import type { SchemaInput } from '../core/schema-input.js';
import type { TSchema } from '@sinclair/typebox';
export type FileStats = Awaited<ReturnType<typeof fs.lstat>>;
export type SortKey = 'name' | 'size' | 'time' | 'none';
export type Entry = { readonly full: string; readonly link?: string }
  & { readonly name: string; readonly stats: FileStats };
export type ListingPath = Readonly<{
  depth: number;
  full: string;
  requested: string;
  stats: FileStats;
}>;
export interface ListingView {
  readonly ctx: RunContext;
  readonly input: Input;
}
export interface ListingDir {
  readonly entries: Entry[];
  readonly requested: string;
}
export type Input = InputSchemaInput;
type InputSchemaSpec = `
all:b?
almostAll:b?
classify:b?
directory:b?
extensionSort:b?
fullTime:b?
groupDirectoriesFirst:b?
hide:s[]?
human:b?
ignore:s[]?
inode:b?
long:b?
noGroup:b?
noOwner:b?
numericIds:b?
onePerLine:b?
path:s?
paths:s[]?
quote:b?
recursive:b?
reverse:b?
size:b?
slash:b?
sortBy:l(name|size|time|none)?
timeStyle:l(full-iso|long-iso|iso|locale)?
versionSort:b?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
export const inputSchema: TSchema = decodeSchema(`
  eyJhZGRpdGlvbmFsUHJvcGVydGllcyI6ZmFsc2UsInR5cGUiOiJvYmplY3QiLCJwcm9wZXJ0aWVzIjp7ImFsbCI6eyJkZXNjcmlw
  dGlvbiI6IkluY2x1ZGUgaGlkZGVuIGVudHJpZXMgYW5kIGAuYC9gLi5gIChgLWFgKS4iLCJ0eXBlIjoiYm9vbGVhbiJ9LCJhbG1v
  c3RBbGwiOnsiZGVzY3JpcHRpb24iOiJJbmNsdWRlIGhpZGRlbiBlbnRyaWVzIGJ1dCBub3QgYC5gL2AuLmAgKGAtQWApLiIsInR5
  cGUiOiJib29sZWFuIn0sImNsYXNzaWZ5Ijp7ImRlc2NyaXB0aW9uIjoiQXBwZW5kIGZpbGUgdHlwZSBpbmRpY2F0b3JzIChgLUZg
  KS4iLCJ0eXBlIjoiYm9vbGVhbiJ9LCJkaXJlY3RvcnkiOnsiZGVzY3JpcHRpb24iOiJMaXN0IGRpcmVjdG9yaWVzIHRoZW1zZWx2
  ZXMsIG5vdCB0aGVpciBjb250ZW50cyAoYC1kYCkuIiwidHlwZSI6ImJvb2xlYW4ifSwiZXh0ZW5zaW9uU29ydCI6eyJkZXNjcmlw
  dGlvbiI6IlNvcnQgYnkgZXh0ZW5zaW9uIChgLVhgKS4iLCJ0eXBlIjoiYm9vbGVhbiJ9LCJmdWxsVGltZSI6eyJkZXNjcmlwdGlv
  biI6IkZ1bGwgSVNPIHRpbWVzdGFtcHMgKGAtLWZ1bGwtdGltZWApLiIsInR5cGUiOiJib29sZWFuIn0sImdyb3VwRGlyZWN0b3Jp
  ZXNGaXJzdCI6eyJkZXNjcmlwdGlvbiI6Ikxpc3QgZGlyZWN0b3JpZXMgYmVmb3JlIGZpbGVzIChgLS1ncm91cC1kaXJlY3Rvcmll
  cy1maXJzdGApLiIsInR5cGUiOiJib29sZWFuIn0sImhpZGUiOnsiZGVzY3JpcHRpb24iOiJIaWRlIG1hdGNoaW5nIG5hbWVzIChg
  LS1oaWRlYCkuIiwidHlwZSI6ImFycmF5IiwiaXRlbXMiOnsibWluTGVuZ3RoIjoxLCJ0eXBlIjoic3RyaW5nIn19LCJodW1hbiI6
  eyJkZXNjcmlwdGlvbiI6Ikh1bWFuLXJlYWRhYmxlIHNpemVzIChgLWhgKS4iLCJ0eXBlIjoiYm9vbGVhbiJ9LCJpZ25vcmUiOnsi
  ZGVzY3JpcHRpb24iOiJJZ25vcmUgbWF0Y2hpbmcgbmFtZXMgKGAtLWlnbm9yZWApLiIsInR5cGUiOiJhcnJheSIsIml0ZW1zIjp7
  Im1pbkxlbmd0aCI6MSwidHlwZSI6InN0cmluZyJ9fSwiaW5vZGUiOnsiZGVzY3JpcHRpb24iOiJQcmludCBpbm9kZSBudW1iZXJz
  IChgLWlgKS4iLCJ0eXBlIjoiYm9vbGVhbiJ9LCJsb25nIjp7ImRlc2NyaXB0aW9uIjoiTG9uZyBsaXN0aW5nIChgLWxgKS4iLCJ0
  eXBlIjoiYm9vbGVhbiJ9LCJub0dyb3VwIjp7ImRlc2NyaXB0aW9uIjoiTG9uZyBmb3JtYXQgd2l0aG91dCBncm91cCAoYC1nYCku
  IiwidHlwZSI6ImJvb2xlYW4ifSwibm9Pd25lciI6eyJkZXNjcmlwdGlvbiI6IkxvbmcgZm9ybWF0IHdpdGhvdXQgb3duZXIgKGAt
  b2ApLiIsInR5cGUiOiJib29sZWFuIn0sIm51bWVyaWNJZHMiOnsiZGVzY3JpcHRpb24iOiJVc2UgbnVtZXJpYyB1aWQvZ2lkIGFu
  ZCBsb25nIGZvcm1hdCAoYC1uYCkuIiwidHlwZSI6ImJvb2xlYW4ifSwib25lUGVyTGluZSI6eyJkZXNjcmlwdGlvbiI6Ik9uZSBl
  bnRyeSBwZXIgbGluZSAoYC0xYCkuIiwidHlwZSI6ImJvb2xlYW4ifSwicGF0aCI6eyJkZXNjcmlwdGlvbiI6IkFsaWFzIGZvciBh
  IHNpbmdsZSBlbGVtZW50IG9mIGBwYXRoc2AuIiwidHlwZSI6InN0cmluZyJ9LCJwYXRocyI6eyJkZXNjcmlwdGlvbiI6IlBhdGhz
  IHRvIGxpc3QuIERlZmF1bHQ6IFsnLiddLiIsInR5cGUiOiJhcnJheSIsIml0ZW1zIjp7Im1pbkxlbmd0aCI6MSwidHlwZSI6InN0
  cmluZyJ9fSwicXVvdGUiOnsiZGVzY3JpcHRpb24iOiJRdW90ZSBuYW1lcyB3aXRoIEMtc3R5bGUgZXNjYXBlcyAoYC1RYCkuIiwi
  dHlwZSI6ImJvb2xlYW4ifSwicmVjdXJzaXZlIjp7ImRlc2NyaXB0aW9uIjoiTGlzdCBzdWJkaXJlY3RvcmllcyByZWN1cnNpdmVs
  eSAoYC1SYCkuIiwidHlwZSI6ImJvb2xlYW4ifSwicmV2ZXJzZSI6eyJkZXNjcmlwdGlvbiI6IlJldmVyc2UgdGhlIHNvcnQgb3Jk
  ZXIgKGAtcmApLiIsInR5cGUiOiJib29sZWFuIn0sInNpemUiOnsiZGVzY3JpcHRpb24iOiJQcmludCBhbGxvY2F0ZWQgYmxvY2sg
  Y291bnRzIChgLXNgKS4iLCJ0eXBlIjoiYm9vbGVhbiJ9LCJzbGFzaCI6eyJkZXNjcmlwdGlvbiI6IkFwcGVuZCBgL2AgdG8gZGly
  ZWN0b3JpZXMgKGAtcGApLiIsInR5cGUiOiJib29sZWFuIn0sInNvcnRCeSI6eyJkZXNjcmlwdGlvbiI6IlNvcnQga2V5LiBEZWZh
  dWx0OiBuYW1lLiIsImFueU9mIjpbeyJjb25zdCI6Im5hbWUiLCJ0eXBlIjoic3RyaW5nIn0seyJjb25zdCI6InNpemUiLCJ0eXBl
  Ijoic3RyaW5nIn0seyJjb25zdCI6InRpbWUiLCJ0eXBlIjoic3RyaW5nIn0seyJjb25zdCI6Im5vbmUiLCJ0eXBlIjoic3RyaW5n
  In1dfSwidGltZVN0eWxlIjp7ImRlc2NyaXB0aW9uIjoiVGltZXN0YW1wIHN0eWxlIChgLS10aW1lLXN0eWxlYCkuIiwiYW55T2Yi
  Olt7ImNvbnN0IjoiZnVsbC1pc28iLCJ0eXBlIjoic3RyaW5nIn0seyJjb25zdCI6ImxvbmctaXNvIiwidHlwZSI6InN0cmluZyJ9
  LHsiY29uc3QiOiJpc28iLCJ0eXBlIjoic3RyaW5nIn0seyJjb25zdCI6ImxvY2FsZSIsInR5cGUiOiJzdHJpbmcifV19LCJ2ZXJz
  aW9uU29ydCI6eyJkZXNjcmlwdGlvbiI6Ik5hdHVyYWwgdmVyc2lvbiBzb3J0IChgLXZgKS4iLCJ0eXBlIjoiYm9vbGVhbiJ9fX0=
`);
export type ListingCollector = (job: Ro<{ path: ListingPath; view: ListingView }>) => Promise<string[]>;
