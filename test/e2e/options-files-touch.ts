import { optionTables } from './misc-options.js';
import type { Table } from './misc-tables.js';

const Q1: string = `
[["touch and truncate cover no-follow, references and no-create",{"$setup":0},\
[{"input":{"noDereference":true,"paths":["link"]},"name":"touches a symlink without following",\
"tool":"touch","expect":{}},{"input":{"accessOnly":true,"paths":["alpha"],"reference":"alpha"},\
"name":"touches access time from a reference","tool":"touch","expect":{}},{"input":{"paths":["alpha"],\
"timestamp":"01020304"},"name":"touches a partial timestamp","tool":"touch","expect":{}},\
{"input":{"paths":["alpha"],"timestamp":"9912312359"},"name":"touches the end-of-century timestamp",\
"tool":"touch","expect":{}},{"input":{"noCreate":true,"paths":["missing"]},"name":"skips a missing path \
without create","tool":"touch","expect":{}},{"input":{"noDereference":true,"paths":["alpha"],"size":"1"},\
"name":"truncates a symlink without following","tool":"truncate","expect":{}},{"input":{"paths":["alpha"],\
"reference":"ref"},"name":"truncates to a reference size","tool":"truncate","expect":{}},\
{"input":{"noCreate":true,"paths":["missing"],"size":"1"},"name":"skips a missing path without create",\
"tool":"truncate","expect":{}},{"input":{"paths":["alpha"],"size":"+1"},"name":"grows a file by a \
relative size","tool":"truncate","expect":{}}]]]
`;

const HOOKS: string = `
{"setup":[{"entries":{"alpha":"12345","link":{"symlink":"alpha"},"ref":"123"}}]}
`;

export const TOUCH_TABLES: readonly Table[] = optionTables(Q1, HOOKS);
