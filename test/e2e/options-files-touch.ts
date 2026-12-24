import { optionTables } from './misc-options.js';
import type { Table } from './misc-tables.js';

const Q1: string = `
  W1sidG91Y2ggYW5kIHRydW5jYXRlIGNvdmVyIG5vLWZvbGxvdywgcmVmZXJlbmNlcyBhbmQgbm8tY3JlYXRlIix7IiRzZXR1cCI6
  MH0sW3siaW5wdXQiOnsibm9EZXJlZmVyZW5jZSI6dHJ1ZSwicGF0aHMiOlsibGluayJdfSwibmFtZSI6InRvdWNoZXMgYSBzeW1s
  aW5rIHdpdGhvdXQgZm9sbG93aW5nIiwidG9vbCI6InRvdWNoIiwiZXhwZWN0Ijp7fX0seyJpbnB1dCI6eyJhY2Nlc3NPbmx5Ijp0
  cnVlLCJwYXRocyI6WyJhbHBoYSJdLCJyZWZlcmVuY2UiOiJhbHBoYSJ9LCJuYW1lIjoidG91Y2hlcyBhY2Nlc3MgdGltZSBmcm9t
  IGEgcmVmZXJlbmNlIiwidG9vbCI6InRvdWNoIiwiZXhwZWN0Ijp7fX0seyJpbnB1dCI6eyJwYXRocyI6WyJhbHBoYSJdLCJ0aW1l
  c3RhbXAiOiIwMTAyMDMwNCJ9LCJuYW1lIjoidG91Y2hlcyBhIHBhcnRpYWwgdGltZXN0YW1wIiwidG9vbCI6InRvdWNoIiwiZXhw
  ZWN0Ijp7fX0seyJpbnB1dCI6eyJwYXRocyI6WyJhbHBoYSJdLCJ0aW1lc3RhbXAiOiI5OTEyMzEyMzU5In0sIm5hbWUiOiJ0b3Vj
  aGVzIHRoZSBlbmQtb2YtY2VudHVyeSB0aW1lc3RhbXAiLCJ0b29sIjoidG91Y2giLCJleHBlY3QiOnt9fSx7ImlucHV0Ijp7Im5v
  Q3JlYXRlIjp0cnVlLCJwYXRocyI6WyJtaXNzaW5nIl19LCJuYW1lIjoic2tpcHMgYSBtaXNzaW5nIHBhdGggd2l0aG91dCBjcmVh
  dGUiLCJ0b29sIjoidG91Y2giLCJleHBlY3QiOnt9fSx7ImlucHV0Ijp7Im5vRGVyZWZlcmVuY2UiOnRydWUsInBhdGhzIjpbImFs
  cGhhIl0sInNpemUiOiIxIn0sIm5hbWUiOiJ0cnVuY2F0ZXMgYSBzeW1saW5rIHdpdGhvdXQgZm9sbG93aW5nIiwidG9vbCI6InRy
  dW5jYXRlIiwiZXhwZWN0Ijp7fX0seyJpbnB1dCI6eyJwYXRocyI6WyJhbHBoYSJdLCJyZWZlcmVuY2UiOiJyZWYifSwibmFtZSI6
  InRydW5jYXRlcyB0byBhIHJlZmVyZW5jZSBzaXplIiwidG9vbCI6InRydW5jYXRlIiwiZXhwZWN0Ijp7fX0seyJpbnB1dCI6eyJu
  b0NyZWF0ZSI6dHJ1ZSwicGF0aHMiOlsibWlzc2luZyJdLCJzaXplIjoiMSJ9LCJuYW1lIjoic2tpcHMgYSBtaXNzaW5nIHBhdGgg
  d2l0aG91dCBjcmVhdGUiLCJ0b29sIjoidHJ1bmNhdGUiLCJleHBlY3QiOnt9fSx7ImlucHV0Ijp7InBhdGhzIjpbImFscGhhIl0s
  InNpemUiOiIrMSJ9LCJuYW1lIjoiZ3Jvd3MgYSBmaWxlIGJ5IGEgcmVsYXRpdmUgc2l6ZSIsInRvb2wiOiJ0cnVuY2F0ZSIsImV4
  cGVjdCI6e319XV1d
`;

const HOOKS: string = String.raw `
{
  "setup": [
    {
      "entries": {
        "alpha": "12345",
        "link": {
          "symlink": "alpha"
        },
        "ref": "123"
      }
    }
  ]
}
`;

export const TOUCH_TABLES: readonly Table[] = optionTables(Q1, HOOKS);
