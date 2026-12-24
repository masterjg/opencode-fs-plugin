import { defineDecodedSuite } from './misc-options.js';

const Q1: string = `
  eyJ0aXRsZSI6InJlbWFpbmluZyBvcHRpb24gYnJhbmNoZXMiLCJjYXNlcyI6W3siaW5wdXQiOnsic2hvd05vblByaW50aW5nIjp0
  cnVlfSwibmFtZSI6ImNvdmVycyBjYXQgZGVsZXRlIG1hcmtlciBhbmQgY3V0IGZpbGUgcGF0aHMiLCJ0b29sIjoiY2F0IiwiZXhw
  ZWN0Ijp7InN0ZGluIjoif1xuIiwic3Rkb3V0Q29udGFpbnMiOiJePyJ9fSx7ImlucHV0Ijp7ImRlbGltaXRlciI6IjoiLCJmaWVs
  ZHMiOiIyIiwicGF0aHMiOlsiY3V0Il19LCJuYW1lIjoiY3V0cyBhIGZpZWxkIGZyb20gYSBmaWxlIiwidG9vbCI6ImN1dCIsImV4
  cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6MH0sInN0ZG91dEVxdWFscyI6ImJcbiJ9fSx7ImlucHV0Ijp7ImxlZnQiOiJkaXIi
  LCJyZWN1cnNpdmUiOnRydWUsInJpZ2h0IjoiZmlsZSJ9LCJuYW1lIjoiY292ZXJzIGRpZmYgZmlsZS12ZXJzdXMtZGlyZWN0b3J5
  IGFuZCBkaXJlY3RvcnkgcmVjdXJzaW9uIiwidG9vbCI6ImRpZmYiLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjF9LCJz
  dGRvdXRDb250YWlucyI6ImRpcmVjdG9yeSJ9fSx7ImlucHV0Ijp7ImxlZnQiOiJkaXIiLCJyZWN1cnNpdmUiOnRydWUsInJpZ2h0
  IjoiZGlyMiJ9LCJuYW1lIjoicmVwb3J0cyBkaWZmZXJpbmcgZmlsZXMgd2hpbGUgcmVjdXJzaW5nIiwidG9vbCI6ImRpZmYiLCJl
  eHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjJ9LCJleGl0Q29kZSI6eyIkdmFsdWUiOjB9fX0seyJpbnB1dCI6eyJwYXRocyI6
  WyJhbHBoYSJdLCJ0eXBlIjoiZiJ9LCJuYW1lIjoiY292ZXJzIGZpbmQgd2l0aCBhIGZpbGUgcm9vdCIsInRvb2wiOiJmaW5kIiwi
  ZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjozfSwic3Rkb3V0Q29udGFpbnMiOiJhbHBoYSJ9fSx7ImlucHV0Ijp7InBhdHRl
  cm4iOiJ4In0sIm5hbWUiOiJjb3ZlcnMgZ3JlcCBtaXNzaW5nIHN0ZGluIGFuZCBuby1tYXRjaCBvdXRjb21lcyIsInRvb2wiOiJn
  cmVwIiwiZXhwZWN0IjoiaW52YWxpZCJ9LHsiaW5wdXQiOnsicGF0dGVybiI6Inp6eiJ9LCJuYW1lIjoiZXhpdHMgbm9uemVybyB3
  aXRob3V0IGEgbWF0Y2giLCJ0b29sIjoiZ3JlcCIsImV4cGVjdCI6eyJleGl0Q29kZSI6eyIkdmFsdWUiOjB9LCJzdGRpbiI6ImFc
  biJ9fSx7ImlucHV0Ijp7ImRlc3RpbmF0aW9uIjoiYmV0YSIsInNvdXJjZXMiOlsiYWxwaGEiXSwic3ltYm9saWMiOnRydWUsInZl
  cmJvc2UiOnRydWV9LCJuYW1lIjoiY292ZXJzIGxuIHZlcmJvc2UgYW5kIHNvcnQvdW5pcS90YWlsIG5vLWlucHV0IGVycm9ycyIs
  InRvb2wiOiJsbiIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6NH0sInN0ZG91dENvbnRhaW5zIjoiY3JlYXRlZCJ9fSx7
  ImlucHV0Ijp7fSwibmFtZSI6InJlamVjdHMgc29ydCB3aXRob3V0IGlucHV0IiwidG9vbCI6InNvcnQiLCJleHBlY3QiOiJpbnZh
  bGlkIn0seyJpbnB1dCI6e30sIm5hbWUiOiJyZWplY3RzIHVuaXEgd2l0aG91dCBpbnB1dCIsInRvb2wiOiJ1bmlxIiwiZXhwZWN0
  IjoiaW52YWxpZCJ9LHsiaW5wdXQiOnt9LCJuYW1lIjoicmVqZWN0cyB0YWlsIHdpdGhvdXQgaW5wdXQiLCJ0b29sIjoidGFpbCIs
  ImV4cGVjdCI6ImludmFsaWQifSx7ImlucHV0Ijp7InNldDEiOiJcXFxcIiwic2V0MiI6IngifSwibmFtZSI6ImNvdmVycyB0ciBi
  YWNrc2xhc2ggZXNjYXBlcyBhbmQgaW52YWxpZCByYW5nZXMiLCJ0b29sIjoidHIiLCJleHBlY3QiOnsic3RkaW4iOiJhXFxiXG4i
  LCJzdGRvdXRDb250YWlucyI6ImF4YiJ9fSx7ImlucHV0Ijp7InNldDEiOiJcXG5cXHRcXHIiLCJzZXQyIjoieCJ9LCJuYW1lIjoi
  dHJhbnNsYXRlcyBlc2NhcGUgc2VxdWVuY2VzIiwidG9vbCI6InRyIiwiZXhwZWN0Ijp7InN0ZGluIjoiYVx0YlxuIiwic3Rkb3V0
  RXF1YWxzIjoiYXhiXG4ifX0seyJpbnB1dCI6eyJzZXQxIjoiYS0iLCJzZXQyIjoieCJ9LCJuYW1lIjoiYWNjZXB0cyBhIHRyYWls
  aW5nIHJhbmdlIGRhc2giLCJ0b29sIjoidHIiLCJleHBlY3QiOnsiY2hlY2siOnsiJGNoZWNrIjowfSwic3RkaW4iOiJhIn19XX0=
`;

const HOOKS: string = String.raw `
{
  "before": [
    {
      "entries": {
        "cut": "a:b:c"
      }
    },
    {
      "entries": {
        "dir": null,
        "file": "x"
      }
    },
    {
      "entries": {
        "dir/sub/a": "a",
        "dir2/sub/a": "b"
      }
    },
    {
      "entries": {
        "alpha": "x"
      }
    },
    {
      "entries": {
        "alpha": "alpha"
      }
    }
  ],
  "check": [
    {
      "exitCode": 0
    }
  ],
  "values": [
    1
  ]
}
`;

defineDecodedSuite(Q1, HOOKS);
