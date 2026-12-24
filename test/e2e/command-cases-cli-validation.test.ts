import { commandHooks } from './command-misc-hooks.js';
import { runCommandRows } from './command-support-cli-runner.js';
const Q1: string = `
[["command environment validation","returns an empty object when the option is unset",{"$hook":4}],\
["command environment validation","accepts standard names and string values, including empty",\
{"$hook":5}],["command environment validation","rejects non-object shapes",{"$hook":6}],["command \
environment validation","rejects invalid environment names without echoing the key",{"$hook":7}],\
["command environment validation","rejects the plugin-managed PATH and TMPDIR names",{"$hook":8}],\
["command environment validation","rejects non-string and NUL values without echoing the value",\
{"$hook":9}]]
`;

runCommandRows(Q1, commandHooks);
