import { registerOptionTables } from './misc-options.js';

const Q1: string = `
[["sed covers print, quiet, flags and in-place errors",{"$setup":0},[{"input":{"quiet":true,\
"script":"s/a/b/p"},"name":"prints only substituted lines","tool":"sed","expect":{"stdin":"a\\nc\\n",\
"stdoutEquals":"b\\n"}},{"input":{"script":"s/a"},"name":"rejects an incomplete substitution",\
"tool":"sed","expect":{"error":"unsupported","stdin":"a"}},{"input":{"script":"s/A/x/gi"},"name":"honours \
the global insensitive flags","tool":"sed","expect":{"stdin":"aA\\n","stdoutEquals":"xx\\n"}},\
{"input":{"inPlace":true,"paths":["alpha"],"script":"s/a/b/"},"name":"edits a file in place","tool":"sed",\
"expect":{"file":{"content":"b\\n","path":"alpha"}}}]],["pipe covers input, sink and append",{"$setup":1},\
[{"input":{"input":"b\\na\\n","stages":[{"tool":"sort"}]},"name":"sorts piped input","tool":"pipe",\
"expect":{"stdoutEquals":"a\\nb\\n"}},{"input":{"stages":[{"tool":"cp"}]},"name":"rejects a non-pipeable \
stage","tool":"pipe","expect":"unsupported"},{"input":{"input":"abc",\
"stages":[{"args":{"algorithm":"sha256"},"tool":"hash"}]},"name":"routes input through a hash sink",\
"tool":"pipe","expect":{"stdoutMatches":{"$regexp":["^ba7816bf","u"]}}},\
{"input":{"stages":[{"args":{"pattern":"x"},"tool":"grep"}]},"name":"rejects a pipe without input",\
"tool":"pipe","expect":"invalid"},{"input":{"append":true,"input":"new","output":"out",\
"stages":[{"tool":"cat"}]},"name":"appends output to a file","tool":"pipe",\
"expect":{"before":{"$before":0},"file":{"content":"oldnew","path":"out"}}}]]]
`;

const HOOKS: string = `
{"before":[{"entries":{"out":"old"}}],"setup":[{"entries":{"alpha":"a\\n"}},{}]}
`;

registerOptionTables(Q1, HOOKS);
