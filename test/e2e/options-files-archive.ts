import { optionTables } from './misc-options.js';
import type { Table } from './misc-tables.js';

const Q1: string = `
[["gzip, mktemp and trash cover force, suffix and collisions",{"$setup":0},[{"input":{"keep":true,\
"paths":["alpha"]},"name":"keeps the source file","tool":"gzip","expect":{}},{"input":{"force":true,\
"paths":["alpha"]},"name":"overwrites an existing archive with force","tool":"gzip",\
"expect":{"before":{"$before":0}}},{"input":{},"name":"rejects gzip without paths","tool":"gzip",\
"expect":"invalid"},{"input":{},"name":"rejects gunzip without paths","tool":"gunzip","expect":"invalid"},\
{"input":{"paths":["one/same","two/same"]},"name":"resolves trash collisions","tool":"trash",\
"expect":{"before":{"$before":1},"check":{"$check":0}}},{"input":{"suffix":".suf","template":"x.XXX",\
"tmpdir":"."},"name":"creates a suffixed temporary file","tool":"mktemp","expect":{"check":{"$check":1}}},\
{"input":{"directory":true,"template":"d.XXX","tmpdir":"."},"name":"creates a temporary directory",\
"tool":"mktemp","expect":{"check":{"$check":2}}},{"input":{"template":"bad","tmpdir":"."},"name":"rejects \
a template without a random run","tool":"mktemp","expect":"invalid"}]]]
`;

const HOOKS: string = `
{"before":[{"entries":{"a.gz":"old"}},{"entries":{"one/same":"1","two/same":"2"},"dataHome":true}],\
"check":[{"trash":["same","same.1"]},{"has":".suf"},{"exists":true}],"setup":[{"entries":{"alpha":"a"}}]}
`;

export const ARCHIVE_TABLES: readonly Table[] = optionTables(Q1, HOOKS);
