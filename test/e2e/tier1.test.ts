import { defineDecodedSuite } from './misc-options.js';

const Q1: string = `
  eyJ0aXRsZSI6ImNwIGFuZCBtdiIsImNhc2VzIjpbeyJpbnB1dCI6eyJkZXN0aW5hdGlvbiI6ImIudHh0IiwicHJlc2VydmUiOnRy
  dWUsInNvdXJjZXMiOlsiYS50eHQiXX0sIm5hbWUiOiJjb3BpZXMgZmlsZXMgYW5kIGRpcmVjdG9yaWVzLCBwcmVzZXJ2aW5nIG1v
  ZGUiLCJ0b29sIjoiY3AiLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjB9LCJjaGVjayI6eyIkY2hlY2siOjB9LCJmaWxl
  Ijp7ImNvbnRlbnQiOiJhbHBoYSIsInBhdGgiOiJiLnR4dCJ9fX0seyJpbnB1dCI6eyJkZXN0aW5hdGlvbiI6ImNvcHkiLCJyZWN1
  cnNpdmUiOnRydWUsInNvdXJjZXMiOlsiZGlyIl19LCJuYW1lIjoiY29waWVzIGRpcmVjdG9yaWVzIHJlY3Vyc2l2ZWx5IiwidG9v
  bCI6ImNwIiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjoxfSwiZmlsZSI6eyJjb250ZW50IjoieCIsInBhdGgiOiJjb3B5
  L3N1Yi9maWxlIn19fSx7ImlucHV0Ijp7ImRlc3RpbmF0aW9uIjoiZGVzdCIsInNvdXJjZXMiOlsiYWxwaGEiLCJicmF2byJdfSwi
  bmFtZSI6ImNvcGllcyBtdWx0aXBsZSBzb3VyY2VzIGludG8gYSBkaXJlY3RvcnkiLCJ0b29sIjoiY3AiLCJleHBlY3QiOnsiYmVm
  b3JlIjp7IiRiZWZvcmUiOjJ9LCJleGlzdHMiOlt7InBhdGgiOiJkZXN0L2FscGhhIiwidmFsdWUiOnRydWV9LHsicGF0aCI6ImRl
  c3QvYnJhdm8iLCJ2YWx1ZSI6dHJ1ZX1dfX0seyJpbnB1dCI6eyJkZXN0aW5hdGlvbiI6IngiLCJzb3VyY2VzIjpbImRpciJdfSwi
  bmFtZSI6InJlamVjdHMgZGlyZWN0b3J5IGNvcGllcyB3aXRob3V0IHJlY3Vyc2lvbiBhbmQgc2VsZi1jb3B5IiwidG9vbCI6ImNw
  IiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjozfSwiZXJyb3IiOiJub3QtZmlsZSJ9fSx7ImlucHV0Ijp7ImRlc3RpbmF0
  aW9uIjoiZGlyL2lubmVyIiwicmVjdXJzaXZlIjp0cnVlLCJzb3VyY2VzIjpbImRpciJdfSwibmFtZSI6InJlamVjdHMgYSByZWN1
  cnNpdmUgY29weSBpbnRvIGl0c2VsZiIsInRvb2wiOiJjcCIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6NH0sImVycm9y
  IjoiaW52YWxpZCJ9fSx7ImlucHV0Ijp7ImRlc3RpbmF0aW9uIjoiYmV0YSIsIm5vQ2xvYmJlciI6dHJ1ZSwic291cmNlcyI6WyJh
  bHBoYSJdfSwibmFtZSI6Imhvbm9ycyBub0Nsb2JiZXIgYW5kIGFyY2hpdmUgc3ltbGlua3MiLCJ0b29sIjoiY3AiLCJleHBlY3Qi
  OnsiYmVmb3JlIjp7IiRiZWZvcmUiOjV9LCJmaWxlIjp7ImNvbnRlbnQiOiJvbGQiLCJwYXRoIjoiYmV0YSJ9fX0seyJpbnB1dCI6
  eyJhcmNoaXZlIjp0cnVlLCJkZXN0aW5hdGlvbiI6ImxpbmstY29weSIsInNvdXJjZXMiOlsibGluayJdfSwibmFtZSI6InByZXNl
  cnZlcyBzeW1saW5rcyBpbiBhcmNoaXZlIGNvcGllcyIsInRvb2wiOiJjcCIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6
  Nn0sImNoZWNrIjp7IiRjaGVjayI6MX19fSx7ImlucHV0Ijp7ImRlc3RpbmF0aW9uIjoiYmV0YSIsInNvdXJjZXMiOlsiYWxwaGEi
  XX0sIm5hbWUiOiJtb3ZlcyBmaWxlcyBhbmQgZGlyZWN0b3JpZXMsIGluY2x1ZGluZyBtdWx0aXBsZSBzb3VyY2VzIiwidG9vbCI6
  Im12IiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjo3fSwiZXhpc3RzIjpbeyJwYXRoIjoiYWxwaGEiLCJ2YWx1ZSI6ZmFs
  c2V9XSwiZmlsZSI6eyJjb250ZW50IjoiYWxwaGEiLCJwYXRoIjoiYmV0YSJ9fX0seyJpbnB1dCI6eyJkZXN0aW5hdGlvbiI6ImRl
  c3QiLCJzb3VyY2VzIjpbImJyYXZvIiwiY2hhcmxpZSJdfSwibmFtZSI6Im1vdmVzIG11bHRpcGxlIHNvdXJjZXMgaW50byBhIGRp
  cmVjdG9yeSIsInRvb2wiOiJtdiIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6OH0sImV4aXN0cyI6W3sicGF0aCI6ImRl
  c3QvYnJhdm8iLCJ2YWx1ZSI6dHJ1ZX0seyJwYXRoIjoiZGVzdC9jaGFybGllIiwidmFsdWUiOnRydWV9XX19LHsiaW5wdXQiOnsi
  ZGVzdGluYXRpb24iOiJyZW5hbWVkIiwic291cmNlcyI6WyJkaXIiXX0sIm5hbWUiOiJyZW5hbWVzIGEgZGlyZWN0b3J5IiwidG9v
  bCI6Im12IiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjo5fSwiZXhpc3RzIjpbeyJwYXRoIjoicmVuYW1lZCIsInZhbHVl
  Ijp0cnVlfV19fSx7ImlucHV0Ijp7ImRlc3RpbmF0aW9uIjoieCIsInNvdXJjZXMiOlsiLiJdfSwibmFtZSI6InJlZnVzZXMgbW92
  aW5nIHRoZSBzYW5kYm94IHJvb3QiLCJ0b29sIjoibXYiLCJleHBlY3QiOiJvdXRzaWRlIn1dfQ==
`;

const HOOKS: string = String.raw `
{
  "before": [
    {
      "entries": {
        "a.txt": "alpha"
      },
      "chmod": {
        "a.txt": 416
      }
    },
    {
      "entries": {
        "dir": null,
        "dir/sub": null,
        "dir/sub/file": "x"
      }
    },
    {
      "entries": {
        "alpha": "a",
        "bravo": "b",
        "dest": null
      }
    },
    {
      "entries": {
        "dir": null
      }
    },
    {
      "entries": {
        "dir": null
      }
    },
    {
      "entries": {
        "alpha": "new",
        "beta": "old"
      }
    },
    {
      "outsideLink": "link"
    },
    {
      "entries": {
        "alpha": "alpha"
      }
    },
    {
      "entries": {
        "bravo": "b",
        "charlie": "c",
        "dest": null
      }
    },
    {
      "entries": {
        "dir": null
      }
    }
  ],
  "check": [
    {
      "mode": [
        "b.txt",
        416
      ]
    },
    {
      "symlink": "link-copy"
    }
  ]
}
`;

defineDecodedSuite(Q1, HOOKS);
