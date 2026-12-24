import { runCommandRows } from './command-support-cli-runner.js';
import { sandboxBHooks } from './command-sandbox-b-hooks.js';

const Q1: string = `
[["command sandbox helpers","classifies blocked results",{"$hook":0}],["command sandbox helpers","keeps \
actionable violations only",{"$hook":1}],["command sandbox helpers","recognizes only a net-proxy \
capability gap",{"$hook":2}],["command sandbox helpers","explains a blocked run for each network mode",\
{"$hook":3}]]
`;

runCommandRows(Q1, sandboxBHooks);
