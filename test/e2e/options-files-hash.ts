import { optionTables } from './misc-options.js';
import type { Table } from './misc-tables.js';

const Q1: string = `
  W1siaGFzaCwgZHUgYW5kIGRmIGNvdmVyIG11bHRpcGxlIHBhdGhzIGFuZCBmbGFncyIseyIkc2V0dXAiOjB9LFt7ImlucHV0Ijp7
  ImFsZ29yaXRobSI6InNoYTUxMiIsImZpbGVzIjpbImFscGhhIiwiYnJhdm8iXX0sIm5hbWUiOiJoYXNoZXMgZXZlcnkgZmlsZSIs
  InRvb2wiOiJoYXNoIiwiZXhwZWN0Ijp7ImNoZWNrIjp7IiRjaGVjayI6MH19fSx7ImlucHV0Ijp7Imh1bWFuIjp0cnVlLCJwYXRo
  cyI6WyJhbHBoYSJdLCJ0b3RhbCI6dHJ1ZX0sIm5hbWUiOiJyZXBvcnRzIGZpbGUgdXNhZ2UiLCJ0b29sIjoiZHUiLCJleHBlY3Qi
  Onsic3Rkb3V0Q29udGFpbnMiOiJhbHBoYSJ9fSx7ImlucHV0Ijp7ImFsbCI6dHJ1ZSwiZm9sbG93Ijp0cnVlLCJtYXhEZXB0aCI6
  eyIkdmFsdWUiOjB9LCJwYXRocyI6WyJkaXIiXX0sIm5hbWUiOiJyZXBvcnRzIHJlY3Vyc2l2ZSB1c2FnZSIsInRvb2wiOiJkdSIs
  ImV4cGVjdCI6eyJzdGRvdXRDb250YWlucyI6ImRpciJ9fSx7ImlucHV0Ijp7Imlub2RlcyI6dHJ1ZSwicHJpbnRUeXBlIjp0cnVl
  fSwibmFtZSI6InJlcG9ydHMgaW5vZGUgdXNhZ2UiLCJ0b29sIjoiZGYiLCJleHBlY3QiOnsic3Rkb3V0Q29udGFpbnMiOiJJbm9k
  ZXMifX0seyJpbnB1dCI6e30sIm5hbWUiOiJyZXBvcnRzIGZpbGVzeXN0ZW0gdXNhZ2UiLCJ0b29sIjoiZGYiLCJleHBlY3QiOnsi
  c3Rkb3V0Q29udGFpbnMiOiJGaWxlc3lzdGVtIn19LHsiaW5wdXQiOnt9LCJuYW1lIjoicmVwb3J0cyBkZWZhdWx0IHVzYWdlIiwi
  dG9vbCI6ImR1IiwiZXhwZWN0Ijp7ImNoZWNrIjp7IiRjaGVjayI6MX19fSx7ImlucHV0Ijp7Im9uZUZpbGVTeXN0ZW0iOnRydWUs
  InBhdGhzIjpbIi4iXX0sIm5hbWUiOiJzdGF5cyBvbiBvbmUgZmlsZXN5c3RlbSIsInRvb2wiOiJkdSIsImV4cGVjdCI6eyJzdGRv
  dXRDb250YWlucyI6Ii4ifX0seyJpbnB1dCI6eyJwYXRocyI6W119LCJuYW1lIjoicHJpbnRzIG5vdGhpbmcgZm9yIGFuIGVtcHR5
  IHBhdGggbGlzdCIsInRvb2wiOiJkdSIsImV4cGVjdCI6eyJzdGRvdXRFcXVhbHMiOiIifX1dXV0=
`;

const HOOKS: string = String.raw `
{
  "check": [
    {
      "lines": 2
    },
    {
      "longer": 0
    }
  ],
  "setup": [
    {
      "entries": {
        "alpha": "a",
        "bravo": "b",
        "dir/a": "a"
      }
    }
  ],
  "values": [
    1
  ]
}
`;

export const HASH_TABLES: readonly Table[] = optionTables(Q1, HOOKS);
