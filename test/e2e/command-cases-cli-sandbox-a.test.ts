import { runCommandRows } from './command-support-cli-runner.js';
import { sandboxAHooks } from './command-sandbox-a-hooks.js';

const Q1: string = `
  W1siY29tbWFuZCBzYW5kYm94IGhlbHBlcnMiLCJkaXNjb3ZlcnMgYW5kIGZpbHRlcnMgYmxvY2tlZCBwYXRocyIseyIkaG9vayI6
  MH1dLFsiY29tbWFuZCBzYW5kYm94IGhlbHBlcnMiLCJpZ25vcmVzIHBhdGhzIHByaW50ZWQgYnkgdGhlIGNoaWxkIix7IiRob29r
  IjoxfV0sWyJjb21tYW5kIHNhbmRib3ggaGVscGVycyIsIm5ldmVyIHRyZWF0cyBhIHJlbGF5IGRlbmlhbCBhcyBhIGZpbGVzeXN0
  ZW0gcGF0aCIseyIkaG9vayI6Mn1dLFsiY29tbWFuZCBzYW5kYm94IGhlbHBlcnMiLCJncmFudHMgbm8gaW1wbGljaXQgcm9vdHMg
  YW5kIG9ubHkgdGhlIGNvbmZpZ3VyZWQgY29tbWFuZCByb290cyIseyIkaG9vayI6M31dXQ==
`;

runCommandRows(Q1, sandboxAHooks);
