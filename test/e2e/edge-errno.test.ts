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
  eyJ0aXRsZSI6InRvb2wgZXJybm8gY292ZXJhZ2UiLCJjYXNlcyI6W3siaW5wdXQiOnsiYXJjaGl2ZSI6Im5lc3RlZC5hciIsIm1v
  ZGUiOiJjcmVhdGUiLCJwYXRocyI6WyJhXFxiIl19LCJuYW1lIjoibWFwcyBhcmNoaXZlIHJlYWQsIG1lbWJlciBhbmQgZXh0cmFj
  dGlvbiBmYWlsdXJlcyIsInRvb2wiOiJhciIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6MH0sImNoZWNrIjp7IiRjaGVj
  ayI6MH19fSx7ImlucHV0Ijp7ImFyY2hpdmUiOnRydWUsImRlc3RpbmF0aW9uIjoiY29weSIsInNvdXJjZXMiOlsibG9vcCJdfSwi
  bmFtZSI6InJldGhyb3dzIGEgbm9uLW1pc3Npbmcgc3ltbGluayByZWZlcmVudCBlcnJvciIsInRvb2wiOiJjcCIsImV4cGVjdCI6
  eyJiZWZvcmUiOnsiJGJlZm9yZSI6MX0sImVycm9yIjoiYWNjZXNzIn19LHsiaW5wdXQiOnsiaW5wdXQiOiJkaXIiLCJvdXRwdXQi
  OiJvdXQuYmluIn0sIm5hbWUiOiJtYXBzIGEgZGlyZWN0b3J5IGlucHV0IHJlYWQgZmFpbHVyZSIsInRvb2wiOiJkZCIsImV4cGVj
  dCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6Mn0sImVycm9yIjoibm90LWZpbGUifX0seyJpbnB1dCI6eyJsZWZ0IjoibGVmdCIsInJl
  Y3Vyc2l2ZSI6dHJ1ZSwicmlnaHQiOiJyaWdodCJ9LCJuYW1lIjoibWFwcyBhbiB1bnJlYWRhYmxlIGRpZmYgaW5wdXQgYW5kIHJl
  cG9ydHMgb25lLXNpZGVkIGVudHJpZXMiLCJ0b29sIjoiZGlmZiIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6M30sImNo
  ZWNrIjp7IiRjaGVjayI6MX19fSx7ImlucHV0Ijp7ImZvbGxvdyI6dHJ1ZSwib25lRmlsZVN5c3RlbSI6dHJ1ZSwicGF0aHMiOlsi
  LiJdfSwibmFtZSI6ImRlZHVwZXMgaGFyZCBsaW5rcyBhbmQgc3RheXMgb24gb25lIGZpbGVzeXN0ZW0iLCJ0b29sIjoiZHUiLCJl
  eHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjR9LCJjaGVjayI6eyIkY2hlY2siOjJ9fX0seyJpbnB1dCI6eyJwYXRocyI6WyIu
  Il0sInR5cGUiOiJsIn0sIm5hbWUiOiJjb3ZlcnMgZGVmYXVsdCBwYXRocywgc2hhbGxvdyByb290cyBhbmQgc3BlY2lhbCBmaWxl
  IHR5cGVzIiwidG9vbCI6ImZpbmQiLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjV9LCJtZXRhZGF0YSI6eyJmb3VuZCI6
  eyIkdmFsdWUiOjB9fX19LHsiaW5wdXQiOnsicGF0aHMiOlsib3duZWQiXSwidWlkIjp7IiR2YWx1ZSI6MX19LCJuYW1lIjoibWFw
  cyBhbiBvd25lcnNoaXAgY2hhbmdlIGZhaWx1cmUiLCJ0b29sIjoiY2hvd24iLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUi
  OjZ9LCJlcnJvciI6ImFjY2VzcyJ9fV19
`;
defineJsonSuite(Q1, {
  ...{ before: [...errnoBeforeA, ...errnoBeforeB], check: [...[archiveCheck, diffCheck], duCheck] },
  ...{ setup, values: [mv('magic1'), mv('magic0')] },
});
