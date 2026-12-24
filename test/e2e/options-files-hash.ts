import { optionTables } from './misc-options.js';
import type { Table } from './misc-tables.js';

const Q1: string = `
[["hash, du and df cover multiple paths and flags",{"$setup":0},[{"input":{"algorithm":"sha512",\
"files":["alpha","bravo"]},"name":"hashes every file","tool":"hash","expect":{"check":{"$check":0}}},\
{"input":{"human":true,"paths":["alpha"],"total":true},"name":"reports file usage","tool":"du",\
"expect":{"stdoutContains":"alpha"}},{"input":{"all":true,"follow":true,"maxDepth":{"$value":0},\
"paths":["dir"]},"name":"reports recursive usage","tool":"du","expect":{"stdoutContains":"dir"}},\
{"input":{"inodes":true,"printType":true},"name":"reports inode usage","tool":"df",\
"expect":{"stdoutContains":"Inodes"}},{"input":{},"name":"reports filesystem usage","tool":"df",\
"expect":{"stdoutContains":"Filesystem"}},{"input":{},"name":"reports default usage","tool":"du",\
"expect":{"check":{"$check":1}}},{"input":{"oneFileSystem":true,"paths":["."]},"name":"stays on one \
filesystem","tool":"du","expect":{"stdoutContains":"."}},{"input":{"paths":[]},"name":"prints nothing for \
an empty path list","tool":"du","expect":{"stdoutEquals":""}}]]]
`;

const HOOKS: string = `
{"check":[{"lines":2},{"longer":0}],"setup":[{"entries":{"alpha":"a","bravo":"b","dir/a":"a"}}],\
"values":[1]}
`;

export const HASH_TABLES: readonly Table[] = optionTables(Q1, HOOKS);
