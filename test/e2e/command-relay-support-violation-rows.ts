import { decodeViolationScenarios } from './command-relay-support-violation-table.js';
import type { ViolationScenario } from './command-relay-support-violation-model.js';

const T1: string = `
[["reports a path-like proxy target without granting it as a path",{"calls":1,"external":"none",\
"request":{"granted":false,"needle":"private"},"sandboxBlocked":true,\
"violation":{"operation":"network-outbound","target":"/home/marius/private.example"}},{"kind":"private"},\
"proxy"],["auto-approves a structured filesystem violation",{"calls":2,"external":"directory",\
"request":{"exact":true,"granted":true,"needle":"dirStar"}},{"kind":"granted"},"filesystem"],\
["deduplicates approvals for two violations in one directory",{"calls":2,"external":"directory",\
"request":{"exact":true,"granted":true,"needle":"dirStar"},"violationCount":2},{"kind":"two"},"two"],\
["auto-approves the nearest existing ancestor of a structured missing path",{"calls":2,\
"external":"directory"},{"kind":"missing"},"filesystem"],["skips a structured target whose stat fails",\
{"calls":1,"external":"none","request":{"granted":false,"needle":"dir"}},{"kind":"dangling"},\
"filesystem"],["ignores a structured target whose only ancestor is the filesystem root",{"calls":1,\
"external":"none","request":{"granted":false,"needle":"missing"}},{"kind":"root"},"filesystem"],["does \
not grant write access for read or exec path violations",{"calls":1,"external":"none",\
"request":{"granted":false,"needle":"dir"},"violationCount":4},{"kind":"secret"},"four"]]
`;

/** Violation discovery table rows. */
export const VIOLATION_SCENARIOS: readonly ViolationScenario[] = decodeViolationScenarios(T1);
