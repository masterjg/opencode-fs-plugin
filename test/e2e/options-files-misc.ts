import { optionTables } from './misc-options.js';
import type { Table } from './misc-tables.js';

const Q1: string = `
  W1siY292ZXJzIHJlbWFpbmluZyBwYXRoLCBmb3JtYXQgYW5kIGVycm9yIGJyYW5jaGVzIix7IiRzZXR1cCI6MH0sW3siaW5wdXQi
  OnsicGF0aHMiOlsidGV4dCJdfSwibmFtZSI6InNvcnRzIGEgZmlsZSIsInRvb2wiOiJzb3J0IiwiZXhwZWN0Ijp7InN0ZG91dEVx
  dWFscyI6ImFcbmJcbmJcbiJ9fSx7ImlucHV0Ijp7InBhdGhzIjpbInRleHQiXX0sIm5hbWUiOiJwYXNzZXMgZHVwbGljYXRlIGxp
  bmVzIHRocm91Z2ggdW5pcSIsInRvb2wiOiJ1bmlxIiwiZXhwZWN0Ijp7InN0ZG91dEVxdWFscyI6ImJcbmFcbmJcbiJ9fSx7Imlu
  cHV0Ijp7InBhdGhzIjpbInRleHQiXSwic2V0MSI6ImEiLCJzZXQyIjoieCJ9LCJuYW1lIjoidHJhbnNsYXRlcyBhIGZpbGUiLCJ0
  b29sIjoidHIiLCJleHBlY3QiOnsic3Rkb3V0Q29udGFpbnMiOiJ4In19LHsiaW5wdXQiOnsic2V0MSI6IlsiLCJzZXQyIjoieCJ9
  LCJuYW1lIjoiYWNjZXB0cyBhIGxpdGVyYWwgYnJhY2tldCIsInRvb2wiOiJ0ciIsImV4cGVjdCI6eyJzdGRpbiI6IltcbiIsInN0
  ZG91dEVxdWFscyI6InhcbiJ9fSx7ImlucHV0Ijp7InNldDEiOiJcXHIiLCJzZXQyIjoiWCJ9LCJuYW1lIjoidHJhbnNsYXRlcyBh
  IGNhcnJpYWdlIHJldHVybiIsInRvb2wiOiJ0ciIsImV4cGVjdCI6eyJzdGRpbiI6ImFcciIsInN0ZG91dENvbnRhaW5zIjoiWCJ9
  fSx7ImlucHV0Ijp7ImRhdGUiOiJAMCIsInBhdGhzIjpbImV4YWN0Il19LCJuYW1lIjoidG91Y2hlcyBhbiBlcG9jaCB0aW1lc3Rh
  bXAiLCJ0b29sIjoidG91Y2giLCJleHBlY3QiOnt9fSx7ImlucHV0Ijp7ImRhdGUiOiJAYmFkIiwicGF0aHMiOlsiZXhhY3QiXX0s
  Im5hbWUiOiJyZWplY3RzIGEgbWFsZm9ybWVkIGRhdGUiLCJ0b29sIjoidG91Y2giLCJleHBlY3QiOiJpbnZhbGlkIn0seyJpbnB1
  dCI6eyJmb3JtYXQiOiIlIiwicGF0aHMiOlsiZXhhY3QiXX0sIm5hbWUiOiJwcmludHMgYSBsaXRlcmFsIHBlcmNlbnQiLCJ0b29s
  Ijoic3RhdCIsImV4cGVjdCI6eyJzdGRvdXRFcXVhbHMiOiIlIn19LHsiaW5wdXQiOnsibGluZXMiOnsiJHZhbHVlIjowfSwicGF0
  aHMiOlsiYWxwaGEiLCJhMiJdLCJ2ZXJib3NlIjp0cnVlfSwibmFtZSI6ImxhYmVscyB2ZXJib3NlIHRhaWxzIiwidG9vbCI6InRh
  aWwiLCJleHBlY3QiOnsic3Rkb3V0Q29udGFpbnMiOiI9PT4ifX0seyJpbnB1dCI6eyJhbGwiOnRydWUsInBhdGhzIjpbImFscGhh
  Il19LCJuYW1lIjoicmVwb3J0cyB1c2FnZSBmb3IgYSBoYXJkLWxpbmtlZCBmaWxlIiwidG9vbCI6ImR1IiwiZXhwZWN0Ijp7InN0
  ZG91dENvbnRhaW5zIjoiYSJ9fSx7ImlucHV0Ijp7Im10aW1lIjoiMCIsInBhdGhzIjpbImFscGhhIl19LCJuYW1lIjoiZmlsdGVy
  cyBieSBleGFjdCBhZ2UiLCJ0b29sIjoiZmluZCIsImV4cGVjdCI6eyJzdGRvdXRDb250YWlucyI6ImEifX0seyJpbnB1dCI6eyJh
  cmNoaXZlIjoiYXJjaGl2ZS50YXIiLCJtb2RlIjoiY3JlYXRlIiwicGF0aHMiOlsiYXJjaGl2ZSJdfSwibmFtZSI6ImNyZWF0ZXMg
  YW4gYXJjaGl2ZSIsInRvb2wiOiJ0YXIiLCJleHBlY3QiOnt9fSx7ImlucHV0Ijp7ImFyY2hpdmUiOiJhcmNoaXZlLnRhciIsImRp
  cmVjdG9yeSI6Im5ld2RpciIsIm1vZGUiOiJleHRyYWN0In0sIm5hbWUiOiJleHRyYWN0cyBhbiBhcmNoaXZlIiwidG9vbCI6InRh
  ciIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6MH0sImV4aXN0cyI6W3sicGF0aCI6Im5ld2Rpci9hcmNoaXZlIiwidmFs
  dWUiOnRydWV9XX19XV1d
`;

const HOOKS: string = String.raw `
{
  "before": [
    {
      "run": [
        "tar",
        {
          "archive": "archive.tar",
          "mode": "create",
          "paths": [
            "archive"
          ]
        }
      ]
    }
  ],
  "setup": [
    {
      "entries": {
        "a2": "a",
        "alpha": "a",
        "archive": null,
        "exact": "x",
        "hard": {
          "hardlink": "alpha"
        },
        "text": "b\na\nb\n"
      }
    }
  ],
  "values": [
    1
  ]
}
`;

export const MISC_TABLES: readonly Table[] = optionTables(Q1, HOOKS);
