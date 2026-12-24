import { defineDecodedSuite } from './misc-options.js';

const Q1: string = `
  eyJ0aXRsZSI6ImxpbmtzIiwiY2FzZXMiOlt7ImlucHV0Ijp7ImRlc3RpbmF0aW9uIjoic3ltIiwic291cmNlcyI6WyJ0YXJnZXQi
  XSwic3ltYm9saWMiOnRydWV9LCJuYW1lIjoiY3JlYXRlcyBhbmQgcmVhZHMgc3ltYm9saWMgYW5kIGhhcmQgbGlua3MiLCJ0b29s
  IjoibG4iLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjB9LCJjaGVjayI6eyIkY2hlY2siOjB9fX0seyJpbnB1dCI6eyJw
  YXRocyI6WyJzeW0iXX0sIm5hbWUiOiJyZWFkcyBhIHN5bWJvbGljIGxpbmsiLCJ0b29sIjoicmVhZGxpbmsiLCJleHBlY3QiOnsi
  YmVmb3JlIjp7IiRiZWZvcmUiOjF9LCJzdGRvdXRDb250YWlucyI6InRhcmdldCJ9fSx7ImlucHV0Ijp7Im1vZGUiOiJjYW5vbmlj
  YWwiLCJwYXRocyI6WyJzeW0iXX0sIm5hbWUiOiJyZXNvbHZlcyBhIGNhbm9uaWNhbCBzeW1ib2xpYyBsaW5rIiwidG9vbCI6InJl
  YWRsaW5rIiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjoyfSwiY2hlY2siOnsiJGNoZWNrIjoxfX19LHsiaW5wdXQiOnsi
  bW9kZSI6ImNhbm9uaWNhbCIsInBhdGhzIjpbImRhbmdsaW5nIl19LCJuYW1lIjoicmVzb2x2ZXMgYSBkYW5nbGluZyBjYW5vbmlj
  YWwgdGFyZ2V0IiwidG9vbCI6InJlYWRsaW5rIiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjozfSwiY2hlY2siOnsiJGNo
  ZWNrIjoyfX19LHsiaW5wdXQiOnsibW9kZSI6ImNhbm9uaWNhbCIsInBhdGhzIjpbImN5Y2xlMSJdfSwibmFtZSI6InJlamVjdHMg
  YSBzeW1ib2xpYyBsaW5rIGN5Y2xlIiwidG9vbCI6InJlYWRsaW5rIiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjo0fSwi
  ZXJyb3IiOiJpbyJ9fSx7ImlucHV0Ijp7Im1vZGUiOiJleGlzdGluZyIsIm5vTmV3bGluZSI6dHJ1ZSwicGF0aHMiOlsic3ltIl19
  LCJuYW1lIjoicmVhZHMgYW4gZXhpc3RpbmcgdGFyZ2V0IHdpdGhvdXQgYSBuZXdsaW5lIiwidG9vbCI6InJlYWRsaW5rIiwiZXhw
  ZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjo1fSwiY2hlY2siOnsiJGNoZWNrIjozfX19LHsiaW5wdXQiOnsibW9kZSI6Im1pc3Np
  bmciLCJwYXRocyI6WyJub3BlIl19LCJuYW1lIjoicmVwb3J0cyBhIG1pc3NpbmcgbGluayB0YXJnZXQiLCJ0b29sIjoicmVhZGxp
  bmsiLCJleHBlY3QiOnsic3Rkb3V0Q29udGFpbnMiOiJub3BlIn19LHsiaW5wdXQiOnsiZGVzdGluYXRpb24iOiJoYXJkIiwic291
  cmNlcyI6WyJ0YXJnZXQiXX0sIm5hbWUiOiJjcmVhdGVzIGEgaGFyZCBsaW5rIiwidG9vbCI6ImxuIiwiZXhwZWN0Ijp7ImJlZm9y
  ZSI6eyIkYmVmb3JlIjo2fSwiY2hlY2siOnsiJGNoZWNrIjo0fX19LHsiaW5wdXQiOnsiZGVzdGluYXRpb24iOiJyZWwiLCJyZWxh
  dGl2ZSI6dHJ1ZSwic291cmNlcyI6WyJ0YXJnZXQiXSwic3ltYm9saWMiOnRydWV9LCJuYW1lIjoiY3JlYXRlcyBhIHJlbGF0aXZl
  IHN5bWJvbGljIGxpbmsiLCJ0b29sIjoibG4iLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjd9LCJzeW1saW5rIjp7InBh
  dGgiOiJyZWwiLCJ0YXJnZXQiOiJ0YXJnZXQifX19LHsiaW5wdXQiOnsiZGVzdGluYXRpb24iOiJyZWwiLCJmb3JjZSI6dHJ1ZSwi
  c291cmNlcyI6WyJ0YXJnZXQiXSwic3ltYm9saWMiOnRydWV9LCJuYW1lIjoicmVwbGFjZXMgYSBzeW1ib2xpYyBsaW5rIHdpdGgg
  Zm9yY2UiLCJ0b29sIjoibG4iLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjh9LCJzeW1saW5rIjp7InBhdGgiOiJyZWwi
  LCJ0YXJnZXQiOiJ0YXJnZXQifX19LHsiaW5wdXQiOnsicGF0aHMiOlsidGFyZ2V0Il19LCJuYW1lIjoicmVqZWN0cyByZWFkaW5n
  IGEgcmVndWxhciBmaWxlIiwidG9vbCI6InJlYWRsaW5rIiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjo5fSwiZXJyb3Ii
  OiJub3QtZmlsZSJ9fV19
`;

const HOOKS: string = String.raw `
{
  "before": [
    {
      "entries": {
        "target": "x"
      }
    },
    {
      "entries": {
        "sym": {
          "symlink": "target"
        },
        "target": "x"
      }
    },
    {
      "entries": {
        "sym": {
          "symlink": "target"
        },
        "target": "x"
      }
    },
    {
      "entries": {
        "dangling": {
          "symlink": "missing-target"
        }
      }
    },
    {
      "entries": {
        "cycle1": {
          "symlink": "cycle2"
        },
        "cycle2": {
          "symlink": "cycle1"
        }
      }
    },
    {
      "entries": {
        "sym": {
          "symlink": "target"
        },
        "target": "x"
      }
    },
    {
      "entries": {
        "target": "x"
      }
    },
    {
      "entries": {
        "target": "x"
      }
    },
    {
      "entries": {
        "rel": {
          "symlink": "target"
        },
        "target": "x"
      }
    },
    {
      "entries": {
        "target": "x"
      }
    }
  ],
  "check": [
    {
      "symlink": "sym"
    },
    {
      "hasPath": "target"
    },
    {
      "hasPath": "missing-target"
    },
    {
      "pathEquals": "target"
    },
    {
      "hardlink": [
        "hard",
        "target"
      ]
    }
  ]
}
`;

defineDecodedSuite(Q1, HOOKS);
