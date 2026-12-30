import { searchFixture as findFixture } from '@support/tools/search/find/search-fixture.js';
import { query as findQuery } from '@support/tools/search/find/query.js';
import { invoker as toolInvoker } from '@support/tool/invoker.js';

/**
 * Shared find tool fixture helpers.
 */
export const support = {
  alphaStats: findFixture.alphaStats,
  eachFixture: findFixture.eachFixture,
  filesystemProbe: findFixture.filesystemProbe,
  invoke: findQuery.invoke,
  lines: findQuery.lines,
  path: findQuery.path,
  rejectsCode: findQuery.rejectsCode,
  rejectsInvalid: findQuery.rejectsInvalid,
  seedTree: findFixture.seedTree,
  setTime: findQuery.setTime,
  text: toolInvoker.text,
  withAlphaStats: findFixture.withAlphaStats,
  withFixture: findFixture.withFixture,
  withSeededFixture: findFixture.withSeededFixture,
};
