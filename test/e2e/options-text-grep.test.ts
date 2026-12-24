import { registerOptionTables } from './misc-options.js';

const Q1: string = `
  W1siZ3JlcCBjb3ZlcnMgaW5jbHVkZS9leGNsdWRlLCBiaW5hcnksIG1heC1jb3VudCBhbmQgZXJyb3JzIix7IiRzZXR1cCI6MH0s
  W3siaW5wdXQiOnsiaW5jbHVkZSI6WyIqLnR4dCJdLCJwYXRocyI6WyJkaXIiXSwicGF0dGVybiI6ImhpdCIsInJlY3Vyc2l2ZSI6
  dHJ1ZX0sIm5hbWUiOiJpbmNsdWRlcyBvbmx5IG1hdGNoaW5nIG5hbWVzIiwidG9vbCI6ImdyZXAiLCJleHBlY3QiOnsiY2hlY2si
  OnsiJGNoZWNrIjowfX19LHsiaW5wdXQiOnsiaW5jbHVkZSI6WyIqLnR4dCJdLCJwYXRocyI6WyJkaXIvYi5sb2ciXSwicGF0dGVy
  biI6ImhpdCJ9LCJuYW1lIjoic2tpcHMgYSBmaWxlIG91dHNpZGUgdGhlIGluY2x1ZGUgbGlzdCIsInRvb2wiOiJncmVwIiwiZXhw
  ZWN0Ijp7InN0ZG91dEVxdWFscyI6IiJ9fSx7ImlucHV0Ijp7ImV4Y2x1ZGUiOlsiKi5sb2ciXSwicGF0aHMiOlsiZGlyIl0sInBh
  dHRlcm4iOiJoaXQiLCJyZWN1cnNpdmUiOnRydWV9LCJuYW1lIjoiZXhjbHVkZXMgbWF0Y2hpbmcgbmFtZXMiLCJ0b29sIjoiZ3Jl
  cCIsImV4cGVjdCI6eyJjaGVjayI6eyIkY2hlY2siOjF9fX0seyJpbnB1dCI6eyJjb3VudCI6dHJ1ZSwibWF4Q291bnQiOnsiJHZh
  bHVlIjowfSwicGF0aHMiOlsiZGlyL2EudHh0Il0sInBhdHRlcm4iOiJoaXQifSwibmFtZSI6ImxpbWl0cyBjb3VudGVkIG1hdGNo
  ZXMiLCJ0b29sIjoiZ3JlcCIsImV4cGVjdCI6eyJzdGRvdXRDb250YWlucyI6IjEifX0seyJpbnB1dCI6eyJwYXRocyI6WyJiaW4i
  XSwicGF0dGVybiI6ImhpdCJ9LCJuYW1lIjoicmVwb3J0cyBiaW5hcnkgZmlsZXMiLCJ0b29sIjoiZ3JlcCIsImV4cGVjdCI6eyJz
  dGRvdXRDb250YWlucyI6IkJpbmFyeSBmaWxlIn19LHsiaW5wdXQiOnsiYmVmb3JlIjp7IiR2YWx1ZSI6MH0sImxpbmVOdW1iZXJz
  Ijp0cnVlLCJwYXRocyI6WyJkaXIvY29udGV4dC50eHQiXSwicGF0dGVybiI6ImhpdCJ9LCJuYW1lIjoic2hvd3MgbGVhZGluZyBj
  b250ZXh0IiwidG9vbCI6ImdyZXAiLCJleHBlY3QiOnsic3Rkb3V0Q29udGFpbnMiOiItIn19LHsiaW5wdXQiOnsiYWZ0ZXIiOnsi
  JHZhbHVlIjowfSwicGF0aHMiOlsiZGlyL2NvbnRleHQudHh0Il0sInBhdHRlcm4iOiJoaXQifSwibmFtZSI6InNob3dzIHRyYWls
  aW5nIGNvbnRleHQiLCJ0b29sIjoiZ3JlcCIsImV4cGVjdCI6eyJzdGRvdXRDb250YWlucyI6InRocmVlIn19LHsiaW5wdXQiOnsi
  cGF0aHMiOlsiZGlyIl0sInBhdHRlcm4iOiJoaXQifSwibmFtZSI6InJlamVjdHMgYSBkaXJlY3Rvcnkgd2l0aG91dCByZWN1cnNp
  dmUiLCJ0b29sIjoiZ3JlcCIsImV4cGVjdCI6Im5vdC1maWxlIn0seyJpbnB1dCI6eyJub01lc3NhZ2VzIjp0cnVlLCJwYXRocyI6
  WyJtaXNzaW5nIl0sInBhdHRlcm4iOiJoaXQifSwibmFtZSI6InN1cHByZXNzZXMgbWlzc2luZyBwYXRoIG1lc3NhZ2VzIiwidG9v
  bCI6ImdyZXAiLCJleHBlY3QiOnt9fV1dXQ==
`;

const HOOKS: string = String.raw `
{
  "check": [
    {
      "hasLacks": [
        "a.txt",
        "b.log"
      ]
    },
    {
      "lacks": "b.log"
    }
  ],
  "setup": [
    {
      "entries": {
        "bin": "\u0000\u0001hit",
        "dir/a.txt": "hit\nhit\n",
        "dir/b.log": "hit\n",
        "dir/context.txt": "one\nhit\nthree\n"
      }
    }
  ],
  "values": [
    1
  ]
}
`;

registerOptionTables(Q1, HOOKS);
