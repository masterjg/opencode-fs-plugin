import { registerOptionTables } from './misc-options.js';

const Q1: string = `
[["wc covers every flag and multiple totals",{"$setup":0},[{"input":{"bytes":true,"chars":true,\
"lines":true,"maxLineLength":true,"paths":["alpha"],"words":true},"name":"counts every requested metric",\
"tool":"wc","expect":{"stdoutContains":"alpha"}},{"input":{"bytes":true,"paths":["alpha","alpha"]},\
"name":"prints a total for repeated paths","tool":"wc","expect":{"stdoutContains":"total"}},\
{"input":{"chars":true},"name":"counts characters from stdin","tool":"wc","expect":{"stdin":"abc",\
"stdoutTrimEquals":"3"}}]],["tee reads stdin, appends and rejects empty input",{"$setup":1},\
[{"input":{"paths":["alpha"]},"name":"reads stdin and writes the file","tool":"tee",\
"expect":{"file":{"content":"stdin","path":"alpha"},"stdin":"stdin","stdoutEquals":"stdin"}},\
{"input":{"append":true,"content":"!","paths":["alpha"]},"name":"appends content","tool":"tee",\
"expect":{"before":{"$before":0},"file":{"content":"stdin!","path":"alpha"}}}]],["sort covers blanks, \
fields, numeric fallback and missing stdin",{"$setup":2},[{"input":{"ignoreLeadingBlanks":true},\
"name":"ignores leading blanks","tool":"sort","expect":{"stdin":" b\\n a\\n","stdoutEquals":" a\\n \
b\\n"}},{"input":{"field":{"$value":0},"separator":":"},"name":"sorts by a custom separator",\
"tool":"sort","expect":{"stdin":"x:2\\ny:1\\n","stdoutEquals":"y:1\\nx:2\\n"}},\
{"input":{"field":{"$value":0}},"name":"sorts by a space-separated field","tool":"sort",\
"expect":{"stdin":"x 2\\ny 1\\n","stdoutEquals":"y 1\\nx 2\\n"}},{"input":{"numeric":true},"name":"falls \
back to numeric order","tool":"sort","expect":{"stdin":"a\\n1\\n","stdoutContains":"1"}},{"input":{},\
"name":"rejects a request without input","tool":"sort","expect":"invalid"}]],["uniq covers skip options \
and repeated/unique filters",{"$setup":3},[{"input":{"skipFields":{"$value":1}},"name":"skips leading \
fields","tool":"uniq","expect":{"stdin":"x a\\ny a\\nz b\\n","stdoutEquals":"x a\\nz b\\n"}},\
{"input":{"skipChars":{"$value":0}},"name":"skips leading characters","tool":"uniq","expect":{"stdin":"x \
a\\ny a\\n","stdoutEquals":"x a\\n"}},{"input":{"repeated":true},"name":"prints only repeated lines",\
"tool":"uniq","expect":{"stdin":"a\\na\\nb\\n","stdoutEquals":"a\\n"}}]]]
`;

const HOOKS: string = `
{"before":[{"entries":{"alpha":"stdin"}}],"setup":[{"entries":{"alpha":"one two\\nthree\\n"}},{},{},{}],\
"values":[2,1]}
`;

registerOptionTables(Q1, HOOKS);
