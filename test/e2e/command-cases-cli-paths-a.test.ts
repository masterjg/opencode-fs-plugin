import { pathAHooks } from './command-path-a-hooks.js';
import { runCommandRows } from './command-support-cli-runner.js';

const Q1: string = `
[["command paths","prepends configured paths to the child PATH and keeps the host PATH after them",\
{"$hook":0}],["command paths","resolves a command from a configured path before the host PATH",\
{"$hook":1}],["command paths","uses a configured path in a pipe stage",{"$hook":2}],["command paths",\
"uses only the configured paths for the child PATH when PATH is unset or empty",{"$hook":3}],["command \
paths","does not add executable names to the fs_command allowlist",{"$hook":4}],["command paths","rejects \
config-only fields in the tool input",{"$hook":5}],["command paths","validates and canonicalizes the \
commandPaths option",{"$hook":6}],["command paths","reports the first configured entry's error in \
configured order",{"$hook":7}],["command paths","reports a non-missing realpath failure as an access \
error",{"$hook":8}]]
`;

runCommandRows(Q1, pathAHooks);
