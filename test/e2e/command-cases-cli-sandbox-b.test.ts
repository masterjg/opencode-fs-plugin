import { runCommandRows } from './command-support-cli-runner.js';
import { sandboxBHooks } from './command-sandbox-b-hooks.js';

const Q1: string = `
  W1siY29tbWFuZCBzYW5kYm94IGhlbHBlcnMiLCJjbGFzc2lmaWVzIGJsb2NrZWQgcmVzdWx0cyIseyIkaG9vayI6MH1dLFsiY29t
  bWFuZCBzYW5kYm94IGhlbHBlcnMiLCJrZWVwcyBhY3Rpb25hYmxlIHZpb2xhdGlvbnMgb25seSIseyIkaG9vayI6MX1dLFsiY29t
  bWFuZCBzYW5kYm94IGhlbHBlcnMiLCJyZWNvZ25pemVzIG9ubHkgYSBuZXQtcHJveHkgY2FwYWJpbGl0eSBnYXAiLHsiJGhvb2si
  OjJ9XSxbImNvbW1hbmQgc2FuZGJveCBoZWxwZXJzIiwiZXhwbGFpbnMgYSBibG9ja2VkIHJ1biBmb3IgZWFjaCBuZXR3b3JrIG1v
  ZGUiLHsiJGhvb2siOjN9XV0=
`;

runCommandRows(Q1, sandboxBHooks);
