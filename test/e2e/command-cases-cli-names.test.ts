import { commandHooks } from './command-misc-hooks.js';
import { runCommandRows } from './command-support-cli-runner.js';

const Q1: string = `
  W1siY29tbWFuZCBuYW1lcyIsImFjY2VwdHMgb25seSBiYXJlIGV4ZWN1dGFibGUgbmFtZXMiLHsiJGhvb2siOjJ9XSxbImNv
  bW1hbmQgbmFtZXMiLCJyZWplY3RzIGEgY29tbWFuZCB3aGVuIFBBVEggaXMgdW5hdmFpbGFibGUiLHsiJGhvb2siOjN9XV0=
`;

runCommandRows(Q1, commandHooks);
