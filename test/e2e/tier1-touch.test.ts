import { defineDecodedCases } from './misc-options.js';

const Q1: string = `
[{"input":{"date":"2020-01-02T03:04:05Z","paths":["new"]},"name":"creates files and updates times",\
"tool":"touch","expect":{"check":{"$check":0}}},{"input":{"accessOnly":true,"paths":["new"]},\
"name":"updates access time only","tool":"touch","expect":{"before":{"$before":0},"exists":[{"path":"new",\
"value":true}]}},{"input":{"modifyOnly":true,"paths":["new"],"reference":"new"},"name":"updates modify \
time from a reference","tool":"touch","expect":{"before":{"$before":1},"exists":[{"path":"new",\
"value":true}]}},{"input":{"noCreate":true,"paths":["missing"]},"name":"does not create a missing file \
with noCreate","tool":"touch","expect":{"exists":[{"path":"missing","value":false}]}},\
{"input":{"paths":["new"],"timestamp":"200102030405.06"},"name":"applies a timestamp","tool":"touch",\
"expect":{"before":{"$before":2},"exists":[{"path":"new","value":true}]}},{"input":{"date":"nope",\
"paths":["x"]},"name":"rejects an invalid date","tool":"touch","expect":"invalid"},\
{"input":{"paths":["x"],"timestamp":"bad"},"name":"rejects an invalid timestamp","tool":"touch",\
"expect":"invalid"},{"input":{"paths":["alpha"],"size":"2"},"name":"resizes files absolutely, relatively \
and by reference","tool":"truncate","expect":{"before":{"$before":3},"check":{"$check":1}}},\
{"input":{"paths":["alpha"],"size":"+3"},"name":"grows a file relatively","tool":"truncate",\
"expect":{"before":{"$before":4},"check":{"$check":2}}},{"input":{"paths":["alpha"],"size":"-2"},\
"name":"shrinks a file relatively","tool":"truncate","expect":{"before":{"$before":5},\
"check":{"$check":3}}},{"input":{"noCreate":true,"paths":["missing"],"size":"1"},"name":"does not create \
a missing file with noCreate","tool":"truncate","expect":{"exists":[{"path":"missing","value":false}]}},\
{"input":{"paths":["alpha"]},"name":"rejects a resize without size or reference","tool":"truncate",\
"expect":{"before":{"$before":6},"error":"invalid"}},{"input":{"paths":["small"],"size":"-2"},\
"name":"rejects shrinking below zero","tool":"truncate","expect":{"before":{"$before":7},\
"error":"invalid"}},{"input":{"paths":["source"],"reference":"ref"},"name":"resizes from a reference \
file","tool":"truncate","expect":{"before":{"$before":8},"check":{"$check":4}}}]
`;

const HOOKS: string = `
{"title":"touch and truncate","before":[{"entries":{"new":"x"}},{"entries":{"new":"x"}},\
{"entries":{"new":"x"}},{"entries":{"alpha":"12345"}},{"entries":{"alpha":"12"}},\
{"entries":{"alpha":"12345"}},{"entries":{"alpha":"12345"}},{"entries":{"small":"x"}},\
{"entries":{"ref":"1234567890","source":"12345"}}],"check":[{"mtime":["new","2020-01-02T03:04:05.000Z"]},\
{"size":["alpha",2]},{"size":["alpha",5]},{"size":["alpha",3]},{"size":["source",10]}]}
`;

defineDecodedCases(Q1, HOOKS);
