import { defineDecodedSuite } from './misc-options.js';

const Q1: string = `
{"title":"text, sort, sed and pipe tools","cases":[{"input":{"script":"s/foo/bar/g"},"name":"substitutes \
every match in a stream","tool":"sed","expect":{"stdin":"foo foo\\n","stdoutEquals":"bar bar\\n"}},\
{"input":{"inPlace":true,"paths":["a"],"script":"s/foo/bar/"},"name":"substitutes in place","tool":"sed",\
"expect":{"before":{"$before":0},"file":{"content":"bar\\n","path":"a"}}},\
{"input":{"expressions":["s/b/c/"],"script":"s/a/b/"},"name":"chains script and expressions","tool":"sed",\
"expect":{"stdin":"a\\n","stdoutEquals":"c\\n"}},{"input":{"script":"d"},"name":"rejects an unsupported \
command","tool":"sed","expect":{"error":"unsupported","stdin":"x"}},{"input":{"inPlace":true,\
"script":"s/a/b/"},"name":"rejects in-place editing without paths","tool":"sed","expect":"invalid"},\
{"input":{"script":"s/a\\\\/b/c/"},"name":"accepts escaped delimiters","tool":"sed",\
"expect":{"stdin":"a/b\\n","stdoutEquals":"c\\n"}},{"input":{"script":"s/foo/bar/"},"name":"keeps a \
missing trailing newline","tool":"sed","expect":{"stdin":"foo","stdoutEquals":"bar"}},\
{"input":{"extendedRegexp":true,"script":"s/foo/bar/"},"name":"substitutes with extended regexp enabled",\
"tool":"sed","expect":{"stdin":"foo\\n","stdoutEquals":"bar\\n"}},{"input":{"script":"s/ab"},\
"name":"rejects a malformed script","tool":"sed","expect":{"error":"invalid","stdin":"x"}},\
{"input":{"script":"s/a\\\\"},"name":"rejects a trailing backslash","tool":"sed",\
"expect":{"error":"invalid","stdin":"x"}},{"input":{"output":"out","stages":[{"args":{"paths":["log"]},\
"tool":"cat"},{"args":{"invert":true,"pattern":"ERROR"},"tool":"grep"},{"args":{"unique":true},\
"tool":"sort"}]},"name":"chains stages and writes the output file","tool":"pipe",\
"expect":{"before":{"$before":1},"file":{"content":"a\\nb\\n","path":"out"},"metadata":{"output":"out"},\
"stdoutEquals":"a\\nb\\n"}},{"input":{"stages":[{"tool":"nope"}]},"name":"rejects an unknown tool",\
"tool":"pipe","expect":"unsupported"},{"input":{"stages":[{"tool":"cp"}]},"name":"rejects a non-pipeable \
tool","tool":"pipe","expect":"unsupported"},{"input":{"stages":[{"args":{"pattern":"x"},"tool":"grep"}]},\
"name":"rejects a stage without stdin","tool":"pipe","expect":"invalid"}]}
`;

const HOOKS: string = `
{"before":[{"entries":{"a":"foo\\n"}},{"entries":{"log":"b\\na\\nb\\nERROR\\n"}}]}
`;

defineDecodedSuite(Q1, HOOKS);
