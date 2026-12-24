import { defineDecodedSuite } from './misc-options.js';

const Q1: string = `
{"title":"remaining option branches","cases":[{"input":{"showNonPrinting":true},"name":"covers cat delete \
marker and cut file paths","tool":"cat","expect":{"stdin":"\\n","stdoutContains":"^?"}},\
{"input":{"delimiter":":","fields":"2","paths":["cut"]},"name":"cuts a field from a file","tool":"cut",\
"expect":{"before":{"$before":0},"stdoutEquals":"b\\n"}},{"input":{"left":"dir","recursive":true,\
"right":"file"},"name":"covers diff file-versus-directory and directory recursion","tool":"diff",\
"expect":{"before":{"$before":1},"stdoutContains":"directory"}},{"input":{"left":"dir","recursive":true,\
"right":"dir2"},"name":"reports differing files while recursing","tool":"diff",\
"expect":{"before":{"$before":2},"exitCode":{"$value":0}}},{"input":{"paths":["alpha"],"type":"f"},\
"name":"covers find with a file root","tool":"find","expect":{"before":{"$before":3},\
"stdoutContains":"alpha"}},{"input":{"pattern":"x"},"name":"covers grep missing stdin and no-match \
outcomes","tool":"grep","expect":"invalid"},{"input":{"pattern":"zzz"},"name":"exits nonzero without a \
match","tool":"grep","expect":{"exitCode":{"$value":0},"stdin":"a\\n"}},{"input":{"destination":"beta",\
"sources":["alpha"],"symbolic":true,"verbose":true},"name":"covers ln verbose and sort/uniq/tail no-input \
errors","tool":"ln","expect":{"before":{"$before":4},"stdoutContains":"created"}},{"input":{},\
"name":"rejects sort without input","tool":"sort","expect":"invalid"},{"input":{},"name":"rejects uniq \
without input","tool":"uniq","expect":"invalid"},{"input":{},"name":"rejects tail without input",\
"tool":"tail","expect":"invalid"},{"input":{"set1":"\\\\\\\\","set2":"x"},"name":"covers tr backslash \
escapes and invalid ranges","tool":"tr","expect":{"stdin":"a\\\\b\\n","stdoutContains":"axb"}},\
{"input":{"set1":"\\\\n\\\\t\\\\r","set2":"x"},"name":"translates escape sequences","tool":"tr",\
"expect":{"stdin":"a\\tb\\n","stdoutEquals":"axb\\n"}},{"input":{"set1":"a-","set2":"x"},"name":"accepts \
a trailing range dash","tool":"tr","expect":{"check":{"$check":0},"stdin":"a"}}]}
`;

const HOOKS: string = `
{"before":[{"entries":{"cut":"a:b:c"}},{"entries":{"dir":null,"file":"x"}},{"entries":{"dir/sub/a":"a",\
"dir2/sub/a":"b"}},{"entries":{"alpha":"x"}},{"entries":{"alpha":"alpha"}}],"check":[{"exitCode":0}],\
"values":[1]}
`;

defineDecodedSuite(Q1, HOOKS);
