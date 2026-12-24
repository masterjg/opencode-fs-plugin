import { runCommandRows } from './command-support-cli-runner.js';
import { sandboxAHooks } from './command-sandbox-a-hooks.js';

const Q1: string = `
[["command sandbox helpers","discovers and filters blocked paths",{"$hook":0}],["command sandbox helpers",\
"ignores paths printed by the child",{"$hook":1}],["command sandbox helpers","never treats a relay denial \
as a filesystem path",{"$hook":2}],["command sandbox helpers","grants no implicit roots and only the \
configured command roots",{"$hook":3}]]
`;

runCommandRows(Q1, sandboxAHooks);
