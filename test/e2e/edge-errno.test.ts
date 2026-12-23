import {
  archiveBefore,
  archiveCheck,
} from './edge-errno-archive-actions.js';
import {
  defineToolCases,
  type ToolCase,
  toolCase,
} from '../cases.js';
import {
  diffBefore,
  diffCheck,
  duBefore,
  duCheck,
  findBefore,
} from './edge-errno-actions.js';
import { magic0, magic1 } from '../magic-numbers.js';
import {
  seeded,
  setup,
} from './edge-support.js';
import { arTool } from '../../src/tools/ar.js';
import { chownTool } from '../../src/tools/chown.js';
import { cpTool } from '../../src/tools/cp.js';
import { ddTool } from '../../src/tools/dd.js';
import { diffTool } from '../../src/tools/diff.js';
import { duTool } from '../../src/tools/du.js';
import { findTool } from '../../src/tools/find.js';

const ERRNO_CASES: readonly ToolCase[] = [
  toolCase(
    'maps archive read, member and extraction failures',
    arTool,
    {
      archive: 'nested.ar',
      mode: 'create',
      paths: ['a\\b'],
    },
    {
      before: archiveBefore,
      check: archiveCheck,
    },
  ),
  toolCase(
    'rethrows a non-missing symlink referent error',
    cpTool,
    {
      archive: true,
      destination: 'copy',
      sources: ['loop'],
    },
    {
      before: seeded({ loop: { symlink: 'loop' }, src: 'x' }),
      error: 'access',
    },
  ),
  toolCase(
    'maps a directory input read failure',
    ddTool,
    { input: 'dir', output: 'out.bin' },
    {
      before: seeded({ dir: null }),
      error: 'not-file',
    },
  ),
  toolCase(
    'maps an unreadable diff input and reports one-sided entries',
    diffTool,
    {
      left: 'left',
      recursive: true,
      right: 'right',
    },
    {
      before: diffBefore,
      check: diffCheck,
    },
  ),
  toolCase(
    'dedupes hard links and stays on one filesystem',
    duTool,
    {
      follow: true,
      oneFileSystem: true,
      paths: ['.'],
    },
    {
      before: duBefore,
      check: duCheck,
    },
  ),
  toolCase(
    'covers default paths, shallow roots and special file types',
    findTool,
    { paths: ['.'], type: 'l' },
    {
      before: findBefore,
      metadata: { found: magic1 },
    },
  ),
  toolCase(
    'maps an ownership change failure',
    chownTool,
    { paths: ['owned'], uid: magic0 },
    {
      before: seeded({ owned: 'x' }),
      error: 'access',
    },
  ),
];

defineToolCases(
  'tool errno coverage',
  setup,
  ERRNO_CASES,
);
