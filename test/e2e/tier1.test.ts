import { defineDecodedSuite } from './misc-options.js';

const Q1: string = `
{"title":"cp and mv","cases":[{"input":{"destination":"b.txt","preserve":true,"sources":["a.txt"]},\
"name":"copies files and directories, preserving mode","tool":"cp","expect":{"before":{"$before":0},\
"check":{"$check":0},"file":{"content":"alpha","path":"b.txt"}}},{"input":{"destination":"copy",\
"recursive":true,"sources":["dir"]},"name":"copies directories recursively","tool":"cp",\
"expect":{"before":{"$before":1},"file":{"content":"x","path":"copy/sub/file"}}},\
{"input":{"destination":"dest","sources":["alpha","bravo"]},"name":"copies multiple sources into a \
directory","tool":"cp","expect":{"before":{"$before":2},"exists":[{"path":"dest/alpha","value":true},\
{"path":"dest/bravo","value":true}]}},{"input":{"destination":"x","sources":["dir"]},"name":"rejects \
directory copies without recursion and self-copy","tool":"cp","expect":{"before":{"$before":3},\
"error":"not-file"}},{"input":{"destination":"dir/inner","recursive":true,"sources":["dir"]},\
"name":"rejects a recursive copy into itself","tool":"cp","expect":{"before":{"$before":4},\
"error":"invalid"}},{"input":{"destination":"beta","noClobber":true,"sources":["alpha"]},"name":"honors \
noClobber and archive symlinks","tool":"cp","expect":{"before":{"$before":5},"file":{"content":"old",\
"path":"beta"}}},{"input":{"archive":true,"destination":"link-copy","sources":["link"]},"name":"preserves \
symlinks in archive copies","tool":"cp","expect":{"before":{"$before":6},"check":{"$check":1}}},\
{"input":{"destination":"beta","sources":["alpha"]},"name":"moves files and directories, including \
multiple sources","tool":"mv","expect":{"before":{"$before":7},"exists":[{"path":"alpha","value":false}],\
"file":{"content":"alpha","path":"beta"}}},{"input":{"destination":"dest","sources":["bravo","charlie"]},\
"name":"moves multiple sources into a directory","tool":"mv","expect":{"before":{"$before":8},\
"exists":[{"path":"dest/bravo","value":true},{"path":"dest/charlie","value":true}]}},\
{"input":{"destination":"renamed","sources":["dir"]},"name":"renames a directory","tool":"mv",\
"expect":{"before":{"$before":9},"exists":[{"path":"renamed","value":true}]}},{"input":{"destination":"x",\
"sources":["."]},"name":"refuses moving the sandbox root","tool":"mv","expect":"outside"}]}
`;

const HOOKS: string = `
{"before":[{"entries":{"a.txt":"alpha"},"chmod":{"a.txt":416}},{"entries":{"dir":null,"dir/sub":null,\
"dir/sub/file":"x"}},{"entries":{"alpha":"a","bravo":"b","dest":null}},{"entries":{"dir":null}},\
{"entries":{"dir":null}},{"entries":{"alpha":"new","beta":"old"}},{"outsideLink":"link"},\
{"entries":{"alpha":"alpha"}},{"entries":{"bravo":"b","charlie":"c","dest":null}},\
{"entries":{"dir":null}}],"check":[{"mode":["b.txt",416]},{"symlink":"link-copy"}]}
`;

defineDecodedSuite(Q1, HOOKS);
