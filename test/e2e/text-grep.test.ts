import { defineDecodedSuite } from './misc-options.js';

const Q1: string = `
{"title":"greps files and stdin with common flags","cases":[{"input":{"paths":["main"],"pattern":"Error"},\
"name":"finds a literal match","tool":"grep","expect":{"stdoutContains":"Error two"}},\
{"input":{"ignoreCase":true,"lineNumbers":true,"paths":["main","second"],"pattern":"error"},\
"name":"ignores case with line numbers","tool":"grep","expect":{"stdoutContains":"main:2"}},\
{"input":{"invert":true,"paths":["main"],"pattern":"Error"},"name":"inverts the match","tool":"grep",\
"expect":{"stdoutContains":"one"}},{"input":{"count":true,"ignoreCase":true,"paths":["main"],\
"pattern":"e"},"name":"counts matches","tool":"grep","expect":{"stdoutContains":"3"}},\
{"input":{"filesWithMatches":true,"ignoreCase":true,"paths":["main","second"],"pattern":"error"},\
"name":"lists files with matches","tool":"grep","expect":{"stdoutContains":"second"}},\
{"input":{"filesWithoutMatch":true,"paths":["main","second"],"pattern":"zzz"},"name":"lists files without \
matches","tool":"grep","expect":{"stdoutContains":"main"}},{"input":{"onlyMatching":true,"paths":["main"],\
"pattern":"Error"},"name":"prints only the match","tool":"grep","expect":{"stdoutContains":"Error"}},\
{"input":{"paths":["main"],"pattern":"one","word":true},"name":"matches whole words","tool":"grep",\
"expect":{"stdoutContains":"one"}},{"input":{"line":true,"paths":["main"],"pattern":"one"},\
"name":"matches whole lines","tool":"grep","expect":{"stdoutContains":"one"}},{"input":{"fixed":true,\
"paths":["main"],"pattern":"Error t"},"name":"matches a fixed string","tool":"grep",\
"expect":{"stdoutContains":"Error two"}},{"input":{"context":{"$value":0},"paths":["main"],\
"pattern":"Error"},"name":"includes context lines","tool":"grep","expect":{"stdoutContains":"one"}},\
{"input":{"ignoreCase":true,"paths":["."],"pattern":"error","recursive":true},"name":"recurses through \
directories","tool":"grep","expect":{"stdoutContains":"second"}},{"input":{"pattern":"x"},"name":"greps \
stdin","tool":"grep","expect":{"stdin":"x\\ny\\n","stdoutEquals":"x\\n"}},{"input":{"paths":["main"],\
"pattern":"["},"name":"rejects an invalid pattern","tool":"grep","expect":"invalid"}]}
`;

const HOOKS: string = `
{"setup":[{"entries":{"main":"one\\nError two\\nthree\\n","second":"error\\n"}}],"values":[1]}
`;

defineDecodedSuite(Q1, HOOKS);
