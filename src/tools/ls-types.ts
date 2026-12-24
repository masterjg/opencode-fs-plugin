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
{"additionalProperties":false,"type":"object","properties":{"all":{"description":"Include hidden entries \
and \`.\`/\`..\` (\`-a\`).","type":"boolean"},"almostAll":{"description":"Include hidden entries but not \
\`.\`/\`..\` (\`-A\`).","type":"boolean"},"classify":{"description":"Append file type indicators \
(\`-F\`).","type":"boolean"},"directory":{"description":"List directories themselves, not their contents \
(\`-d\`).","type":"boolean"},"extensionSort":{"description":"Sort by extension (\`-X\`).",\
"type":"boolean"},"fullTime":{"description":"Full ISO timestamps (\`--full-time\`).","type":"boolean"},\
"groupDirectoriesFirst":{"description":"List directories before files (\`--group-directories-first\`).",\
"type":"boolean"},"hide":{"description":"Hide matching names (\`--hide\`).","type":"array",\
"items":{"minLength":1,"type":"string"}},"human":{"description":"Human-readable sizes (\`-h\`).",\
"type":"boolean"},"ignore":{"description":"Ignore matching names (\`--ignore\`).","type":"array",\
"items":{"minLength":1,"type":"string"}},"inode":{"description":"Print inode numbers (\`-i\`).",\
"type":"boolean"},"long":{"description":"Long listing (\`-l\`).","type":"boolean"},\
"noGroup":{"description":"Long format without group (\`-g\`).","type":"boolean"},\
"noOwner":{"description":"Long format without owner (\`-o\`).","type":"boolean"},\
"numericIds":{"description":"Use numeric uid/gid and long format (\`-n\`).","type":"boolean"},\
"onePerLine":{"description":"One entry per line (\`-1\`).","type":"boolean"},"path":{"description":"Alias \
for a single element of \`paths\`.","type":"string"},"paths":{"description":"Paths to list. Default: \
['.'].","type":"array","items":{"minLength":1,"type":"string"}},"quote":{"description":"Quote names with \
C-style escapes (\`-Q\`).","type":"boolean"},"recursive":{"description":"List subdirectories recursively \
(\`-R\`).","type":"boolean"},"reverse":{"description":"Reverse the sort order (\`-r\`).",\
"type":"boolean"},"size":{"description":"Print allocated block counts (\`-s\`).","type":"boolean"},\
"slash":{"description":"Append \`/\` to directories (\`-p\`).","type":"boolean"},\
"sortBy":{"description":"Sort key. Default: name.","anyOf":[{"const":"name","type":"string"},\
{"const":"size","type":"string"},{"const":"time","type":"string"},{"const":"none","type":"string"}]},\
"timeStyle":{"description":"Timestamp style (\`--time-style\`).","anyOf":[{"const":"full-iso",\
"type":"string"},{"const":"long-iso","type":"string"},{"const":"iso","type":"string"},{"const":"locale",\
"type":"string"}]},"versionSort":{"description":"Natural version sort (\`-v\`).","type":"boolean"}}}
`);
export type ListingCollector = (job: Ro<{ path: ListingPath; view: ListingView }>) => Promise<string[]>;
