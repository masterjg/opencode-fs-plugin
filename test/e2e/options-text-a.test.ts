import { registerOptionTables } from './misc-options.js';

const Q1: string = `
[["cat handles tabs, non-printing bytes and missing input",{"$setup":0},[{"input":{"showTabs":true},\
"name":"expands tabs","tool":"cat","expect":{"stdin":"a\\tb\\n","stdoutContains":"a^Ib"}},\
{"input":{"showNonPrinting":true},"name":"marks non-printing bytes","tool":"cat",\
"expect":{"stdin":"a\\u0001b\\n","stdoutContains":"^A"}},{"input":{},"name":"rejects a request without \
input","tool":"cat","expect":"invalid"}]],["head and tail cover quiet, bytes, stdin and option errors",\
{"$setup":1},[{"input":{"lines":{"$value":0},"paths":["alpha","alpha"],"quiet":true},"name":"head \
suppresses headers when quiet","tool":"head","expect":{"check":{"$check":0}}},\
{"input":{"bytes":{"$value":1}},"name":"head reads bytes from stdin","tool":"head",\
"expect":{"stdin":"abcdef","stdoutEquals":"ab"}},{"input":{"lines":{"$value":0}},"name":"head reads lines \
from stdin","tool":"head","expect":{"stdin":"a\\nb\\n","stdoutEquals":"a\\n"}},\
{"input":{"lines":{"$value":1},"paths":["alpha"],"skip":{"$value":0}},"name":"head skips leading lines",\
"tool":"head","expect":{"stdoutEquals":"2\\n3\\n"}},{"input":{"lines":{"$value":1},"paths":["alpha"],\
"skip":{"$value":2}},"name":"head skips past the end","tool":"head","expect":{"stdoutEquals":""}},\
{"input":{"lines":{"$value":0},"skip":{"$value":0}},"name":"head skips lines from stdin","tool":"head",\
"expect":{"stdin":"a\\nb\\nc\\n","stdoutEquals":"b\\n"}},{"input":{"lines":{"$value":0},\
"skip":{"$value":0}},"name":"head skips an unterminated line","tool":"head","expect":{"stdin":"a\\nb",\
"stdoutEquals":"b"}},{"input":{"bytes":{"$value":0},"paths":["alpha"],"skip":{"$value":0}},"name":"head \
rejects skip with bytes","tool":"head","expect":"invalid"},{"input":{"bytes":{"$value":0},\
"lines":{"$value":0},"paths":["alpha"]},"name":"head rejects lines with bytes","tool":"head",\
"expect":"invalid"},{"input":{"lines":{"$value":0},"paths":["alpha","alpha"],"quiet":true},"name":"tail \
suppresses headers when quiet","tool":"tail","expect":{"check":{"$check":1}}},\
{"input":{"bytes":{"$value":1}},"name":"tail reads bytes from stdin","tool":"tail",\
"expect":{"stdin":"abcdef","stdoutEquals":"ef"}},{"input":{"bytes":{"$value":0},"lines":{"$value":0},\
"paths":["alpha"]},"name":"tail rejects lines with bytes","tool":"tail","expect":"invalid"}]]]
`;

const HOOKS: string = `
{"check":[{"lacks":"==>"},{"lacks":"==>"}],"setup":[{},{"entries":{"alpha":"1\\n2\\n3\\n"}}],"values":[1,\
2,10]}
`;

registerOptionTables(Q1, HOOKS);
