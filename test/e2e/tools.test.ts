import { defineDecodedSuite } from './misc-options.js';

const Q1: string = `
{"title":"directory tool cases","cases":[{"input":{"path":"one"},"name":"mkdir creates a directory and \
defaults to non-recursive","tool":"mkdir","expect":{"exists":[{"path":"one","value":true}]}},\
{"input":{"path":"a/b"},"name":"mkdir refuses missing parents without parents: true","tool":"mkdir",\
"expect":"not-found"},{"input":{"mode":"700","parents":true,"path":"a/b","verbose":true},"name":"mkdir \
creates parents, applies mode and reports verbose output","tool":"mkdir","expect":{"check":{"$check":0},\
"stdoutContains":"Directory created"}},{"input":{"parents":true,"path":"one"},"name":"mkdir treats \
existing directories as a no-op with parents","tool":"mkdir","expect":{"before":{"$before":0},\
"metadata":{"created":false}}},{"input":{"path":"file"},"name":"mkdir rejects existing files",\
"tool":"mkdir","expect":{"before":{"$before":1},"error":"exists"}},{"input":{"path":"dir"},"name":"mkdir \
rejects existing directories without parents","tool":"mkdir","expect":{"before":{"$before":2},\
"error":"exists"}},{"input":{"path":"one"},"name":"mkdir asks for permission before creating",\
"tool":"mkdir","expect":{"check":{"$check":1}}},{"input":{"paths":["empty"],"verbose":true},"name":"rmdir \
removes empty directories and reports verbose output","tool":"rmdir","expect":{"before":{"$before":3},\
"exists":[{"path":"empty","value":false}],"stdoutContains":"Directory removed"}},\
{"input":{"paths":["file"]},"name":"rmdir rejects files","tool":"rmdir","expect":{"before":{"$before":4},\
"error":"not-directory"}},{"input":{"paths":["link"]},"name":"rmdir rejects symlinks","tool":"rmdir",\
"expect":{"before":{"$before":5},"error":"not-directory"}},{"input":{"paths":["full"]},"name":"rmdir \
rejects non-empty directories","tool":"rmdir","expect":{"before":{"$before":6},"error":"not-empty"}},\
{"input":{"ignoreNonEmpty":true,"paths":["full"]},"name":"rmdir ignores non-empty directories when asked",\
"tool":"rmdir","expect":{"before":{"$before":7},"metadata":{"removed":[]}}}]}
`;

const HOOKS: string = `
{"before":[{"entries":{"one":null}},{"entries":{"file":"x"}},{"entries":{"dir":null}},\
{"entries":{"empty":null}},{"entries":{"file":"x"}},{"entries":{"file":"x",\
"link":{"absoluteSymlink":"file"}}},{"entries":{"full":null,"full/file":"x"}},{"entries":{"full":null,\
"full/file":"x"}}],"check":[{"mode":["a/b",448]},{"request":["fs_mkdir",["one"]]}]}
`;

defineDecodedSuite(Q1, HOOKS);
