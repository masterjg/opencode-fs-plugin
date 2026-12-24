import { archiveBefore, archiveCheck } from './edge-errno-archive-actions.js';
import {
  diffBefore,
  diffCheck,
  duBefore,
  duCheck,
  findBefore,
} from './edge-errno-actions.js';
import { seeded, setup } from './edge-support.js';
import type { BeforeHook } from '../json-cases.js';
import { defineJsonSuite } from './edge-suite.js';
import { mv } from '../magic-numbers.js';

const errnoBeforeA: readonly BeforeHook[] = [
  archiveBefore,
  seeded({ loop: { symlink: 'loop' }, src: 'x' }),
  seeded({ dir: null }),
  diffBefore,
];
const errnoBeforeB: readonly BeforeHook[] = [
  duBefore,
  findBefore,
  seeded({ owned: 'x' }),
];

const Q1: string = `
{"title":"tool errno coverage","cases":[{"input":{"archive":"nested.ar","mode":"create",\
"paths":["a\\\\b"]},"name":"maps archive read, member and extraction failures","tool":"ar",\
"expect":{"before":{"$before":0},"check":{"$check":0}}},{"input":{"archive":true,"destination":"copy",\
"sources":["loop"]},"name":"rethrows a non-missing symlink referent error","tool":"cp",\
"expect":{"before":{"$before":1},"error":"access"}},{"input":{"input":"dir","output":"out.bin"},\
"name":"maps a directory input read failure","tool":"dd","expect":{"before":{"$before":2},\
"error":"not-file"}},{"input":{"left":"left","recursive":true,"right":"right"},"name":"maps an unreadable \
diff input and reports one-sided entries","tool":"diff","expect":{"before":{"$before":3},\
"check":{"$check":1}}},{"input":{"follow":true,"oneFileSystem":true,"paths":["."]},"name":"dedupes hard \
links and stays on one filesystem","tool":"du","expect":{"before":{"$before":4},"check":{"$check":2}}},\
{"input":{"paths":["."],"type":"l"},"name":"covers default paths, shallow roots and special file types",\
"tool":"find","expect":{"before":{"$before":5},"metadata":{"found":{"$value":0}}}},\
{"input":{"paths":["owned"],"uid":{"$value":1}},"name":"maps an ownership change failure","tool":"chown",\
"expect":{"before":{"$before":6},"error":"access"}}]}
`;
defineJsonSuite(Q1, {
  ...{ before: [...errnoBeforeA, ...errnoBeforeB], check: [...[archiveCheck, diffCheck], duCheck] },
  ...{ setup, values: [mv('magic1'), mv('magic0')] },
});
