import { commandHooks } from './command-misc-hooks.js';
import { runCommandRows } from './command-support-cli-runner.js';

const Q1: string = `
  W1siY29tbWFuZCIsIm1hcHMgYSBwaXBlZCBub24temVybyBleGl0IHRvIDEiLHsiJGhvb2siOjB9XSxbImNvbW1hbmQiLCJhcHBs
  aWVzIHN0ZGluIGJhY2twcmVzc3VyZSBpbiBhIHBpcGUiLHsiJGhvb2siOjF9XV0=
`;

runCommandRows(Q1, commandHooks);
