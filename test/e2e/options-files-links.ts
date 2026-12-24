import { optionTables } from './misc-options.js';
import type { Table } from './misc-tables.js';

const Q1: string = `
  W1sibG4gYW5kIGNobW9kIGNvdmVyIG11bHRpLXNvdXJjZSwgZm9yY2UsIHJlbGF0aXZlIGFuZCBuby1mb2xsb3cgZXJyb3JzIix7
  IiRzZXR1cCI6MH0sW3siaW5wdXQiOnsiZGVzdGluYXRpb24iOiJkZXN0Iiwic291cmNlcyI6WyJhbHBoYSIsImJyYXZvIl0sInN5
  bWJvbGljIjp0cnVlfSwibmFtZSI6ImxpbmtzIG11bHRpcGxlIHNvdXJjZXMgaW50byBhIGRpcmVjdG9yeSIsInRvb2wiOiJsbiIs
  ImV4cGVjdCI6eyJleGlzdHMiOlt7InBhdGgiOiJkZXN0L2FscGhhIiwidmFsdWUiOnRydWV9XX19LHsiaW5wdXQiOnsiZGVzdGlu
  YXRpb24iOiJtaXNzaW5nLWRlc3QiLCJzb3VyY2VzIjpbImFscGhhIiwiYnJhdm8iXX0sIm5hbWUiOiJyZXF1aXJlcyBhIGRlc3Rp
  bmF0aW9uIGRpcmVjdG9yeSBmb3IgbXVsdGlwbGUgc291cmNlcyIsInRvb2wiOiJsbiIsImV4cGVjdCI6Im5vdC1kaXJlY3Rvcnki
  fSx7ImlucHV0Ijp7ImRlc3RpbmF0aW9uIjoiaGFyZCIsIm5vRGVyZWZlcmVuY2UiOnRydWUsInNvdXJjZXMiOlsiYWxwaGEiXX0s
  Im5hbWUiOiJjcmVhdGVzIGEgaGFyZCBsaW5rIHdpdGhvdXQgZm9sbG93aW5nIiwidG9vbCI6ImxuIiwiZXhwZWN0Ijp7fX0seyJp
  bnB1dCI6eyJkZXN0aW5hdGlvbiI6ImhhcmQiLCJmb3JjZSI6dHJ1ZSwibm9EZXJlZmVyZW5jZSI6dHJ1ZSwic291cmNlcyI6WyJh
  bHBoYSJdfSwibmFtZSI6ImZvcmNlcyBhIGhhcmQgbGluayBvdmVyIGFuIGV4aXN0aW5nIGVudHJ5IiwidG9vbCI6ImxuIiwiZXhw
  ZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjowfX19LHsiaW5wdXQiOnsiZGVzdGluYXRpb24iOiJyZWwiLCJyZWxhdGl2ZSI6dHJ1
  ZSwic291cmNlcyI6WyJhbHBoYSJdLCJzeW1ib2xpYyI6dHJ1ZX0sIm5hbWUiOiJjcmVhdGVzIGEgcmVsYXRpdmUgc3ltYm9saWMg
  bGluayIsInRvb2wiOiJsbiIsImV4cGVjdCI6e319LHsiaW5wdXQiOnsibW9kZSI6IjYwMCIsIm5vRGVyZWZlcmVuY2UiOnRydWUs
  InBhdGhzIjpbImFscGhhIl19LCJuYW1lIjoiY2hhbmdlcyBhIHJlZ3VsYXIgZmlsZSBtb2RlIHdpdGhvdXQgZm9sbG93aW5nIiwi
  dG9vbCI6ImNobW9kIiwiZXhwZWN0Ijp7fX0seyJpbnB1dCI6eyJtb2RlIjoiNjAwIiwibm9EZXJlZmVyZW5jZSI6dHJ1ZSwicGF0
  aHMiOlsibGluayJdfSwibmFtZSI6InJlamVjdHMgbm8tZm9sbG93IGNobW9kIG9uIGEgc3ltbGluayIsInRvb2wiOiJjaG1vZCIs
  ImV4cGVjdCI6InVuc3VwcG9ydGVkIn0seyJpbnB1dCI6eyJtb2RlIjoiNjAwIiwicGF0aHMiOlsiYWxwaGEiXSwic2lsZW50Ijp0
  cnVlfSwibmFtZSI6ImNoYW5nZXMgbW9kZXMgc2lsZW50bHkiLCJ0b29sIjoiY2htb2QiLCJleHBlY3QiOnt9fSx7ImlucHV0Ijp7
  ImNoYW5nZXMiOnRydWUsIm1vZGUiOiI2MDAiLCJwYXRocyI6WyJhbHBoYSJdfSwibmFtZSI6InJlcG9ydHMgY2hhbmdlZCBtb2Rl
  cyIsInRvb2wiOiJjaG1vZCIsImV4cGVjdCI6e319LHsiaW5wdXQiOnsiY2hhbmdlcyI6dHJ1ZSwibW9kZSI6IjY0NCIsInBhdGhz
  IjpbImFscGhhIl19LCJuYW1lIjoibGVhdmVzIGFuIHVuY2hhbmdlZCBtb2RlIGFsb25lIiwidG9vbCI6ImNobW9kIiwiZXhwZWN0
  Ijp7fX0seyJpbnB1dCI6eyJtb2RlIjoiNjAwIiwicGF0aHMiOlsiYWxwaGEiXSwicmVjdXJzaXZlIjp0cnVlfSwibmFtZSI6ImNo
  YW5nZXMgbW9kZXMgcmVjdXJzaXZlbHkiLCJ0b29sIjoiY2htb2QiLCJleHBlY3QiOnt9fV1dXQ==
`;

const HOOKS: string = String.raw `
{
  "before": [
    {
      "entries": {
        "hard": {
          "hardlink": "alpha"
        }
      }
    }
  ],
  "setup": [
    {
      "entries": {
        "alpha": "a",
        "bravo": "b",
        "dest": null,
        "link": {
          "symlink": "alpha"
        }
      }
    }
  ]
}
`;

export const LINK_TABLES: readonly Table[] = optionTables(Q1, HOOKS);
