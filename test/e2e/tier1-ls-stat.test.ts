import { defineDecodedCases } from './misc-options.js';

const Q1: string = `
[{"input":{},"name":"lists names, hidden entries, long form and recursive output","tool":"ls",\
"expect":{"before":{"$before":0},"check":{"$check":0},"stdoutContains":"visible"}},{"input":{"all":true,\
"classify":true,"human":true,"long":true},"name":"lists hidden, long and classified entries","tool":"ls",\
"expect":{"before":{"$before":1},"check":{"$check":1}}},{"input":{"recursive":true},"name":"lists \
recursively","tool":"ls","expect":{"before":{"$before":2},"stdoutContains":"child"}},\
{"input":{"inode":true,"onePerLine":true,"reverse":true,"sortBy":"size"},"name":"supports directory, \
inode, sort and one-per-line options","tool":"ls","expect":{"before":{"$before":3},"check":{"$check":2}}},\
{"input":{"long":true,"paths":["big"]},"name":"lists a single file in long form","tool":"ls",\
"expect":{"before":{"$before":4},"stdoutContains":"big"}},{"input":{"paths":["alpha"]},"name":"formats \
default and custom stat output","tool":"stat","expect":{"before":{"$before":5},"check":{"$check":3}}},\
{"input":{"format":"%n|%s|%F|%a|%U|%G|%i|%h|%x|%X|%y|%Y|%z|%Z|%t|%T|%L|%%|%n|%t|%\\\\","paths":["alpha"]},\
"name":"expands a custom stat format","tool":"stat","expect":{"before":{"$before":6},\
"check":{"$check":4}}},{"input":{"filesystem":true,"paths":["alpha"]},"name":"reports filesystem \
information","tool":"stat","expect":{"before":{"$before":7},"stdoutContains":"Block size"}},\
{"input":{"directory":true,"long":true,"paths":["."]},"name":"lists a directory entry itself","tool":"ls",\
"expect":{"stdoutContains":"."}}]
`;

const HOOKS: string = `
{"title":"ls and stat","before":[{"entries":{".hidden":"x","sub/child":"x","sub":null,"visible":"x"}},\
{"entries":{".hidden":"x","sub/child":"x","sub":null,"visible":"x"}},{"entries":{".hidden":"x",\
"sub/child":"x","sub":null,"visible":"x"}},{"entries":{"big":{"buffer":100},"small":"x"}},\
{"entries":{"big":{"buffer":100}}},{"entries":{"alpha":"hello"}},{"entries":{"alpha":"hello"}},\
{"entries":{"alpha":"hello"}}],"check":[{"lacks":".hidden"},{"markers":["total",".hidden","sub/"]},\
{"lineHas":[0,"big"]},{"markers":["regular file","Size: 5"]},{"markers":["alpha|5|regular file","%"]}]}
`;

defineDecodedCases(Q1, HOOKS);
