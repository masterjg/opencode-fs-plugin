import { defineDecodedCases } from './misc-options.js';

const Q1: string = `
[{"input":{"files":["alpha"]},"name":"hashes files, multiple files and stdin","tool":"hash",\
"expect":{"before":{"$before":0},"stdoutMatches":{"$regexp":["^2cf24dba","u"]}}},\
{"input":{"algorithm":"md5","files":["alpha"],"tag":true},"name":"tags an md5 hash","tool":"hash",\
"expect":{"before":{"$before":1},"stdoutContains":"MD5 (alpha) ="}},{"input":{"algorithm":"sha1"},\
"name":"hashes stdin when no files are given","tool":"hash","expect":{"stdin":"hello","stdoutContains":" \
-"}},{"input":{},"name":"rejects a request without files or stdin","tool":"hash","expect":"invalid"},\
{"input":{"human":true,"paths":["dir"],"summarize":true},"name":"reports disk usage and filesystem space",\
"tool":"du","expect":{"before":{"$before":2},"stdoutContains":"dir"}},{"input":{"all":true,\
"paths":["dir"],"total":true},"name":"summarizes all entries with a total","tool":"du",\
"expect":{"before":{"$before":3},"stdoutContains":"total"}},{"input":{"human":true,"printType":true},\
"name":"reports filesystem headers","tool":"df","expect":{"stdoutContains":"Filesystem"}},\
{"input":{"inodes":true},"name":"reports inode usage","tool":"df","expect":{"stdoutContains":"Inodes"}},\
{"input":{"paths":["dir"],"summarize":true},"name":"reports allocated blocks consistently for files and \
directories","tool":"du","expect":{"before":{"$before":4},"check":{"$check":0}}},{"input":{"human":true,\
"paths":["dir"],"summarize":true},"name":"reports allocated blocks in human units","tool":"du",\
"expect":{"before":{"$before":5},"check":{"$check":1}}}]
`;

const HOOKS: string = `
{"title":"hash, du and df","before":[{"entries":{"alpha":"hello"}},{"entries":{"alpha":"hello"}},\
{"entries":{"dir":null,"dir/a":"12345","dir/b":"12345"}},{"entries":{"dir":null,"dir/a":"12345",\
"dir/b":"12345"}},{"entries":{"dir":null,"dir/a":"12345","dir/hard":{"hardlink":"dir/a"}}},\
{"entries":{"dir":null,"dir/a":"12345","dir/hard":{"hardlink":"dir/a"}}}],"check":[{"du":"blocks"},\
{"du":"human"}]}
`;

defineDecodedCases(Q1, HOOKS);
