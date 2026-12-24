import { pathBHooks } from './command-path-b-hooks.js';
import { runCommandRows } from './command-support-cli-runner.js';

const Q1: string = `
[["command paths","deduplicates canonical paths without reordering",{"$hook":0}],["command paths",\
"executes a configured-path symlink to an outside executable",{"$hook":1}],["command paths","executes a \
symlink target outside the configured entry",{"$hook":2}],["command paths","resolves only executable \
files from configured paths in order",{"$hook":3}],["command paths","skips a directory named like the \
command and finds the later executable",{"$hook":4}],["command paths","rejects a config symlink that \
resolves into the project root",{"$hook":5}]]
`;

runCommandRows(Q1, pathBHooks);
