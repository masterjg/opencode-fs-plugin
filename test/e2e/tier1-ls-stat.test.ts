import { defineDecodedCases } from './misc-options.js';

const Q1: string = `
  W3siaW5wdXQiOnt9LCJuYW1lIjoibGlzdHMgbmFtZXMsIGhpZGRlbiBlbnRyaWVzLCBsb25nIGZvcm0gYW5kIHJlY3Vyc2l2ZSBv
  dXRwdXQiLCJ0b29sIjoibHMiLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjB9LCJjaGVjayI6eyIkY2hlY2siOjB9LCJz
  dGRvdXRDb250YWlucyI6InZpc2libGUifX0seyJpbnB1dCI6eyJhbGwiOnRydWUsImNsYXNzaWZ5Ijp0cnVlLCJodW1hbiI6dHJ1
  ZSwibG9uZyI6dHJ1ZX0sIm5hbWUiOiJsaXN0cyBoaWRkZW4sIGxvbmcgYW5kIGNsYXNzaWZpZWQgZW50cmllcyIsInRvb2wiOiJs
  cyIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6MX0sImNoZWNrIjp7IiRjaGVjayI6MX19fSx7ImlucHV0Ijp7InJlY3Vy
  c2l2ZSI6dHJ1ZX0sIm5hbWUiOiJsaXN0cyByZWN1cnNpdmVseSIsInRvb2wiOiJscyIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJl
  Zm9yZSI6Mn0sInN0ZG91dENvbnRhaW5zIjoiY2hpbGQifX0seyJpbnB1dCI6eyJpbm9kZSI6dHJ1ZSwib25lUGVyTGluZSI6dHJ1
  ZSwicmV2ZXJzZSI6dHJ1ZSwic29ydEJ5Ijoic2l6ZSJ9LCJuYW1lIjoic3VwcG9ydHMgZGlyZWN0b3J5LCBpbm9kZSwgc29ydCBh
  bmQgb25lLXBlci1saW5lIG9wdGlvbnMiLCJ0b29sIjoibHMiLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjN9LCJjaGVj
  ayI6eyIkY2hlY2siOjJ9fX0seyJpbnB1dCI6eyJsb25nIjp0cnVlLCJwYXRocyI6WyJiaWciXX0sIm5hbWUiOiJsaXN0cyBhIHNp
  bmdsZSBmaWxlIGluIGxvbmcgZm9ybSIsInRvb2wiOiJscyIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6NH0sInN0ZG91
  dENvbnRhaW5zIjoiYmlnIn19LHsiaW5wdXQiOnsicGF0aHMiOlsiYWxwaGEiXX0sIm5hbWUiOiJmb3JtYXRzIGRlZmF1bHQgYW5k
  IGN1c3RvbSBzdGF0IG91dHB1dCIsInRvb2wiOiJzdGF0IiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjo1fSwiY2hlY2si
  OnsiJGNoZWNrIjozfX19LHsiaW5wdXQiOnsiZm9ybWF0IjoiJW58JXN8JUZ8JWF8JVV8JUd8JWl8JWh8JXh8JVh8JXl8JVl8JXp8
  JVp8JXR8JVR8JUx8JSV8JW58JXR8JVxcIiwicGF0aHMiOlsiYWxwaGEiXX0sIm5hbWUiOiJleHBhbmRzIGEgY3VzdG9tIHN0YXQg
  Zm9ybWF0IiwidG9vbCI6InN0YXQiLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjZ9LCJjaGVjayI6eyIkY2hlY2siOjR9
  fX0seyJpbnB1dCI6eyJmaWxlc3lzdGVtIjp0cnVlLCJwYXRocyI6WyJhbHBoYSJdfSwibmFtZSI6InJlcG9ydHMgZmlsZXN5c3Rl
  bSBpbmZvcm1hdGlvbiIsInRvb2wiOiJzdGF0IiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjo3fSwic3Rkb3V0Q29udGFp
  bnMiOiJCbG9jayBzaXplIn19LHsiaW5wdXQiOnsiZGlyZWN0b3J5Ijp0cnVlLCJsb25nIjp0cnVlLCJwYXRocyI6WyIuIl19LCJu
  YW1lIjoibGlzdHMgYSBkaXJlY3RvcnkgZW50cnkgaXRzZWxmIiwidG9vbCI6ImxzIiwiZXhwZWN0Ijp7InN0ZG91dENvbnRhaW5z
  IjoiLiJ9fV0=
`;

const HOOKS: string = String.raw `
{
  "title": "ls and stat",
  "before": [
    {
      "entries": {
        ".hidden": "x",
        "sub/child": "x",
        "sub": null,
        "visible": "x"
      }
    },
    {
      "entries": {
        ".hidden": "x",
        "sub/child": "x",
        "sub": null,
        "visible": "x"
      }
    },
    {
      "entries": {
        ".hidden": "x",
        "sub/child": "x",
        "sub": null,
        "visible": "x"
      }
    },
    {
      "entries": {
        "big": {
          "buffer": 100
        },
        "small": "x"
      }
    },
    {
      "entries": {
        "big": {
          "buffer": 100
        }
      }
    },
    {
      "entries": {
        "alpha": "hello"
      }
    },
    {
      "entries": {
        "alpha": "hello"
      }
    },
    {
      "entries": {
        "alpha": "hello"
      }
    }
  ],
  "check": [
    {
      "lacks": ".hidden"
    },
    {
      "markers": [
        "total",
        ".hidden",
        "sub/"
      ]
    },
    {
      "lineHas": [
        0,
        "big"
      ]
    },
    {
      "markers": [
        "regular file",
        "Size: 5"
      ]
    },
    {
      "markers": [
        "alpha|5|regular file",
        "%"
      ]
    }
  ]
}
`;

defineDecodedCases(Q1, HOOKS);
