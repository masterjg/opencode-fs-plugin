import { optionTables } from './misc-options.js';
import type { Table } from './misc-tables.js';

const Q1: string = `
  W1siZ3ppcCwgbWt0ZW1wIGFuZCB0cmFzaCBjb3ZlciBmb3JjZSwgc3VmZml4IGFuZCBjb2xsaXNpb25zIix7IiRzZXR1cCI6MH0s
  W3siaW5wdXQiOnsia2VlcCI6dHJ1ZSwicGF0aHMiOlsiYWxwaGEiXX0sIm5hbWUiOiJrZWVwcyB0aGUgc291cmNlIGZpbGUiLCJ0
  b29sIjoiZ3ppcCIsImV4cGVjdCI6e319LHsiaW5wdXQiOnsiZm9yY2UiOnRydWUsInBhdGhzIjpbImFscGhhIl19LCJuYW1lIjoi
  b3ZlcndyaXRlcyBhbiBleGlzdGluZyBhcmNoaXZlIHdpdGggZm9yY2UiLCJ0b29sIjoiZ3ppcCIsImV4cGVjdCI6eyJiZWZvcmUi
  OnsiJGJlZm9yZSI6MH19fSx7ImlucHV0Ijp7fSwibmFtZSI6InJlamVjdHMgZ3ppcCB3aXRob3V0IHBhdGhzIiwidG9vbCI6Imd6
  aXAiLCJleHBlY3QiOiJpbnZhbGlkIn0seyJpbnB1dCI6e30sIm5hbWUiOiJyZWplY3RzIGd1bnppcCB3aXRob3V0IHBhdGhzIiwi
  dG9vbCI6Imd1bnppcCIsImV4cGVjdCI6ImludmFsaWQifSx7ImlucHV0Ijp7InBhdGhzIjpbIm9uZS9zYW1lIiwidHdvL3NhbWUi
  XX0sIm5hbWUiOiJyZXNvbHZlcyB0cmFzaCBjb2xsaXNpb25zIiwidG9vbCI6InRyYXNoIiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIk
  YmVmb3JlIjoxfSwiY2hlY2siOnsiJGNoZWNrIjowfX19LHsiaW5wdXQiOnsic3VmZml4IjoiLnN1ZiIsInRlbXBsYXRlIjoieC5Y
  WFgiLCJ0bXBkaXIiOiIuIn0sIm5hbWUiOiJjcmVhdGVzIGEgc3VmZml4ZWQgdGVtcG9yYXJ5IGZpbGUiLCJ0b29sIjoibWt0ZW1w
  IiwiZXhwZWN0Ijp7ImNoZWNrIjp7IiRjaGVjayI6MX19fSx7ImlucHV0Ijp7ImRpcmVjdG9yeSI6dHJ1ZSwidGVtcGxhdGUiOiJk
  LlhYWCIsInRtcGRpciI6Ii4ifSwibmFtZSI6ImNyZWF0ZXMgYSB0ZW1wb3JhcnkgZGlyZWN0b3J5IiwidG9vbCI6Im1rdGVtcCIs
  ImV4cGVjdCI6eyJjaGVjayI6eyIkY2hlY2siOjJ9fX0seyJpbnB1dCI6eyJ0ZW1wbGF0ZSI6ImJhZCIsInRtcGRpciI6Ii4ifSwi
  bmFtZSI6InJlamVjdHMgYSB0ZW1wbGF0ZSB3aXRob3V0IGEgcmFuZG9tIHJ1biIsInRvb2wiOiJta3RlbXAiLCJleHBlY3QiOiJp
  bnZhbGlkIn1dXV0=
`;

const HOOKS: string = String.raw `
{
  "before": [
    {
      "entries": {
        "a.gz": "old"
      }
    },
    {
      "entries": {
        "one/same": "1",
        "two/same": "2"
      },
      "dataHome": true
    }
  ],
  "check": [
    {
      "trash": [
        "same",
        "same.1"
      ]
    },
    {
      "has": ".suf"
    },
    {
      "exists": true
    }
  ],
  "setup": [
    {
      "entries": {
        "alpha": "a"
      }
    }
  ]
}
`;

export const ARCHIVE_TABLES: readonly Table[] = optionTables(Q1, HOOKS);
