import { defineDecodedSuite } from './misc-options.js';

const Q1: string = `
  eyJ0aXRsZSI6InRleHQsIHNvcnQsIHNlZCBhbmQgcGlwZSB0b29scyIsImNhc2VzIjpbeyJpbnB1dCI6eyJwYXRocyI6WyJhIl19
  LCJuYW1lIjoicHJpbnRzIGEgcGxhaW4gZmlsZSIsInRvb2wiOiJjYXQiLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjB9
  LCJzdGRvdXRFcXVhbHMiOiJvbmVcblxudGhyZWVcbiJ9fSx7ImlucHV0Ijp7Im51bWJlciI6dHJ1ZSwicGF0aHMiOlsiYSJdLCJz
  aG93RW5kcyI6dHJ1ZSwic3F1ZWV6ZUJsYW5rIjp0cnVlfSwibmFtZSI6Im51bWJlcnMsIHNxdWVlemVzIGJsYW5rIGxpbmVzIGFu
  ZCBtYXJrcyBlbmRzIiwidG9vbCI6ImNhdCIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6MX0sImNoZWNrIjp7IiRjaGVj
  ayI6MH0sInN0ZG91dENvbnRhaW5zIjoiMSAgb25lJCJ9fSx7ImlucHV0Ijp7Im51bWJlck5vbkJsYW5rIjp0cnVlfSwibmFtZSI6
  Im51bWJlcnMgbm9uLWJsYW5rIHN0ZGluIGxpbmVzIiwidG9vbCI6ImNhdCIsImV4cGVjdCI6eyJzdGRpbiI6ImFcblxuYiIsInN0
  ZG91dENvbnRhaW5zIjoiMiAgYiJ9fSx7ImlucHV0Ijp7InNxdWVlemVCbGFuayI6dHJ1ZX0sIm5hbWUiOiJzcXVlZXplcyBibGFu
  ayBzdGRpbiBsaW5lcyIsInRvb2wiOiJjYXQiLCJleHBlY3QiOnsic3RkaW4iOiJhXG5cblxuYlxuIiwic3Rkb3V0RXF1YWxzIjoi
  YVxuXG5iXG4ifX0seyJpbnB1dCI6eyJsaW5lcyI6eyIkdmFsdWUiOjB9LCJwYXRocyI6WyJhIl19LCJuYW1lIjoidGFrZXMgdGhl
  IGZpcnN0IGxpbmVzIiwidG9vbCI6ImhlYWQiLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjJ9LCJzdGRvdXRFcXVhbHMi
  OiIxXG4yXG4ifX0seyJpbnB1dCI6eyJieXRlcyI6eyIkdmFsdWUiOjF9LCJwYXRocyI6WyJhIl19LCJuYW1lIjoidGFrZXMgdGhl
  IGZpcnN0IGJ5dGVzIiwidG9vbCI6ImhlYWQiLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjN9LCJzdGRvdXRFcXVhbHMi
  OiIxXG4yIn19LHsiaW5wdXQiOnsibGluZXMiOnsiJHZhbHVlIjowfSwicGF0aHMiOlsiYSJdfSwibmFtZSI6InRha2VzIHRoZSBs
  YXN0IGxpbmVzIiwidG9vbCI6InRhaWwiLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjR9LCJzdGRvdXRFcXVhbHMiOiI0
  XG41XG4ifX0seyJpbnB1dCI6eyJmcm9tU3RhcnQiOnRydWUsImxpbmVzIjp7IiR2YWx1ZSI6MX0sInBhdGhzIjpbImEiXX0sIm5h
  bWUiOiJjb3VudHMgZnJvbSB0aGUgc3RhcnQiLCJ0b29sIjoidGFpbCIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6NX0s
  InN0ZG91dEVxdWFscyI6IjNcbjRcbjVcbiJ9fSx7ImlucHV0Ijp7ImJ5dGVzIjp7IiR2YWx1ZSI6MH0sInBhdGhzIjpbImEiXX0s
  Im5hbWUiOiJ0YWtlcyB0aGUgbGFzdCBieXRlcyIsInRvb2wiOiJ0YWlsIiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjo2
  fSwic3Rkb3V0RXF1YWxzIjoiNVxuIn19LHsiaW5wdXQiOnsibGluZXMiOnsiJHZhbHVlIjoyfSwicGF0aHMiOlsiYSIsImEiXSwi
  dmVyYm9zZSI6dHJ1ZX0sIm5hbWUiOiJtYXJrcyBzZXZlcmFsIGlucHV0IGZpbGVzIiwidG9vbCI6ImhlYWQiLCJleHBlY3QiOnsi
  YmVmb3JlIjp7IiRiZWZvcmUiOjd9LCJzdGRvdXRDb250YWlucyI6Ij09PiBhIDw9PSJ9fSx7ImlucHV0Ijp7ImxpbmVzIjp7IiR2
  YWx1ZSI6MH19LCJuYW1lIjoidGFpbHMgc3RkaW4iLCJ0b29sIjoidGFpbCIsImV4cGVjdCI6eyJzdGRpbiI6IjFcbjJcbjMiLCJz
  dGRvdXRFcXVhbHMiOiIyXG4zIn19LHsiaW5wdXQiOnsiZnJvbVN0YXJ0Ijp0cnVlLCJsaW5lcyI6eyIkdmFsdWUiOjB9fSwibmFt
  ZSI6Imlnbm9yZXMgZnJvbVN0YXJ0IHdoZW4gcmVhZGluZyBhIHJhdyBzdHJlYW0iLCJ0b29sIjoidGFpbCIsImV4cGVjdCI6eyJz
  dGRpbiI6IjFcbjJcbjMiLCJzdGRvdXRFcXVhbHMiOiIyXG4zIn19LHsiaW5wdXQiOnsicGF0aHMiOlsiYSJdfSwibmFtZSI6InJl
  cG9ydHMgdGhlIGRlZmF1bHQgY291bnRzIiwidG9vbCI6IndjIiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjo4fSwic3Rk
  b3V0Q29udGFpbnMiOiIyIn19LHsiaW5wdXQiOnsiY2hhcnMiOnRydWUsImxpbmVzIjp0cnVlLCJtYXhMaW5lTGVuZ3RoIjp0cnVl
  LCJwYXRocyI6WyJhIl19LCJuYW1lIjoic2VsZWN0cyBsaW5lcywgY2hhcnMgYW5kIG1heCBsaW5lIGxlbmd0aCIsInRvb2wiOiJ3
  YyIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6OX0sInN0ZG91dENvbnRhaW5zIjoiYSJ9fSx7ImlucHV0Ijp7ImxpbmVz
  Ijp0cnVlLCJwYXRocyI6WyJhIiwiYSJdfSwibmFtZSI6InJlcG9ydHMgYSB0b3RhbCBmb3IgcmVwZWF0ZWQgZmlsZXMiLCJ0b29s
  Ijoid2MiLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjEwfSwic3Rkb3V0Q29udGFpbnMiOiJ0b3RhbCJ9fSx7ImlucHV0
  Ijp7IndvcmRzIjp0cnVlfSwibmFtZSI6ImNvdW50cyB3b3JkcyBmcm9tIHN0ZGluIiwidG9vbCI6IndjIiwiZXhwZWN0Ijp7InN0
  ZGluIjoiYSBiIiwic3Rkb3V0VHJpbUVxdWFscyI6IjIifX0seyJpbnB1dCI6e30sIm5hbWUiOiJ0cmVhdHMgZW1wdHkgc3RkaW4g
  YXMgemVybyIsInRvb2wiOiJ3YyIsImV4cGVjdCI6eyJjaGVjayI6eyIkY2hlY2siOjF9LCJzdGRpbiI6IiJ9fSx7ImlucHV0Ijp7
  fSwibmFtZSI6ImNvdW50cyBhIGJsYW5rIHN0ZGluIGxpbmUiLCJ0b29sIjoid2MiLCJleHBlY3QiOnsiY2hlY2siOnsiJGNoZWNr
  IjoyfSwic3RkaW4iOiIgIFxuIn19LHsiaW5wdXQiOnsiY29udGVudCI6ImhlbGxvIiwicGF0aHMiOlsiYSIsImIiXX0sIm5hbWUi
  OiJ3cml0ZXMgY29udGVudCB0byBldmVyeSBmaWxlIGFuZCBzdGRvdXQiLCJ0b29sIjoidGVlIiwiZXhwZWN0Ijp7ImZpbGUiOnsi
  Y29udGVudCI6ImhlbGxvIiwicGF0aCI6ImEifSwic3Rkb3V0RXF1YWxzIjoiaGVsbG8ifX0seyJpbnB1dCI6eyJhcHBlbmQiOnRy
  dWUsImNvbnRlbnQiOiIhIiwicGF0aHMiOlsiYSJdfSwibmFtZSI6ImFwcGVuZHMgY29udGVudCIsInRvb2wiOiJ0ZWUiLCJleHBl
  Y3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjExfSwiZmlsZSI6eyJjb250ZW50IjoiaGVsbG8hIiwicGF0aCI6ImEifX19LHsiaW5w
  dXQiOnsicGF0aHMiOltdfSwibmFtZSI6InJlamVjdHMgYW4gZW1wdHkgcGF0aHMgbGlzdCIsInRvb2wiOiJ0ZWUiLCJleHBlY3Qi
  OiJpbnZhbGlkIn1dfQ==
`;

const HOOKS: string = String.raw `
{
  "before": [
    {
      "entries": {
        "a": "one\n\nthree\n"
      }
    },
    {
      "entries": {
        "a": "one\n\nthree\n"
      }
    },
    {
      "entries": {
        "a": "1\n2\n3\n4\n5\n"
      }
    },
    {
      "entries": {
        "a": "1\n2\n3\n4\n5\n"
      }
    },
    {
      "entries": {
        "a": "1\n2\n3\n4\n5\n"
      }
    },
    {
      "entries": {
        "a": "1\n2\n3\n4\n5\n"
      }
    },
    {
      "entries": {
        "a": "1\n2\n3\n4\n5\n"
      }
    },
    {
      "entries": {
        "a": "1\n2\n3\n4\n5\n"
      }
    },
    {
      "entries": {
        "a": "one two\nthree\n"
      }
    },
    {
      "entries": {
        "a": "one two\nthree\n"
      }
    },
    {
      "entries": {
        "a": "one two\nthree\n"
      }
    },
    {
      "entries": {
        "a": "hello"
      }
    }
  ],
  "check": [
    {
      "noBlankLine": true
    },
    {
      "wcColumns": [
        "0",
        "0",
        "0"
      ]
    },
    {
      "wcColumns": [
        "1",
        "0",
        "3"
      ]
    }
  ],
  "values": [
    2,
    3,
    1
  ]
}
`;

defineDecodedSuite(Q1, HOOKS);
