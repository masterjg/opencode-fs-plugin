import { defineDecodedSuite } from './misc-options.js';

const Q1: string = `
{"title":"links","cases":[{"input":{"destination":"sym","sources":["target"],"symbolic":true},\
"name":"creates and reads symbolic and hard links","tool":"ln","expect":{"before":{"$before":0},\
"check":{"$check":0}}},{"input":{"paths":["sym"]},"name":"reads a symbolic link","tool":"readlink",\
"expect":{"before":{"$before":1},"stdoutContains":"target"}},{"input":{"mode":"canonical",\
"paths":["sym"]},"name":"resolves a canonical symbolic link","tool":"readlink",\
"expect":{"before":{"$before":2},"check":{"$check":1}}},{"input":{"mode":"canonical",\
"paths":["dangling"]},"name":"resolves a dangling canonical target","tool":"readlink",\
"expect":{"before":{"$before":3},"check":{"$check":2}}},{"input":{"mode":"canonical","paths":["cycle1"]},\
"name":"rejects a symbolic link cycle","tool":"readlink","expect":{"before":{"$before":4},"error":"io"}},\
{"input":{"mode":"existing","noNewline":true,"paths":["sym"]},"name":"reads an existing target without a \
newline","tool":"readlink","expect":{"before":{"$before":5},"check":{"$check":3}}},\
{"input":{"mode":"missing","paths":["nope"]},"name":"reports a missing link target","tool":"readlink",\
"expect":{"stdoutContains":"nope"}},{"input":{"destination":"hard","sources":["target"]},"name":"creates \
a hard link","tool":"ln","expect":{"before":{"$before":6},"check":{"$check":4}}},\
{"input":{"destination":"rel","relative":true,"sources":["target"],"symbolic":true},"name":"creates a \
relative symbolic link","tool":"ln","expect":{"before":{"$before":7},"symlink":{"path":"rel",\
"target":"target"}}},{"input":{"destination":"rel","force":true,"sources":["target"],"symbolic":true},\
"name":"replaces a symbolic link with force","tool":"ln","expect":{"before":{"$before":8},\
"symlink":{"path":"rel","target":"target"}}},{"input":{"paths":["target"]},"name":"rejects reading a \
regular file","tool":"readlink","expect":{"before":{"$before":9},"error":"not-file"}}]}
`;

const HOOKS: string = `
{"before":[{"entries":{"target":"x"}},{"entries":{"sym":{"symlink":"target"},"target":"x"}},\
{"entries":{"sym":{"symlink":"target"},"target":"x"}},\
{"entries":{"dangling":{"symlink":"missing-target"}}},{"entries":{"cycle1":{"symlink":"cycle2"},\
"cycle2":{"symlink":"cycle1"}}},{"entries":{"sym":{"symlink":"target"},"target":"x"}},\
{"entries":{"target":"x"}},{"entries":{"target":"x"}},{"entries":{"rel":{"symlink":"target"},\
"target":"x"}},{"entries":{"target":"x"}}],"check":[{"symlink":"sym"},{"hasPath":"target"},\
{"hasPath":"missing-target"},{"pathEquals":"target"},{"hardlink":["hard","target"]}]}
`;

defineDecodedSuite(Q1, HOOKS);
