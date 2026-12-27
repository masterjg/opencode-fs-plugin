import { grepSupport } from '@support/tools/fs-read/grep-support.js';

/** Shared hash test helpers aliasing the fs-read fixture support. */
export const hashSupport = {
  invoke: grepSupport.invoke,
  text: grepSupport.text,
  withHashFixture: grepSupport.withGrepFixture,
};
