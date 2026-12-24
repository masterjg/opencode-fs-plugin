import { registerOptionTables } from './misc-options.js';

const Q1: string = `
[["grep covers include/exclude, binary, max-count and errors",{"$setup":0},[{"input":{"include":["*.txt"],\
"paths":["dir"],"pattern":"hit","recursive":true},"name":"includes only matching names","tool":"grep",\
"expect":{"check":{"$check":0}}},{"input":{"include":["*.txt"],"paths":["dir/b.log"],"pattern":"hit"},\
"name":"skips a file outside the include list","tool":"grep","expect":{"stdoutEquals":""}},\
{"input":{"exclude":["*.log"],"paths":["dir"],"pattern":"hit","recursive":true},"name":"excludes matching \
names","tool":"grep","expect":{"check":{"$check":1}}},{"input":{"count":true,"maxCount":{"$value":0},\
"paths":["dir/a.txt"],"pattern":"hit"},"name":"limits counted matches","tool":"grep",\
"expect":{"stdoutContains":"1"}},{"input":{"paths":["bin"],"pattern":"hit"},"name":"reports binary files",\
"tool":"grep","expect":{"stdoutContains":"Binary file"}},{"input":{"before":{"$value":0},\
"lineNumbers":true,"paths":["dir/context.txt"],"pattern":"hit"},"name":"shows leading context",\
"tool":"grep","expect":{"stdoutContains":"-"}},{"input":{"after":{"$value":0},"paths":["dir/context.txt"],\
"pattern":"hit"},"name":"shows trailing context","tool":"grep","expect":{"stdoutContains":"three"}},\
{"input":{"paths":["dir"],"pattern":"hit"},"name":"rejects a directory without recursive","tool":"grep",\
"expect":"not-file"},{"input":{"noMessages":true,"paths":["missing"],"pattern":"hit"},"name":"suppresses \
missing path messages","tool":"grep","expect":{}}]]]
`;

const HOOKS: string = `
{"check":[{"hasLacks":["a.txt","b.log"]},{"lacks":"b.log"}],\
"setup":[{"entries":{"bin":"\\u0000\\u0001hit","dir/a.txt":"hit\\nhit\\n","dir/b.log":"hit\\n",\
"dir/context.txt":"one\\nhit\\nthree\\n"}}],"values":[1]}
`;

registerOptionTables(Q1, HOOKS);
