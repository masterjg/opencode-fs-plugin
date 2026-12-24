import { optionTables } from './misc-options.js';
import type { Table } from './misc-tables.js';

const Q1: string = `
  W1siY3AgYW5kIG12IGNvdmVyIHZlcmJvc2UsIG5vQ2xvYmJlciwgdXBkYXRlIGFuZCBlcnJvcnMiLHsiJHNldHVwIjowfSxbeyJp
  bnB1dCI6eyJkZXN0aW5hdGlvbiI6ImNoYXJsaWUiLCJzb3VyY2VzIjpbImFscGhhIl0sInZlcmJvc2UiOnRydWV9LCJuYW1lIjoi
  Y3AgcmVwb3J0cyB2ZXJib3NlIGNvcGllcyIsInRvb2wiOiJjcCIsImV4cGVjdCI6eyJzdGRvdXRDb250YWlucyI6Ii0+In19LHsi
  aW5wdXQiOnsiZGVzdGluYXRpb24iOiJtaXNzaW5nIiwic291cmNlcyI6WyJhbHBoYSIsImJyYXZvIl19LCJuYW1lIjoiY3AgcmVx
  dWlyZXMgYSBkZXN0aW5hdGlvbiBkaXJlY3RvcnkgZm9yIG11bHRpcGxlIHNvdXJjZXMiLCJ0b29sIjoiY3AiLCJleHBlY3QiOiJu
  b3QtZGlyZWN0b3J5In0seyJpbnB1dCI6eyJkZXN0aW5hdGlvbiI6ImFscGhhIiwic291cmNlcyI6WyJhbHBoYSJdfSwibmFtZSI6
  ImNwIHJlamVjdHMgY29weWluZyBhIGZpbGUgb250byBpdHNlbGYiLCJ0b29sIjoiY3AiLCJleHBlY3QiOiJpbnZhbGlkIn0seyJp
  bnB1dCI6eyJkZXN0aW5hdGlvbiI6ImRlbHRhIiwic291cmNlcyI6WyJhbHBoYSJdLCJ2ZXJib3NlIjp0cnVlfSwibmFtZSI6Im12
  IHJlcG9ydHMgdmVyYm9zZSBtb3ZlcyIsInRvb2wiOiJtdiIsImV4cGVjdCI6eyJzdGRvdXRDb250YWlucyI6Ii0+In19LHsiaW5w
  dXQiOnsiZGVzdGluYXRpb24iOiJmb3h0cm90Iiwibm9DbG9iYmVyIjp0cnVlLCJzb3VyY2VzIjpbImVjaG8iXX0sIm5hbWUiOiJt
  diBrZWVwcyBib3RoIGZpbGVzIHdpdGggbm9DbG9iYmVyIiwidG9vbCI6Im12IiwiZXhwZWN0Ijp7ImV4aXN0cyI6W3sicGF0aCI6
  ImVjaG8iLCJ2YWx1ZSI6dHJ1ZX1dfX0seyJpbnB1dCI6eyJkZXN0aW5hdGlvbiI6Im1pc3NpbmctZGVzdCIsInNvdXJjZXMiOlsi
  ZWNobyIsImZveHRyb3QiXX0sIm5hbWUiOiJtdiByZXF1aXJlcyBhIGRlc3RpbmF0aW9uIGRpcmVjdG9yeSBmb3IgbXVsdGlwbGUg
  c291cmNlcyIsInRvb2wiOiJtdiIsImV4cGVjdCI6Im5vdC1kaXJlY3RvcnkifSx7ImlucHV0Ijp7ImRlc3RpbmF0aW9uIjoibmV3
  Iiwic291cmNlcyI6WyJkZWx0YSJdLCJ1cGRhdGUiOnRydWV9LCJuYW1lIjoibXYgc2tpcHMgb2xkZXIgc291cmNlcyB3aXRoIHVw
  ZGF0ZSIsInRvb2wiOiJtdiIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6MH0sImV4aXN0cyI6W3sicGF0aCI6ImRlbHRh
  IiwidmFsdWUiOnRydWV9XX19LHsiaW5wdXQiOnsiZGVzdGluYXRpb24iOiJkZWx0YSIsInNvdXJjZXMiOlsiZGVsdGEiXX0sIm5h
  bWUiOiJyZWplY3RzIG1vdmluZyBhIGZpbGUgb250byBpdHNlbGYiLCJ0b29sIjoibXYiLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRi
  ZWZvcmUiOjF9LCJlcnJvciI6ImludmFsaWQifX1dXV0=
`;

const HOOKS: string = String.raw `
{
  "before": [
    {
      "entries": {
        "delta": "d",
        "new": "new"
      },
      "future": {
        "new": 10000
      }
    },
    {
      "entries": {
        "delta": "d"
      }
    }
  ],
  "setup": [
    {
      "entries": {
        "alpha": "a",
        "bravo": "b",
        "echo": "e",
        "foxtrot": "f"
      }
    }
  ]
}
`;

export const COPY_TABLES: readonly Table[] = optionTables(Q1, HOOKS);
