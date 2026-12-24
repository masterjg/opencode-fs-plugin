import { defineDecodedSuite } from './misc-options.js';

const Q1: string = `
  eyJ0aXRsZSI6ImNobW9kIiwiY2FzZXMiOlt7ImlucHV0Ijp7ImNoYW5nZXMiOnRydWUsIm1vZGUiOiI2MDAiLCJwYXRocyI6WyJh
  bHBoYSJdfSwibmFtZSI6ImNoYW5nZXMgbW9kZXMgcmVjdXJzaXZlbHkgYW5kIGJ5IHJlZmVyZW5jZSIsInRvb2wiOiJjaG1vZCIs
  ImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6MH0sImNoZWNrIjp7IiRjaGVjayI6MH19fSx7ImlucHV0Ijp7Im1vZGUiOiJ1
  PXJ3eCxnbz1yeCIsInBhdGhzIjpbImRpciJdLCJyZWN1cnNpdmUiOnRydWUsInZlcmJvc2UiOnRydWV9LCJuYW1lIjoiY2hhbmdl
  cyBtb2RlcyByZWN1cnNpdmVseSIsInRvb2wiOiJjaG1vZCIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6MX0sImNoZWNr
  Ijp7IiRjaGVjayI6MX19fSx7ImlucHV0Ijp7InBhdGhzIjpbImFscGhhIl19LCJuYW1lIjoicmVqZWN0cyBhIGNoYW5nZSB3aXRo
  b3V0IGEgbW9kZSBvciByZWZlcmVuY2UiLCJ0b29sIjoiY2htb2QiLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjJ9LCJl
  cnJvciI6ImludmFsaWQifX0seyJpbnB1dCI6eyJtb2RlIjoiYmFkIiwicGF0aHMiOlsiYWxwaGEiXX0sIm5hbWUiOiJyZWplY3Rz
  IGFuIGludmFsaWQgbW9kZSIsInRvb2wiOiJjaG1vZCIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6M30sImVycm9yIjoi
  aW52YWxpZCJ9fSx7ImlucHV0Ijp7InBhdGhzIjpbImRpci9iIl0sInJlZmVyZW5jZSI6ImFscGhhIn0sIm5hbWUiOiJjaGFuZ2Vz
  IG1vZGVzIGJ5IHJlZmVyZW5jZSIsInRvb2wiOiJjaG1vZCIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6NH0sImNoZWNr
  Ijp7IiRjaGVjayI6Mn19fV19
`;

const HOOKS: string = String.raw `
{
  "before": [
    {
      "entries": {
        "alpha": "x"
      }
    },
    {
      "entries": {
        "dir": null,
        "dir/b": "x"
      }
    },
    {
      "entries": {
        "alpha": "x"
      }
    },
    {
      "entries": {
        "alpha": "x"
      }
    },
    {
      "entries": {
        "alpha": "x",
        "dir": null,
        "dir/b": "x"
      },
      "chmod": {
        "alpha": 384
      }
    }
  ],
  "check": [
    {
      "mode": [
        "alpha",
        384
      ]
    },
    {
      "mode": [
        "dir/b",
        493
      ]
    },
    {
      "mode": [
        "dir/b",
        384
      ]
    }
  ]
}
`;

defineDecodedSuite(Q1, HOOKS);
