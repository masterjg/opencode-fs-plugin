import { optionTables } from './misc-options.js';
import type { Table } from './misc-tables.js';

const Q1: string = `
  W1sibHMgY292ZXJzIGhpZGRlbiwgc29ydCwgcmVjdXJzaXZlLCBsaW5rcyBhbmQgdHlwZSBtYXJrZXJzIix7IiRzZXR1cCI6MH0s
  W3siaW5wdXQiOnsiYWxtb3N0QWxsIjp0cnVlLCJzb3J0QnkiOiJub25lIn0sIm5hbWUiOiJsaXN0cyBhbG1vc3QgYWxsIGVudHJp
  ZXMiLCJ0b29sIjoibHMiLCJleHBlY3QiOnsiY2hlY2siOnsiJGNoZWNrIjowfX19LHsiaW5wdXQiOnsiY2xhc3NpZnkiOnRydWUs
  ImxvbmciOnRydWV9LCJuYW1lIjoibWFya3MgZW50cnkgdHlwZXMiLCJ0b29sIjoibHMiLCJleHBlY3QiOnsiY2hlY2siOnsiJGNo
  ZWNrIjoxfX19LHsiaW5wdXQiOnsiYWxsIjp0cnVlLCJyZWN1cnNpdmUiOnRydWV9LCJuYW1lIjoicmVjdXJzZXMgaW50byBkaXJl
  Y3RvcmllcyIsInRvb2wiOiJscyIsImV4cGVjdCI6eyJzdGRvdXRDb250YWlucyI6ImRpciJ9fSx7ImlucHV0Ijp7ImRpcmVjdG9y
  eSI6dHJ1ZSwicGF0aHMiOlsiZGlyIl19LCJuYW1lIjoibGlzdHMgYSBkaXJlY3RvcnkgaXRzZWxmIiwidG9vbCI6ImxzIiwiZXhw
  ZWN0Ijp7InN0ZG91dENvbnRhaW5zIjoiZGlyIn19LHsiaW5wdXQiOnsic29ydEJ5IjoidGltZSJ9LCJuYW1lIjoic29ydHMgYnkg
  dGltZSIsInRvb2wiOiJscyIsImV4cGVjdCI6eyJzdGRvdXRDb250YWlucyI6ImFscGhhIn19LHsiaW5wdXQiOnsiaW5vZGUiOnRy
  dWV9LCJuYW1lIjoic2hvd3MgaW5vZGUgbnVtYmVycyIsInRvb2wiOiJscyIsImV4cGVjdCI6eyJzdGRvdXRDb250YWlucyI6ImFs
  cGhhIn19XV0sWyJzdGF0IGNvdmVycyBmb2xsb3csIGVzY2FwZXMgYW5kIGZpbGVzeXN0ZW0gb3V0cHV0Iix7IiRzZXR1cCI6MX0s
  W3siaW5wdXQiOnsiZm9sbG93Ijp0cnVlLCJwYXRocyI6WyJsaW5rIl19LCJuYW1lIjoiZm9sbG93cyBhIHN5bWxpbmsiLCJ0b29s
  Ijoic3RhdCIsImV4cGVjdCI6eyJzdGRvdXRDb250YWlucyI6InJlZ3VsYXIgZmlsZSJ9fSx7ImlucHV0Ijp7ImZvcm1hdCI6Ilxc
  blxcdFxcXFwlbiIsInBhdGhzIjpbImFscGhhIl19LCJuYW1lIjoiaW50ZXJwcmV0cyBmb3JtYXQgZXNjYXBlcyIsInRvb2wiOiJz
  dGF0IiwiZXhwZWN0Ijp7InN0ZG91dENvbnRhaW5zIjoiXG5cdFxcYWxwaGEifX0seyJpbnB1dCI6eyJmaWxlc3lzdGVtIjp0cnVl
  LCJwYXRocyI6WyJhbHBoYSJdfSwibmFtZSI6InByaW50cyBmaWxlc3lzdGVtIGluZm9ybWF0aW9uIiwidG9vbCI6InN0YXQiLCJl
  eHBlY3QiOnsic3Rkb3V0Q29udGFpbnMiOiJJbm9kZXMifX1dXV0=
`;

const HOOKS: string = String.raw `
{
  "check": [
    {
      "hasLacks": [
        ".hidden",
        " ."
      ]
    },
    {
      "markers": [
        "link@",
        "dir/",
        "run*"
      ]
    }
  ],
  "setup": [
    {
      "entries": {
        "alpha": "a",
        "dir": null,
        "link": {
          "symlink": "alpha"
        },
        ".hidden": "h",
        "run": "x"
      },
      "chmod": {
        "run": 493
      }
    },
    {
      "entries": {
        "alpha": "x",
        "link": {
          "symlink": "alpha"
        }
      }
    }
  ]
}
`;

export const LS_TABLES: readonly Table[] = optionTables(Q1, HOOKS);
