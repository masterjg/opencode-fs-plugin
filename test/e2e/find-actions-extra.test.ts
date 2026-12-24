import { defineDecodedSuite } from './misc-options.js';

const Q1: string = `
  eyJ0aXRsZSI6ImZpbmQgYWN0aW9ucyIsImNhc2VzIjpbeyJpbnB1dCI6eyJhY3Rpb24iOiJkZWxldGUiLCJuYW1lIjoiKi50eHQi
  LCJwYXRocyI6WyJkaXIiXX0sIm5hbWUiOiJkZWxldGVzIG1hdGNoaW5nIGZpbGVzIGFuZCBhc3NlcnRzIGZzX3JtIiwidG9vbCI6
  ImZpbmQiLCJleHBlY3QiOnsiY2hlY2siOnsiJGNoZWNrIjowfSwiZXhpc3RzIjpbeyJwYXRoIjoiZGlyL2EudHh0IiwidmFsdWUi
  OmZhbHNlfSx7InBhdGgiOiJkaXIvc3ViL25lc3RlZC50eHQiLCJ2YWx1ZSI6ZmFsc2V9LHsicGF0aCI6ImRpci9jLmxvZyIsInZh
  bHVlIjp0cnVlfV0sIm1ldGFkYXRhIjp7ImFjdGlvbiI6ImRlbGV0ZSIsImZvdW5kIjp7IiR2YWx1ZSI6MH19fX0seyJpbnB1dCI6
  eyJhY3Rpb24iOiJkZWxldGUiLCJuYW1lIjoic3ViIiwicGF0aHMiOlsiZGlyIl0sInJlY3Vyc2l2ZSI6dHJ1ZX0sIm5hbWUiOiJk
  ZWxldGVzIGEgbWF0Y2hlZCBkaXJlY3RvcnkgcmVjdXJzaXZlbHkiLCJ0b29sIjoiZmluZCIsImV4cGVjdCI6eyJleGlzdHMiOlt7
  InBhdGgiOiJkaXIvc3ViIiwidmFsdWUiOmZhbHNlfV0sIm1ldGFkYXRhIjp7ImFjdGlvbiI6ImRlbGV0ZSIsImZvdW5kIjp7IiR2
  YWx1ZSI6MX19fX0seyJpbnB1dCI6eyJhY3Rpb24iOiJkZWxldGUiLCJwYXRocyI6WyJkaXIiXSwicmVjdXJzaXZlIjp0cnVlfSwi
  bmFtZSI6Im5ldmVyIGRlbGV0ZXMgdGhlIHN0YXJ0aW5nIGRpcmVjdG9yeSBpdHNlbGYiLCJ0b29sIjoiZmluZCIsImV4cGVjdCI6
  eyJjaGVjayI6eyIkY2hlY2siOjF9LCJleGlzdHMiOlt7InBhdGgiOiJkaXIiLCJ2YWx1ZSI6dHJ1ZX1dLCJtZXRhZGF0YSI6eyJh
  Y3Rpb24iOiJkZWxldGUifX19LHsiaW5wdXQiOnsiYWN0aW9uIjoiZGVsZXRlIiwibmFtZSI6InNpbmdsZS50eHQiLCJwYXRocyI6
  WyJzaW5nbGUudHh0Il19LCJuYW1lIjoiY2FuIGRlbGV0ZSBhIHN0YXJ0aW5nIGZpbGUiLCJ0b29sIjoiZmluZCIsImV4cGVjdCI6
  eyJiZWZvcmUiOnsiJGJlZm9yZSI6MH0sImV4aXN0cyI6W3sicGF0aCI6InNpbmdsZS50eHQiLCJ2YWx1ZSI6ZmFsc2V9XX19LHsi
  aW5wdXQiOnsiYWN0aW9uIjoiZGVsZXRlIiwibmFtZSI6Im5vbmUiLCJwYXRocyI6WyJkaXIiXX0sIm5hbWUiOiJyZXR1cm5zIGVt
  cHR5IHN1Y2Nlc3Mgd2hlbiBub3RoaW5nIG1hdGNoZXM6IGRlbGV0ZSIsInRvb2wiOiJmaW5kIiwiZXhwZWN0Ijp7Im1ldGFkYXRh
  Ijp7ImFjdGlvbiI6ImRlbGV0ZSIsImZvdW5kIjp7IiR2YWx1ZSI6Mn0sInJlbW92ZWQiOltdfX19LHsiaW5wdXQiOnsiYWN0aW9u
  IjoidHJhc2giLCJuYW1lIjoibm9uZSIsInBhdGhzIjpbImRpciJdfSwibmFtZSI6InJldHVybnMgZW1wdHkgc3VjY2VzcyB3aGVu
  IG5vdGhpbmcgbWF0Y2hlczogdHJhc2giLCJ0b29sIjoiZmluZCIsImV4cGVjdCI6eyJtZXRhZGF0YSI6eyJhY3Rpb24iOiJ0cmFz
  aCIsImZvdW5kIjp7IiR2YWx1ZSI6Mn0sInRyYXNoZWQiOltdfX19LHsiaW5wdXQiOnsiYWN0aW9uIjoiZGVsZXRlIiwicGF0aHMi
  OlsiZGlyIl0sInByaW50ZiI6IiVwXG4ifSwibmFtZSI6InJlamVjdHMgaW5jb21wYXRpYmxlIGFjdGlvbiBjb21iaW5hdGlvbnM6
  IGRlbGV0ZSB3aXRoIHByaW50ZiIsInRvb2wiOiJmaW5kIiwiZXhwZWN0IjoiaW52YWxpZCJ9LHsiaW5wdXQiOnsiYWN0aW9uIjoi
  ZGVsZXRlIiwicGF0aHMiOlsiZGlyIl0sInByaW50MCI6dHJ1ZX0sIm5hbWUiOiJyZWplY3RzIGluY29tcGF0aWJsZSBhY3Rpb24g
  Y29tYmluYXRpb25zOiBkZWxldGUgd2l0aCBwcmludDAiLCJ0b29sIjoiZmluZCIsImV4cGVjdCI6ImludmFsaWQifSx7ImlucHV0
  Ijp7InBhdGhzIjpbImRpciJdLCJyZWN1cnNpdmUiOnRydWV9LCJuYW1lIjoicmVqZWN0cyBpbmNvbXBhdGlibGUgYWN0aW9uIGNv
  bWJpbmF0aW9uczogcmVjdXJzaXZlIHdpdGhvdXQgYW4gYWN0aW9uIiwidG9vbCI6ImZpbmQiLCJleHBlY3QiOiJpbnZhbGlkIn0s
  eyJpbnB1dCI6eyJhY3Rpb24iOiJ0cmFzaCIsIm5hbWUiOiJhLnR4dCIsInBhdGhzIjpbImRpciJdfSwibmFtZSI6InRyYXNoZXMg
  bWF0Y2hpbmcgZmlsZXMgYW5kIGFzc2VydHMgZnNfdHJhc2giLCJ0b29sIjoiZmluZCIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJl
  Zm9yZSI6MX0sImNoZWNrIjp7IiRjaGVjayI6Mn0sImV4aXN0cyI6W3sicGF0aCI6ImRpci9hLnR4dCIsInZhbHVlIjpmYWxzZX1d
  LCJtZXRhZGF0YSI6eyJhY3Rpb24iOiJ0cmFzaCIsImZvdW5kIjp7IiR2YWx1ZSI6MX19fX1dfQ==
`;

const HOOKS: string = String.raw `
{
  "setup": [
    {
      "entries": {
        "dir": null,
        "dir/sub": null,
        "dir/a.txt": "a\n",
        "dir/b.txt": "b\n",
        "dir/c.log": "c\n",
        "dir/sub/nested.txt": "nested\n"
      }
    }
  ],
  "before": [
    {
      "entries": {
        "single.txt": "one\n"
      }
    },
    {
      "dataHome": true
    }
  ],
  "check": [
    {
      "actionList": {
        "action": "fs_rm",
        "field": "removed",
        "names": [
          "a.txt",
          "b.txt",
          "nested.txt"
        ]
      }
    },
    {
      "emptyDir": "dir"
    },
    {
      "trashList": {
        "action": "fs_trash",
        "field": "trashed",
        "names": [
          "a.txt"
        ]
      }
    }
  ],
  "values": [
    3,
    1,
    0
  ]
}
`;

defineDecodedSuite(Q1, HOOKS);
