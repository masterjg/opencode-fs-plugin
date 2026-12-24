import { runBHooks } from './command-run-b-hooks.js';
import { runCommandRows } from './command-support-cli-runner.js';

const Q1: string = `
[["command","does not forward caller proxy settings and lets procage own active proxy variables",\
{"$hook":0}],["command","rejects commands the fs_command permission denies",{"$hook":1}],["command",\
"rejects paths and shell syntax in the command name",{"$hook":2}],["command","resolves cwd inside the \
sandbox",{"$hook":3}],["command","aborts on the signal and refuses a pre-aborted signal",{"$hook":4}],\
["command","rejects a permitted command that does not exist",{"$hook":5}],["command","aborts during setup \
before a relay or child starts",{"$hook":6}]]
`;

runCommandRows(Q1, runBHooks);
