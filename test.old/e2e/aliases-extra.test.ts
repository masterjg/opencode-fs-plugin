import { fixtureSuite, hookValue } from '../fixture-values.js';
import { ONE, ZERO } from '../../src/core/numbers.js';
import { defineDecodedSuite } from './misc-options.js';
import { withProperty } from '../values.js';

const Q1: unknown = fixtureSuite('alias cases', [
  {
    expect: { stdoutEquals: 'bye\n' },
    input: { expression: 's/hello/bye/', path: 'a.txt' },
    name: 'sed accepts expression without script',
    tool: 'sed',
  },
  {
    expect: 'invalid',
    input: { paths: ['a.txt'] },
    name: 'sed rejects a request with no script or expression',
    tool: 'sed',
  },
  {
    expect: { stdoutTrimEquals: 'one' },
    input: {
      limit: hookValue(ZERO),
      path: 'g.txt',
      pattern: '.+',
    },
    name: 'grep limits matches with limit',
    tool: 'grep',
  },
  {
    expect: { stdoutContains: 'g.txt' },
    input: {
      filesWithMatches: true,
      limit: hookValue(ZERO),
      path: 'g.txt',
      pattern: '.+',
    },
    name: 'grep stops filesWithMatches at limit',
    tool: 'grep',
  },
]);

const HOOKS: unknown = {
  setup: [
    {
      entries: {
        ...withProperty('a.txt', 'hello\n'),
        ...withProperty('g.txt', 'one\ntwo\n'),
      },
    },
  ],
  values: [ONE],
};

defineDecodedSuite(Q1, HOOKS);
