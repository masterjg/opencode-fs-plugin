import { defineDecodedSuite } from './misc-options.js';

const Q1: string = `
  eyJ0aXRsZSI6ImRpcmVjdG9yeSByZW1vdmFsIHRvb2wgY2FzZXMiLCJjYXNlcyI6W3siaW5wdXQiOnsicGFyZW50cyI6dHJ1ZSwi
  cGF0aHMiOlsiYS9iL2MiXX0sIm5hbWUiOiJybWRpciByZW1vdmVzIHBhcmVudHMgdXAgdG8gdGhlIHNhbmRib3ggcm9vdCIsInRv
  b2wiOiJybWRpciIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6MH0sImV4aXN0cyI6W3sicGF0aCI6ImEiLCJ2YWx1ZSI6
  ZmFsc2V9XSwibWV0YWRhdGEiOnsicmVtb3ZlZCI6WyJhL2IvYyIsImEvYiIsImEiXX19fSx7ImlucHV0Ijp7InBhcmVudHMiOnRy
  dWUsInBhdGhzIjpbImEvYiJdfSwibmFtZSI6InJtZGlyIHN0b3BzIHBhcmVudCByZW1vdmFsIGF0IGEgbm9uLWVtcHR5IHBhcmVu
  dCIsInRvb2wiOiJybWRpciIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6MX0sIm1ldGFkYXRhIjp7InJlbW92ZWQiOlsi
  YS9iIl19fX0seyJpbnB1dCI6eyJwYXRocyI6WyJmaWxlIiwibGluayJdLCJ2ZXJib3NlIjp0cnVlfSwibmFtZSI6InJtIHJlbW92
  ZXMgZmlsZXMgYW5kIHN5bWxpbmtzIHdpdGhvdXQgdG91Y2hpbmcgbGluayB0YXJnZXRzIiwidG9vbCI6InJtIiwiZXhwZWN0Ijp7
  ImJlZm9yZSI6eyIkYmVmb3JlIjoyfSwiZXhpc3RzIjpbeyJwYXRoIjoiZmlsZSIsInZhbHVlIjpmYWxzZX0seyJwYXRoIjoibGlu
  ayIsInZhbHVlIjpmYWxzZX0seyJwYXRoIjoidGFyZ2V0IiwidmFsdWUiOnRydWV9XX19LHsiaW5wdXQiOnsicGF0aHMiOlsiZGly
  Il19LCJuYW1lIjoicm0gcmVxdWlyZXMgcmVjdXJzaW9uIGZvciBkaXJlY3RvcmllcyIsInRvb2wiOiJybSIsImV4cGVjdCI6eyJi
  ZWZvcmUiOnsiJGJlZm9yZSI6M30sImVycm9yIjoibm90LWZpbGUifX0seyJpbnB1dCI6eyJkaXIiOnRydWUsInBhdGhzIjpbImRp
  ciJdfSwibmFtZSI6InJtIHJlbW92ZXMgZW1wdHkgZGlyZWN0b3JpZXMgd2l0aCBkaXIiLCJ0b29sIjoicm0iLCJleHBlY3QiOnsi
  YmVmb3JlIjp7IiRiZWZvcmUiOjR9LCJleGlzdHMiOlt7InBhdGgiOiJkaXIiLCJ2YWx1ZSI6ZmFsc2V9XX19LHsiaW5wdXQiOnsi
  cGF0aHMiOlsidHJlZSJdLCJyZWN1cnNpdmUiOnRydWV9LCJuYW1lIjoicm0gcmVtb3ZlcyBkaXJlY3RvcnkgdHJlZXMgcmVjdXJz
  aXZlbHkiLCJ0b29sIjoicm0iLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjV9LCJleGlzdHMiOlt7InBhdGgiOiJ0cmVl
  IiwidmFsdWUiOmZhbHNlfV19fSx7ImlucHV0Ijp7ImZvcmNlIjp0cnVlLCJwYXRocyI6WyJtaXNzaW5nIl19LCJuYW1lIjoicm0g
  aWdub3JlcyBtaXNzaW5nIHBhdGhzIHdpdGggZm9yY2UiLCJ0b29sIjoicm0iLCJleHBlY3QiOnsibWV0YWRhdGEiOnsicmVtb3Zl
  ZCI6W119fX0seyJpbnB1dCI6eyJwYXRocyI6WyJmaWxlIl0sInZlcmJvc2UiOmZhbHNlfSwibmFtZSI6InJtIHN1cHByZXNzZXMg
  dmVyYm9zZSBvdXRwdXQiLCJ0b29sIjoicm0iLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjZ9LCJleGlzdHMiOlt7InBh
  dGgiOiJmaWxlIiwidmFsdWUiOmZhbHNlfV0sInN0ZG91dEVxdWFscyI6IiJ9fSx7ImlucHV0Ijp7InBhdGhzIjpbIm1pc3Npbmci
  XX0sIm5hbWUiOiJybSByZXBvcnRzIG1pc3NpbmcgcGF0aHMgd2l0aG91dCBmb3JjZSIsInRvb2wiOiJybSIsImV4cGVjdCI6Im5v
  dC1mb3VuZCJ9LHsiaW5wdXQiOnsiZm9yY2UiOnRydWUsInBhdGhzIjpbIi4iXSwicmVjdXJzaXZlIjp0cnVlfSwibmFtZSI6InJt
  IGJsb2NrcyB0aGUgc2FuZGJveCByb290IGV2ZW4gd2l0aCBmb3JjZSIsInRvb2wiOiJybSIsImV4cGVjdCI6Im91dHNpZGUifV19
`;

const HOOKS: string = String.raw `
{
  "before": [
    {
      "entries": {
        "a/b/c": null
      }
    },
    {
      "entries": {
        "a/b": null,
        "a/keep": "x"
      }
    },
    {
      "entries": {
        "file": "x",
        "link": {
          "absoluteSymlink": "target"
        },
        "target": "x"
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
        "tree/nested": null,
        "tree/nested/file": "x"
      }
    },
    {
      "entries": {
        "file": "x"
      }
    }
  ]
}
`;

defineDecodedSuite(Q1, HOOKS);
