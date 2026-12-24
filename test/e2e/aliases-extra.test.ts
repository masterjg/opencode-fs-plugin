import { defineDecodedSuite } from './misc-options.js';

const Q1: string = `
{"title":"alias cases","cases":[{"input":{"expression":"s/hello/bye/","path":"a.txt"},"name":"sed accepts \
expression without script","tool":"sed","expect":{"stdoutEquals":"bye\\n"}},{"input":{"paths":["a.txt"]},\
"name":"sed rejects a request with no script or expression","tool":"sed","expect":"invalid"},\
{"input":{"limit":{"$value":0},"path":"g.txt","pattern":".+"},"name":"grep limits matches with limit",\
"tool":"grep","expect":{"stdoutTrimEquals":"one"}},{"input":{"filesWithMatches":true,"limit":{"$value":0},\
"path":"g.txt","pattern":".+"},"name":"grep stops filesWithMatches at limit","tool":"grep",\
"expect":{"stdoutContains":"g.txt"}}]}
`;

const HOOKS: string = `
{"setup":[{"entries":{"a.txt":"hello\\n","g.txt":"one\\ntwo\\n"}}],"values":[1]}
`;

defineDecodedSuite(Q1, HOOKS);
