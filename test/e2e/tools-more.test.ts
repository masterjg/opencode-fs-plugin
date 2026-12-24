import { defineDecodedSuite } from './misc-options.js';

const Q1: string = `
{"title":"directory removal tool cases","cases":[{"input":{"parents":true,"paths":["a/b/c"]},\
"name":"rmdir removes parents up to the sandbox root","tool":"rmdir","expect":{"before":{"$before":0},\
"exists":[{"path":"a","value":false}],"metadata":{"removed":["a/b/c","a/b","a"]}}},\
{"input":{"parents":true,"paths":["a/b"]},"name":"rmdir stops parent removal at a non-empty parent",\
"tool":"rmdir","expect":{"before":{"$before":1},"metadata":{"removed":["a/b"]}}},\
{"input":{"paths":["file","link"],"verbose":true},"name":"rm removes files and symlinks without touching \
link targets","tool":"rm","expect":{"before":{"$before":2},"exists":[{"path":"file","value":false},\
{"path":"link","value":false},{"path":"target","value":true}]}},{"input":{"paths":["dir"]},"name":"rm \
requires recursion for directories","tool":"rm","expect":{"before":{"$before":3},"error":"not-file"}},\
{"input":{"dir":true,"paths":["dir"]},"name":"rm removes empty directories with dir","tool":"rm",\
"expect":{"before":{"$before":4},"exists":[{"path":"dir","value":false}]}},{"input":{"paths":["tree"],\
"recursive":true},"name":"rm removes directory trees recursively","tool":"rm",\
"expect":{"before":{"$before":5},"exists":[{"path":"tree","value":false}]}},{"input":{"force":true,\
"paths":["missing"]},"name":"rm ignores missing paths with force","tool":"rm",\
"expect":{"metadata":{"removed":[]}}},{"input":{"paths":["file"],"verbose":false},"name":"rm suppresses \
verbose output","tool":"rm","expect":{"before":{"$before":6},"exists":[{"path":"file","value":false}],\
"stdoutEquals":""}},{"input":{"paths":["missing"]},"name":"rm reports missing paths without force",\
"tool":"rm","expect":"not-found"},{"input":{"force":true,"paths":["."],"recursive":true},"name":"rm \
blocks the sandbox root even with force","tool":"rm","expect":"outside"}]}
`;

const HOOKS: string = `
{"before":[{"entries":{"a/b/c":null}},{"entries":{"a/b":null,"a/keep":"x"}},{"entries":{"file":"x",\
"link":{"absoluteSymlink":"target"},"target":"x"}},{"entries":{"dir":null}},{"entries":{"dir":null}},\
{"entries":{"tree/nested":null,"tree/nested/file":"x"}},{"entries":{"file":"x"}}]}
`;

defineDecodedSuite(Q1, HOOKS);
