import { defineDecodedSuite } from './misc-options.js';

const Q1: string = `
{"title":"find","cases":[{"input":{"name":"*.txt","paths":["dir"]},"name":"finds by name, type, size, \
time, depth, perm and newer","tool":"find","expect":{"before":{"$before":0},"stdoutContains":"a.txt"}},\
{"input":{"paths":["dir"],"type":"d"},"name":"finds directories by type","tool":"find",\
"expect":{"before":{"$before":1},"stdoutContains":"dir/sub"}},{"input":{"paths":["dir"],"size":"+1"},\
"name":"finds by size","tool":"find","expect":{"before":{"$before":2},"stdoutContains":"a.txt"}},\
{"input":{"mtime":"+1","paths":["dir"]},"name":"finds by modification time","tool":"find",\
"expect":{"before":{"$before":3},"stdoutContains":"a.txt"}},{"input":{"maxDepth":{"$value":0},\
"paths":["dir"]},"name":"respects maxDepth","tool":"find","expect":{"before":{"$before":4},\
"check":{"$check":0}}},{"input":{"paths":["dir"],"perm":"644"},"name":"finds by permission bits",\
"tool":"find","expect":{"before":{"$before":5},"stdoutContains":"a.txt"}},{"input":{"newer":"dir/a.txt",\
"paths":["dir"]},"name":"finds entries newer than a file","tool":"find","expect":{"before":{"$before":6},\
"stdoutContains":"b.log"}},{"input":{"name":"*.txt","paths":["dir"],"print0":true},"name":"separates \
results with NUL bytes","tool":"find","expect":{"before":{"$before":7},"stdoutContains":"\\u0000"}},\
{"input":{"empty":true,"paths":["dir"]},"name":"finds empty files and directories","tool":"find",\
"expect":{"before":{"$before":8},"stdoutContains":"sub"}}]}
`;

const HOOKS: string = `
{"before":[{"entries":{"dir":null,"dir/a.txt":"12345","dir/b.log":"x","dir/sub":null},\
"utimes":{"dir/a.txt":1577836800000}},{"entries":{"dir":null,"dir/a.txt":"12345","dir/b.log":"x",\
"dir/sub":null},"utimes":{"dir/a.txt":1577836800000}},{"entries":{"dir":null,"dir/a.txt":"12345",\
"dir/b.log":"x","dir/sub":null},"utimes":{"dir/a.txt":1577836800000}},{"entries":{"dir":null,\
"dir/a.txt":"12345","dir/b.log":"x","dir/sub":null},"utimes":{"dir/a.txt":1577836800000}},\
{"entries":{"dir":null,"dir/a.txt":"12345","dir/b.log":"x","dir/sub":null},\
"utimes":{"dir/a.txt":1577836800000}},{"entries":{"dir":null,"dir/a.txt":"12345","dir/b.log":"x",\
"dir/sub":null},"utimes":{"dir/a.txt":1577836800000}},{"entries":{"dir":null,"dir/a.txt":"12345",\
"dir/b.log":"x","dir/sub":null},"utimes":{"dir/a.txt":1577836800000}},{"entries":{"dir":null,\
"dir/a.txt":"12345","dir/b.log":"x","dir/sub":null},"utimes":{"dir/a.txt":1577836800000}},\
{"entries":{"dir":null,"dir/a.txt":"12345","dir/b.log":"x","dir/sub":null},\
"utimes":{"dir/a.txt":1577836800000}}],"check":[{"lacks":"a.txt"}],"values":[0]}
`;

defineDecodedSuite(Q1, HOOKS);
