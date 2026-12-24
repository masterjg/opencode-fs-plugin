import { commandHooks } from './command-misc-hooks.js';
import { runCommandRows } from './command-support-cli-runner.js';

const Q1: string = `
[["command","maps a piped non-zero exit to 1",{"$hook":0}],["command","applies stdin backpressure in a \
pipe",{"$hook":1}]]
`;

runCommandRows(Q1, commandHooks);
