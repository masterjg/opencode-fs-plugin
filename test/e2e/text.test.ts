import { defineDecodedSuite } from './misc-options.js';

const Q1: string = `
{"title":"text, sort, sed and pipe tools","cases":[{"input":{"paths":["a"]},"name":"prints a plain file",\
"tool":"cat","expect":{"before":{"$before":0},"stdoutEquals":"one\\n\\nthree\\n"}},\
{"input":{"number":true,"paths":["a"],"showEnds":true,"squeezeBlank":true},"name":"numbers, squeezes \
blank lines and marks ends","tool":"cat","expect":{"before":{"$before":1},"check":{"$check":0},\
"stdoutContains":"1  one$"}},{"input":{"numberNonBlank":true},"name":"numbers non-blank stdin lines",\
"tool":"cat","expect":{"stdin":"a\\n\\nb","stdoutContains":"2  b"}},{"input":{"squeezeBlank":true},\
"name":"squeezes blank stdin lines","tool":"cat","expect":{"stdin":"a\\n\\n\\nb\\n",\
"stdoutEquals":"a\\n\\nb\\n"}},{"input":{"lines":{"$value":0},"paths":["a"]},"name":"takes the first \
lines","tool":"head","expect":{"before":{"$before":2},"stdoutEquals":"1\\n2\\n"}},\
{"input":{"bytes":{"$value":1},"paths":["a"]},"name":"takes the first bytes","tool":"head",\
"expect":{"before":{"$before":3},"stdoutEquals":"1\\n2"}},{"input":{"lines":{"$value":0},"paths":["a"]},\
"name":"takes the last lines","tool":"tail","expect":{"before":{"$before":4},"stdoutEquals":"4\\n5\\n"}},\
{"input":{"fromStart":true,"lines":{"$value":1},"paths":["a"]},"name":"counts from the start",\
"tool":"tail","expect":{"before":{"$before":5},"stdoutEquals":"3\\n4\\n5\\n"}},\
{"input":{"bytes":{"$value":0},"paths":["a"]},"name":"takes the last bytes","tool":"tail",\
"expect":{"before":{"$before":6},"stdoutEquals":"5\\n"}},{"input":{"lines":{"$value":2},"paths":["a","a"],\
"verbose":true},"name":"marks several input files","tool":"head","expect":{"before":{"$before":7},\
"stdoutContains":"==> a <=="}},{"input":{"lines":{"$value":0}},"name":"tails stdin","tool":"tail",\
"expect":{"stdin":"1\\n2\\n3","stdoutEquals":"2\\n3"}},{"input":{"fromStart":true,"lines":{"$value":0}},\
"name":"ignores fromStart when reading a raw stream","tool":"tail","expect":{"stdin":"1\\n2\\n3",\
"stdoutEquals":"2\\n3"}},{"input":{"paths":["a"]},"name":"reports the default counts","tool":"wc",\
"expect":{"before":{"$before":8},"stdoutContains":"2"}},{"input":{"chars":true,"lines":true,\
"maxLineLength":true,"paths":["a"]},"name":"selects lines, chars and max line length","tool":"wc",\
"expect":{"before":{"$before":9},"stdoutContains":"a"}},{"input":{"lines":true,"paths":["a","a"]},\
"name":"reports a total for repeated files","tool":"wc","expect":{"before":{"$before":10},\
"stdoutContains":"total"}},{"input":{"words":true},"name":"counts words from stdin","tool":"wc",\
"expect":{"stdin":"a b","stdoutTrimEquals":"2"}},{"input":{},"name":"treats empty stdin as zero",\
"tool":"wc","expect":{"check":{"$check":1},"stdin":""}},{"input":{},"name":"counts a blank stdin line",\
"tool":"wc","expect":{"check":{"$check":2},"stdin":"  \\n"}},{"input":{"content":"hello","paths":["a",\
"b"]},"name":"writes content to every file and stdout","tool":"tee","expect":{"file":{"content":"hello",\
"path":"a"},"stdoutEquals":"hello"}},{"input":{"append":true,"content":"!","paths":["a"]},"name":"appends \
content","tool":"tee","expect":{"before":{"$before":11},"file":{"content":"hello!","path":"a"}}},\
{"input":{"paths":[]},"name":"rejects an empty paths list","tool":"tee","expect":"invalid"}]}
`;

const HOOKS: string = `
{"before":[{"entries":{"a":"one\\n\\nthree\\n"}},{"entries":{"a":"one\\n\\nthree\\n"}},\
{"entries":{"a":"1\\n2\\n3\\n4\\n5\\n"}},{"entries":{"a":"1\\n2\\n3\\n4\\n5\\n"}},\
{"entries":{"a":"1\\n2\\n3\\n4\\n5\\n"}},{"entries":{"a":"1\\n2\\n3\\n4\\n5\\n"}},\
{"entries":{"a":"1\\n2\\n3\\n4\\n5\\n"}},{"entries":{"a":"1\\n2\\n3\\n4\\n5\\n"}},{"entries":{"a":"one \
two\\nthree\\n"}},{"entries":{"a":"one two\\nthree\\n"}},{"entries":{"a":"one two\\nthree\\n"}},\
{"entries":{"a":"hello"}}],"check":[{"noBlankLine":true},{"wcColumns":["0","0","0"]},{"wcColumns":["1",\
"0","3"]}],"values":[2,3,1]}
`;

defineDecodedSuite(Q1, HOOKS);
