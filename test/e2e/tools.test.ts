import { defineDecodedSuite } from './misc-options.js';

const Q1: string = `
  eyJ0aXRsZSI6ImRpcmVjdG9yeSB0b29sIGNhc2VzIiwiY2FzZXMiOlt7ImlucHV0Ijp7InBhdGgiOiJvbmUifSwibmFtZSI6Im1r
  ZGlyIGNyZWF0ZXMgYSBkaXJlY3RvcnkgYW5kIGRlZmF1bHRzIHRvIG5vbi1yZWN1cnNpdmUiLCJ0b29sIjoibWtkaXIiLCJleHBl
  Y3QiOnsiZXhpc3RzIjpbeyJwYXRoIjoib25lIiwidmFsdWUiOnRydWV9XX19LHsiaW5wdXQiOnsicGF0aCI6ImEvYiJ9LCJuYW1l
  IjoibWtkaXIgcmVmdXNlcyBtaXNzaW5nIHBhcmVudHMgd2l0aG91dCBwYXJlbnRzOiB0cnVlIiwidG9vbCI6Im1rZGlyIiwiZXhw
  ZWN0Ijoibm90LWZvdW5kIn0seyJpbnB1dCI6eyJtb2RlIjoiNzAwIiwicGFyZW50cyI6dHJ1ZSwicGF0aCI6ImEvYiIsInZlcmJv
  c2UiOnRydWV9LCJuYW1lIjoibWtkaXIgY3JlYXRlcyBwYXJlbnRzLCBhcHBsaWVzIG1vZGUgYW5kIHJlcG9ydHMgdmVyYm9zZSBv
  dXRwdXQiLCJ0b29sIjoibWtkaXIiLCJleHBlY3QiOnsiY2hlY2siOnsiJGNoZWNrIjowfSwic3Rkb3V0Q29udGFpbnMiOiJEaXJl
  Y3RvcnkgY3JlYXRlZCJ9fSx7ImlucHV0Ijp7InBhcmVudHMiOnRydWUsInBhdGgiOiJvbmUifSwibmFtZSI6Im1rZGlyIHRyZWF0
  cyBleGlzdGluZyBkaXJlY3RvcmllcyBhcyBhIG5vLW9wIHdpdGggcGFyZW50cyIsInRvb2wiOiJta2RpciIsImV4cGVjdCI6eyJi
  ZWZvcmUiOnsiJGJlZm9yZSI6MH0sIm1ldGFkYXRhIjp7ImNyZWF0ZWQiOmZhbHNlfX19LHsiaW5wdXQiOnsicGF0aCI6ImZpbGUi
  fSwibmFtZSI6Im1rZGlyIHJlamVjdHMgZXhpc3RpbmcgZmlsZXMiLCJ0b29sIjoibWtkaXIiLCJleHBlY3QiOnsiYmVmb3JlIjp7
  IiRiZWZvcmUiOjF9LCJlcnJvciI6ImV4aXN0cyJ9fSx7ImlucHV0Ijp7InBhdGgiOiJkaXIifSwibmFtZSI6Im1rZGlyIHJlamVj
  dHMgZXhpc3RpbmcgZGlyZWN0b3JpZXMgd2l0aG91dCBwYXJlbnRzIiwidG9vbCI6Im1rZGlyIiwiZXhwZWN0Ijp7ImJlZm9yZSI6
  eyIkYmVmb3JlIjoyfSwiZXJyb3IiOiJleGlzdHMifX0seyJpbnB1dCI6eyJwYXRoIjoib25lIn0sIm5hbWUiOiJta2RpciBhc2tz
  IGZvciBwZXJtaXNzaW9uIGJlZm9yZSBjcmVhdGluZyIsInRvb2wiOiJta2RpciIsImV4cGVjdCI6eyJjaGVjayI6eyIkY2hlY2si
  OjF9fX0seyJpbnB1dCI6eyJwYXRocyI6WyJlbXB0eSJdLCJ2ZXJib3NlIjp0cnVlfSwibmFtZSI6InJtZGlyIHJlbW92ZXMgZW1w
  dHkgZGlyZWN0b3JpZXMgYW5kIHJlcG9ydHMgdmVyYm9zZSBvdXRwdXQiLCJ0b29sIjoicm1kaXIiLCJleHBlY3QiOnsiYmVmb3Jl
  Ijp7IiRiZWZvcmUiOjN9LCJleGlzdHMiOlt7InBhdGgiOiJlbXB0eSIsInZhbHVlIjpmYWxzZX1dLCJzdGRvdXRDb250YWlucyI6
  IkRpcmVjdG9yeSByZW1vdmVkIn19LHsiaW5wdXQiOnsicGF0aHMiOlsiZmlsZSJdfSwibmFtZSI6InJtZGlyIHJlamVjdHMgZmls
  ZXMiLCJ0b29sIjoicm1kaXIiLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjR9LCJlcnJvciI6Im5vdC1kaXJlY3Rvcnki
  fX0seyJpbnB1dCI6eyJwYXRocyI6WyJsaW5rIl19LCJuYW1lIjoicm1kaXIgcmVqZWN0cyBzeW1saW5rcyIsInRvb2wiOiJybWRp
  ciIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6NX0sImVycm9yIjoibm90LWRpcmVjdG9yeSJ9fSx7ImlucHV0Ijp7InBh
  dGhzIjpbImZ1bGwiXX0sIm5hbWUiOiJybWRpciByZWplY3RzIG5vbi1lbXB0eSBkaXJlY3RvcmllcyIsInRvb2wiOiJybWRpciIs
  ImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6Nn0sImVycm9yIjoibm90LWVtcHR5In19LHsiaW5wdXQiOnsiaWdub3JlTm9u
  RW1wdHkiOnRydWUsInBhdGhzIjpbImZ1bGwiXX0sIm5hbWUiOiJybWRpciBpZ25vcmVzIG5vbi1lbXB0eSBkaXJlY3RvcmllcyB3
  aGVuIGFza2VkIiwidG9vbCI6InJtZGlyIiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjo3fSwibWV0YWRhdGEiOnsicmVt
  b3ZlZCI6W119fX1dfQ==
`;

const HOOKS: string = String.raw `
{
  "before": [
    {
      "entries": {
        "one": null
      }
    },
    {
      "entries": {
        "file": "x"
      }
    },
    {
      "entries": {
        "dir": null
      }
    },
    {
      "entries": {
        "empty": null
      }
    },
    {
      "entries": {
        "file": "x"
      }
    },
    {
      "entries": {
        "file": "x",
        "link": {
          "absoluteSymlink": "file"
        }
      }
    },
    {
      "entries": {
        "full": null,
        "full/file": "x"
      }
    },
    {
      "entries": {
        "full": null,
        "full/file": "x"
      }
    }
  ],
  "check": [
    {
      "mode": [
        "a/b",
        448
      ]
    },
    {
      "request": [
        "fs_mkdir",
        [
          "one"
        ]
      ]
    }
  ]
}
`;

defineDecodedSuite(Q1, HOOKS);
