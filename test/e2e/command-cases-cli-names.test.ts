import { commandHooks } from './command-misc-hooks.js';
import { runCommandRows } from './command-support-cli-runner.js';

const Q1: string = `
[["command names","accepts only bare executable names",{"$hook":2}],["command names","rejects a command \
when PATH is unavailable",{"$hook":3}]]
`;

runCommandRows(Q1, commandHooks);
