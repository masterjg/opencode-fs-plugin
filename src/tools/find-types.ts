import type { Ctx, RunContext } from '../core/types.js';
import { decodeSchema } from '../core/json-schema.js';
import type { fs } from '../core/runtime.js';
import type { Patterns } from './find-match.js';
import type { Ro } from '../core/readonly.js';
import type { SchemaInput } from '../core/schema-input.js';
import type { TSchema } from '@sinclair/typebox';
export type MatchAction = 'print' | 'delete' | 'trash';
export type FileStats = Awaited<ReturnType<typeof fs.lstat>>;
export type Match = { depth: number; full: string }
  & { isRoot: boolean; requested: string }
  & { root: string; stats: FileStats };
export type Scan = { readonly ctx: Ctx; readonly input: Ro<Input> }
  & { readonly patterns: Patterns };
export type ReferenceRequest = Readonly<{ ctx: Pick<RunContext, 'permission' | 'sandbox'>; reference: string }>;
type InputSchemaSpec = `
action:l(print|delete|trash)?
empty:b?
follow:b?
fstype:s?
gid:i?
group:s?
ilname:s?
iname:s?
inum:i?
iregex:s?
links:s?
lname:s?
maxDepth:i?
minDepth:i?
mmin:s?
mtime:s?
name:s?
newer:s?
newerXY:s?
path:s?
pathPattern:s?
paths:s[]?
perm:s?
print0:b?
printf:s?
recursive:b?
regex:s?
samefile:s?
size:s?
sort:b?
type:l(f|d|l|p|s)?
uid:i?
user:s?
`;
type InputSchemaInput = SchemaInput<InputSchemaSpec>;
export const inputSchema: TSchema = decodeSchema(`
{"additionalProperties":false,"type":"object","properties":{"action":{"description":"What to do with \
matches. Default \`print\`. \`delete\`/\`trash\` are destructive and assert \`fs_rm\`/\`fs_trash\`; the \
starting directory itself is never removed.","anyOf":[{"const":"print","type":"string"},{"const":"delete",\
"type":"string"},{"const":"trash","type":"string"}]},"empty":{"description":"Empty files or directories \
(\`-empty\`).","type":"boolean"},"follow":{"description":"Follow symlinks (\`-L\`).","type":"boolean"},\
"fstype":{"description":"Filesystem type, e.g. ext4, tmpfs, nfs (\`-fstype\`).","type":"string"},\
"gid":{"description":"Numeric group gid (\`-gid\`).","minimum":0,"type":"integer"},\
"group":{"description":"Group name or gid (\`-group\`).","type":"string"},\
"ilname":{"description":"Case-insensitive symlink target glob (\`-ilname\`).","type":"string"},\
"iname":{"description":"Case-insensitive filename glob (\`-iname\`).","type":"string"},\
"inum":{"minimum":0,"description":"Exact inode number (\`-inum\`).","type":"integer"},\
"iregex":{"description":"Case-insensitive full-path regex (\`-iregex\`).","type":"string"},\
"links":{"description":"Hard-link count expression, e.g. +1 (\`-links\`).","type":"string"},\
"lname":{"description":"Symlink target glob (\`-lname\`).","type":"string"},"maxDepth":{"minimum":0,\
"description":"Maximum depth (\`-maxdepth\`).","type":"integer"},"minDepth":{"description":"Minimum depth \
(\`-mindepth\`).","minimum":0,"type":"integer"},"mmin":{"description":"Modification age in minutes \
(\`-mmin\`).","type":"string"},"mtime":{"description":"Modification age in days, e.g. +7 (\`-mtime\`).",\
"type":"string"},"name":{"description":"Filename glob (\`-name\`).","type":"string"},\
"newer":{"description":"Only entries newer than this file (\`-newer\`).","type":"string"},\
"newerXY":{"description":"GNU -newerXY expression as XY:path, e.g. mm:/tmp/ref.","type":"string"},\
"path":{"description":"Alias for a single element of \`paths\`.","type":"string"},\
"pathPattern":{"description":"Path glob (\`-path\`).","type":"string"},"paths":{"description":"Starting \
paths. Default: ['.'].","type":"array","items":{"minLength":1,"type":"string"}},\
"perm":{"description":"Octal permission mode (\`-perm\`).","type":"string"},\
"print0":{"description":"NUL-separated output (\`-print0\`).","type":"boolean"},\
"printf":{"description":"Per-match format string (\`-printf\`).","type":"string"},\
"recursive":{"description":"Delete matched directories recursively (\`action: delete\` only).",\
"type":"boolean"},"regex":{"description":"Full-path regular expression (\`-regex\`).","type":"string"},\
"samefile":{"description":"Same device and inode as this path (\`-samefile\`).","type":"string"},\
"size":{"description":"Size expression, e.g. +10k or -1M (\`-size\`).","type":"string"},\
"sort":{"description":"Sort results lexically. Default: true.","type":"boolean"},\
"type":{"description":"Entry type (\`-type\`).","anyOf":[{"const":"f","type":"string"},{"const":"d",\
"type":"string"},{"const":"l","type":"string"},{"const":"p","type":"string"},{"const":"s",\
"type":"string"}]},"uid":{"minimum":0,"description":"Numeric owner uid (\`-uid\`).","type":"integer"},\
"user":{"description":"Owner name or uid (\`-user\`).","type":"string"}}}
`);
export type Input = InputSchemaInput;
