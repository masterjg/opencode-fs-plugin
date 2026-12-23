import {
  defineToolCases,
  toolCase,
} from '../cases.js';
import { grepTool } from '../../src/tools/grep.js';
import { magic1 } from '../magic-numbers.js';
import { sedTool } from '../../src/tools/sed.js';
import { setup } from './aliases-support.js';

defineToolCases('alias cases', setup, [
  toolCase(
    'sed accepts expression without script',
    sedTool,
    { expression: 's/hello/bye/', path: 'a.txt' },
    { stdoutEquals: 'bye\n' },
  ),
  toolCase(
    'sed rejects a request with no script or expression',
    sedTool,
    { paths: ['a.txt'] },
    'invalid',
  ),
  toolCase(
    'grep limits matches with limit',
    grepTool,
    {
      limit: magic1,
      path: 'g.txt',
      pattern: '.+',
    },
    { stdoutTrimEquals: 'one' },
  ),
  toolCase(
    'grep stops filesWithMatches at limit',
    grepTool,
    {
      filesWithMatches: true,
      limit: magic1,
      path: 'g.txt',
      pattern: '.+',
    },
    { stdoutContains: 'g.txt' },
  ),
]);
