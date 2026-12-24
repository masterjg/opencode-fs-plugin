import { optionTables } from './misc-options.js';
import type { Table } from './misc-tables.js';

const Q1: string = `
[["ls covers hidden, sort, recursive, links and type markers",{"$setup":0},[{"input":{"almostAll":true,\
"sortBy":"none"},"name":"lists almost all entries","tool":"ls","expect":{"check":{"$check":0}}},\
{"input":{"classify":true,"long":true},"name":"marks entry types","tool":"ls",\
"expect":{"check":{"$check":1}}},{"input":{"all":true,"recursive":true},"name":"recurses into \
directories","tool":"ls","expect":{"stdoutContains":"dir"}},{"input":{"directory":true,"paths":["dir"]},\
"name":"lists a directory itself","tool":"ls","expect":{"stdoutContains":"dir"}},\
{"input":{"sortBy":"time"},"name":"sorts by time","tool":"ls","expect":{"stdoutContains":"alpha"}},\
{"input":{"inode":true},"name":"shows inode numbers","tool":"ls","expect":{"stdoutContains":"alpha"}}]],\
["stat covers follow, escapes and filesystem output",{"$setup":1},[{"input":{"follow":true,\
"paths":["link"]},"name":"follows a symlink","tool":"stat","expect":{"stdoutContains":"regular file"}},\
{"input":{"format":"\\\\n\\\\t\\\\\\\\%n","paths":["alpha"]},"name":"interprets format escapes",\
"tool":"stat","expect":{"stdoutContains":"\\n\\t\\\\alpha"}},{"input":{"filesystem":true,\
"paths":["alpha"]},"name":"prints filesystem information","tool":"stat",\
"expect":{"stdoutContains":"Inodes"}}]]]
`;

const HOOKS: string = `
{"check":[{"hasLacks":[".hidden"," ."]},{"markers":["link@","dir/","run*"]}],\
"setup":[{"entries":{"alpha":"a","dir":null,"link":{"symlink":"alpha"},".hidden":"h","run":"x"},\
"chmod":{"run":493}},{"entries":{"alpha":"x","link":{"symlink":"alpha"}}}]}
`;

export const LS_TABLES: readonly Table[] = optionTables(Q1, HOOKS);
