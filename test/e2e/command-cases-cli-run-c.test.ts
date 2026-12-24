import { runCHooks } from './command-run-c-hooks.js';
import { runCommandRows } from './command-support-cli-runner.js';

const Q1: string = `
[["command","does not grant an external path from the child's stderr",{"$hook":0}],["command","reports a \
denied external write without a path grant",{"$hook":1}],["command","never grants paths printed by the \
child",{"$hook":2}],["command","reports a repeated denied path without inventing a grant",{"$hook":3}],\
["command","kills detached descendants",{"$hook":4}],["command","works as a pipe filter",{"$hook":5}]]
`;

runCommandRows(Q1, runCHooks);
