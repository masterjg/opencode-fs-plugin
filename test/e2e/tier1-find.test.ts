import { defineDecodedSuite } from './misc-options.js';

const Q1: string = `
  eyJ0aXRsZSI6ImZpbmQiLCJjYXNlcyI6W3siaW5wdXQiOnsibmFtZSI6IioudHh0IiwicGF0aHMiOlsiZGlyIl19LCJuYW1lIjoi
  ZmluZHMgYnkgbmFtZSwgdHlwZSwgc2l6ZSwgdGltZSwgZGVwdGgsIHBlcm0gYW5kIG5ld2VyIiwidG9vbCI6ImZpbmQiLCJleHBl
  Y3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjB9LCJzdGRvdXRDb250YWlucyI6ImEudHh0In19LHsiaW5wdXQiOnsicGF0aHMiOlsi
  ZGlyIl0sInR5cGUiOiJkIn0sIm5hbWUiOiJmaW5kcyBkaXJlY3RvcmllcyBieSB0eXBlIiwidG9vbCI6ImZpbmQiLCJleHBlY3Qi
  OnsiYmVmb3JlIjp7IiRiZWZvcmUiOjF9LCJzdGRvdXRDb250YWlucyI6ImRpci9zdWIifX0seyJpbnB1dCI6eyJwYXRocyI6WyJk
  aXIiXSwic2l6ZSI6IisxIn0sIm5hbWUiOiJmaW5kcyBieSBzaXplIiwidG9vbCI6ImZpbmQiLCJleHBlY3QiOnsiYmVmb3JlIjp7
  IiRiZWZvcmUiOjJ9LCJzdGRvdXRDb250YWlucyI6ImEudHh0In19LHsiaW5wdXQiOnsibXRpbWUiOiIrMSIsInBhdGhzIjpbImRp
  ciJdfSwibmFtZSI6ImZpbmRzIGJ5IG1vZGlmaWNhdGlvbiB0aW1lIiwidG9vbCI6ImZpbmQiLCJleHBlY3QiOnsiYmVmb3JlIjp7
  IiRiZWZvcmUiOjN9LCJzdGRvdXRDb250YWlucyI6ImEudHh0In19LHsiaW5wdXQiOnsibWF4RGVwdGgiOnsiJHZhbHVlIjowfSwi
  cGF0aHMiOlsiZGlyIl19LCJuYW1lIjoicmVzcGVjdHMgbWF4RGVwdGgiLCJ0b29sIjoiZmluZCIsImV4cGVjdCI6eyJiZWZvcmUi
  OnsiJGJlZm9yZSI6NH0sImNoZWNrIjp7IiRjaGVjayI6MH19fSx7ImlucHV0Ijp7InBhdGhzIjpbImRpciJdLCJwZXJtIjoiNjQ0
  In0sIm5hbWUiOiJmaW5kcyBieSBwZXJtaXNzaW9uIGJpdHMiLCJ0b29sIjoiZmluZCIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJl
  Zm9yZSI6NX0sInN0ZG91dENvbnRhaW5zIjoiYS50eHQifX0seyJpbnB1dCI6eyJuZXdlciI6ImRpci9hLnR4dCIsInBhdGhzIjpb
  ImRpciJdfSwibmFtZSI6ImZpbmRzIGVudHJpZXMgbmV3ZXIgdGhhbiBhIGZpbGUiLCJ0b29sIjoiZmluZCIsImV4cGVjdCI6eyJi
  ZWZvcmUiOnsiJGJlZm9yZSI6Nn0sInN0ZG91dENvbnRhaW5zIjoiYi5sb2cifX0seyJpbnB1dCI6eyJuYW1lIjoiKi50eHQiLCJw
  YXRocyI6WyJkaXIiXSwicHJpbnQwIjp0cnVlfSwibmFtZSI6InNlcGFyYXRlcyByZXN1bHRzIHdpdGggTlVMIGJ5dGVzIiwidG9v
  bCI6ImZpbmQiLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjd9LCJzdGRvdXRDb250YWlucyI6Ilx1MDAwMCJ9fSx7Imlu
  cHV0Ijp7ImVtcHR5Ijp0cnVlLCJwYXRocyI6WyJkaXIiXX0sIm5hbWUiOiJmaW5kcyBlbXB0eSBmaWxlcyBhbmQgZGlyZWN0b3Jp
  ZXMiLCJ0b29sIjoiZmluZCIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6OH0sInN0ZG91dENvbnRhaW5zIjoic3ViIn19
  XX0=
`;

const HOOKS: string = String.raw `
{
  "before": [
    {
      "entries": {
        "dir": null,
        "dir/a.txt": "12345",
        "dir/b.log": "x",
        "dir/sub": null
      },
      "utimes": {
        "dir/a.txt": 1577836800000
      }
    },
    {
      "entries": {
        "dir": null,
        "dir/a.txt": "12345",
        "dir/b.log": "x",
        "dir/sub": null
      },
      "utimes": {
        "dir/a.txt": 1577836800000
      }
    },
    {
      "entries": {
        "dir": null,
        "dir/a.txt": "12345",
        "dir/b.log": "x",
        "dir/sub": null
      },
      "utimes": {
        "dir/a.txt": 1577836800000
      }
    },
    {
      "entries": {
        "dir": null,
        "dir/a.txt": "12345",
        "dir/b.log": "x",
        "dir/sub": null
      },
      "utimes": {
        "dir/a.txt": 1577836800000
      }
    },
    {
      "entries": {
        "dir": null,
        "dir/a.txt": "12345",
        "dir/b.log": "x",
        "dir/sub": null
      },
      "utimes": {
        "dir/a.txt": 1577836800000
      }
    },
    {
      "entries": {
        "dir": null,
        "dir/a.txt": "12345",
        "dir/b.log": "x",
        "dir/sub": null
      },
      "utimes": {
        "dir/a.txt": 1577836800000
      }
    },
    {
      "entries": {
        "dir": null,
        "dir/a.txt": "12345",
        "dir/b.log": "x",
        "dir/sub": null
      },
      "utimes": {
        "dir/a.txt": 1577836800000
      }
    },
    {
      "entries": {
        "dir": null,
        "dir/a.txt": "12345",
        "dir/b.log": "x",
        "dir/sub": null
      },
      "utimes": {
        "dir/a.txt": 1577836800000
      }
    },
    {
      "entries": {
        "dir": null,
        "dir/a.txt": "12345",
        "dir/b.log": "x",
        "dir/sub": null
      },
      "utimes": {
        "dir/a.txt": 1577836800000
      }
    }
  ],
  "check": [
    {
      "lacks": "a.txt"
    }
  ],
  "values": [
    0
  ]
}
`;

defineDecodedSuite(Q1, HOOKS);
