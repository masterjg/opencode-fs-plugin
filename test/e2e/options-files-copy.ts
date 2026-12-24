import { optionTables } from './misc-options.js';
import type { Table } from './misc-tables.js';

const Q1: string = `
[["cp and mv cover verbose, noClobber, update and errors",{"$setup":0},[{"input":{"destination":"charlie",\
"sources":["alpha"],"verbose":true},"name":"cp reports verbose copies","tool":"cp",\
"expect":{"stdoutContains":"->"}},{"input":{"destination":"missing","sources":["alpha","bravo"]},\
"name":"cp requires a destination directory for multiple sources","tool":"cp","expect":"not-directory"},\
{"input":{"destination":"alpha","sources":["alpha"]},"name":"cp rejects copying a file onto itself",\
"tool":"cp","expect":"invalid"},{"input":{"destination":"delta","sources":["alpha"],"verbose":true},\
"name":"mv reports verbose moves","tool":"mv","expect":{"stdoutContains":"->"}},\
{"input":{"destination":"foxtrot","noClobber":true,"sources":["echo"]},"name":"mv keeps both files with \
noClobber","tool":"mv","expect":{"exists":[{"path":"echo","value":true}]}},\
{"input":{"destination":"missing-dest","sources":["echo","foxtrot"]},"name":"mv requires a destination \
directory for multiple sources","tool":"mv","expect":"not-directory"},{"input":{"destination":"new",\
"sources":["delta"],"update":true},"name":"mv skips older sources with update","tool":"mv",\
"expect":{"before":{"$before":0},"exists":[{"path":"delta","value":true}]}},\
{"input":{"destination":"delta","sources":["delta"]},"name":"rejects moving a file onto itself",\
"tool":"mv","expect":{"before":{"$before":1},"error":"invalid"}}]]]
`;

const HOOKS: string = `
{"before":[{"entries":{"delta":"d","new":"new"},"future":{"new":10000}},{"entries":{"delta":"d"}}],\
"setup":[{"entries":{"alpha":"a","bravo":"b","echo":"e","foxtrot":"f"}}]}
`;

export const COPY_TABLES: readonly Table[] = optionTables(Q1, HOOKS);
