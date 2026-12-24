import { defineDecodedSuite } from './misc-options.js';

const Q1: string = `
{"title":"find actions","cases":[{"input":{"action":"delete","name":"*.txt","paths":["dir"]},\
"name":"deletes matching files and asserts fs_rm","tool":"find","expect":{"check":{"$check":0},\
"exists":[{"path":"dir/a.txt","value":false},{"path":"dir/sub/nested.txt","value":false},\
{"path":"dir/c.log","value":true}],"metadata":{"action":"delete","found":{"$value":0}}}},\
{"input":{"action":"delete","name":"sub","paths":["dir"],"recursive":true},"name":"deletes a matched \
directory recursively","tool":"find","expect":{"exists":[{"path":"dir/sub","value":false}],\
"metadata":{"action":"delete","found":{"$value":1}}}},{"input":{"action":"delete","paths":["dir"],\
"recursive":true},"name":"never deletes the starting directory itself","tool":"find",\
"expect":{"check":{"$check":1},"exists":[{"path":"dir","value":true}],"metadata":{"action":"delete"}}},\
{"input":{"action":"delete","name":"single.txt","paths":["single.txt"]},"name":"can delete a starting \
file","tool":"find","expect":{"before":{"$before":0},"exists":[{"path":"single.txt","value":false}]}},\
{"input":{"action":"delete","name":"none","paths":["dir"]},"name":"returns empty success when nothing \
matches: delete","tool":"find","expect":{"metadata":{"action":"delete","found":{"$value":2},\
"removed":[]}}},{"input":{"action":"trash","name":"none","paths":["dir"]},"name":"returns empty success \
when nothing matches: trash","tool":"find","expect":{"metadata":{"action":"trash","found":{"$value":2},\
"trashed":[]}}},{"input":{"action":"delete","paths":["dir"],"printf":"%p\\n"},"name":"rejects \
incompatible action combinations: delete with printf","tool":"find","expect":"invalid"},\
{"input":{"action":"delete","paths":["dir"],"print0":true},"name":"rejects incompatible action \
combinations: delete with print0","tool":"find","expect":"invalid"},{"input":{"paths":["dir"],\
"recursive":true},"name":"rejects incompatible action combinations: recursive without an action",\
"tool":"find","expect":"invalid"},{"input":{"action":"trash","name":"a.txt","paths":["dir"]},\
"name":"trashes matching files and asserts fs_trash","tool":"find","expect":{"before":{"$before":1},\
"check":{"$check":2},"exists":[{"path":"dir/a.txt","value":false}],"metadata":{"action":"trash",\
"found":{"$value":1}}}}]}
`;

const HOOKS: string = `
{"setup":[{"entries":{"dir":null,"dir/sub":null,"dir/a.txt":"a\\n","dir/b.txt":"b\\n","dir/c.log":"c\\n",\
"dir/sub/nested.txt":"nested\\n"}}],"before":[{"entries":{"single.txt":"one\\n"}},{"dataHome":true}],\
"check":[{"actionList":{"action":"fs_rm","field":"removed","names":["a.txt","b.txt","nested.txt"]}},\
{"emptyDir":"dir"},{"trashList":{"action":"fs_trash","field":"trashed","names":["a.txt"]}}],"values":[3,1,\
0]}
`;

defineDecodedSuite(Q1, HOOKS);
