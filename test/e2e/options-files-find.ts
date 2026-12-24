import { optionTables } from './misc-options.js';
import type { Table } from './misc-tables.js';

const Q1: string = `
[["find covers hidden, depth, time, print0 and sort controls",{"$setup":0},[{"input":{"name":".hidden",\
"paths":["dir"]},"name":"finds a hidden file by name","tool":"find",\
"expect":{"stdoutContains":".hidden"}},{"input":{"maxDepth":{"$value":0},"minDepth":{"$value":0},\
"paths":["dir"]},"name":"limits depth on both ends","tool":"find","expect":{"check":{"$check":0}}},\
{"input":{"mmin":"-1","paths":["dir"]},"name":"filters by modification minutes","tool":"find",\
"expect":{"stdoutContains":"a"}},{"input":{"paths":["dir"],"sort":false},"name":"leaves output unsorted",\
"tool":"find","expect":{"check":{"$check":1}}},{"input":{},"name":"defaults to the sandbox root",\
"tool":"find","expect":{"stdoutContains":"dir"}},{"input":{"iname":"A","paths":["dir"]},"name":"finds a \
name case-insensitively","tool":"find","expect":{"stdoutContains":"a"}},{"input":{"paths":["dir"],\
"print0":true},"name":"prints NUL-terminated paths","tool":"find","expect":{"stdoutContains":"\\u0000"}},\
{"input":{"pathPattern":"**/sub","paths":["dir"]},"name":"matches a path pattern","tool":"find",\
"expect":{"stdoutContains":"sub"}},{"input":{"maxDepth":{"$value":1},"paths":["dir"]},"name":"prints only \
the root at depth zero","tool":"find","expect":{"stdoutContains":"dir"}},{"input":{"empty":true,\
"paths":["dir"]},"name":"finds empty directories","tool":"find","expect":{"stdoutContains":"empty"}},\
{"input":{"paths":["dir"],"size":"1"},"name":"filters by size","tool":"find",\
"expect":{"stdoutContains":"a"}},{"input":{"name":"nothing","paths":["dir"]},"name":"prints nothing \
without a match","tool":"find","expect":{"stdoutEquals":""}},{"input":{"follow":true,"paths":["dir"]},\
"name":"follows symlinks","tool":"find","expect":{"stdoutContains":"dir"}},{"input":{"paths":["dir"],\
"size":"-2"},"name":"filters by negative size","tool":"find","expect":{"stdoutContains":"a"}},\
{"input":{"paths":["dir"],"type":"l"},"name":"prints nothing for a symlink type","tool":"find",\
"expect":{"stdoutEquals":""}},{"input":{"mmin":"-1","paths":["dir"]},"name":"filters by recent minutes",\
"tool":"find","expect":{"stdoutContains":"a"}},{"input":{"paths":["dir"],"size":"1"},"name":"matches an \
exact size","tool":"find","expect":{"stdoutContains":"a"}}]]]
`;

const HOOKS: string = `
{"check":[{"hasLacks":["deep","dir/a"]},{"longer":0}],"setup":[{"entries":{"dir/.hidden":"x","dir/a":"x",\
"dir/sub/deep":"x","dir/empty":null}}],"values":[2,0]}
`;

export const FIND_TABLES: readonly Table[] = optionTables(Q1, HOOKS);
