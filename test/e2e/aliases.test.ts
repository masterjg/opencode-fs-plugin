import { defineDecodedSuite } from './misc-options.js';

const Q1: string = `
{"title":"alias cases","cases":[{"input":{"path":"a.txt"},"name":"stat accepts path","tool":"stat",\
"expect":{"metadata":{"paths":["a.txt"]},"stdoutContains":"a.txt"}},{"input":{},"name":"stat rejects an \
empty path list","tool":"stat","expect":"invalid"},{"input":{"path":"a.txt"},"name":"ls accepts path",\
"tool":"ls","expect":{"stdoutContains":"a.txt"}},{"input":{"path":"a.txt"},"name":"cat accepts path",\
"tool":"cat","expect":{"stdoutEquals":"hello\\n"}},{"input":{"name":"a.txt","path":"."},"name":"find \
accepts path","tool":"find","expect":{"stdoutContains":"a.txt"}},{"input":{"content":"new\\n",\
"path":"new.txt"},"name":"tee accepts path with content","tool":"tee",\
"expect":{"file":{"content":"new\\n","path":"new.txt"}}},{"input":{"content":"pass\\n"},"name":"tee \
accepts content without paths","tool":"tee","expect":{"metadata":{"files":[]},"stdoutEquals":"pass\\n"}},\
{"input":{"paths":["a.txt"]},"name":"hash accepts paths","tool":"hash",\
"expect":{"stdoutMatches":{"$regexp":["[0-9a-f]{64}","u"]}}},{"input":{"path":"a.txt"},"name":"hash \
accepts path","tool":"hash","expect":{"stdoutMatches":{"$regexp":["[0-9a-f]{64}","u"]}}},\
{"input":{"files":["a.txt"]},"name":"hash accepts files","tool":"hash",\
"expect":{"stdoutMatches":{"$regexp":["[0-9a-f]{64}","u"]}}},{"input":{},"name":"hash reads stdin when no \
files are given","tool":"hash","expect":{"stdin":"hello\\n","stdoutContains":"  -"}},\
{"input":{"paths":["d1","d2"]},"name":"mkdir creates every paths entry","tool":"mkdir",\
"expect":{"exists":[{"path":"d1","value":true},{"path":"d2","value":true}],"metadata":{"created":true,\
"paths":["d1","d2"]}}},{"input":{"path":"d1","paths":["d2"]},"name":"mkdir rejects path combined with \
paths","tool":"mkdir","expect":"invalid"},{"input":{},"name":"mkdir rejects an empty request",\
"tool":"mkdir","expect":"invalid"},{"input":{"destination":"b.txt","source":"a.txt"},"name":"cp accepts \
source","tool":"cp","expect":{"file":{"content":"hello\\n","path":"b.txt"}}},\
{"input":{"destination":"b.txt"},"name":"cp rejects an empty source list","tool":"cp","expect":"invalid"},\
{"input":{"destination":"d.txt","source":"c.txt"},"name":"mv accepts source","tool":"mv",\
"expect":{"before":{"$before":0},"exists":[{"path":"c.txt","value":false}],"file":{"content":"move\\n",\
"path":"d.txt"}}},{"input":{"destination":"d.txt"},"name":"mv rejects an empty source list","tool":"mv",\
"expect":"invalid"},{"input":{"destination":"link","source":"a.txt","symbolic":true},"name":"ln accepts \
source","tool":"ln","expect":{"symlink":{"path":"link","target":"a.txt"}}},\
{"input":{"destination":"link"},"name":"ln rejects an empty source list","tool":"ln","expect":"invalid"}]}
`;

const HOOKS: string = `
{"before":[{"entries":{"c.txt":"move\\n"}}],"setup":[{"entries":{"a.txt":"hello\\n",\
"g.txt":"one\\ntwo\\n"}}]}
`;

defineDecodedSuite(Q1, HOOKS);
