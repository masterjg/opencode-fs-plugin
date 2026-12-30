import { grepSupport } from '@support/tools/search/grep-support.js';

/**
 * Shared hash test helpers aliasing the filesystem fixture support.
 */
export const hashSupport = {
  invoke: grepSupport.invoke,
  text: grepSupport.text,
  withHashFixture: grepSupport.withGrepFixture,
};
