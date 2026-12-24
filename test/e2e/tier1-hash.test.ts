import { defineDecodedCases } from './misc-options.js';

const Q1: string = `
  W3siaW5wdXQiOnsiZmlsZXMiOlsiYWxwaGEiXX0sIm5hbWUiOiJoYXNoZXMgZmlsZXMsIG11bHRpcGxlIGZpbGVzIGFuZCBzdGRp
  biIsInRvb2wiOiJoYXNoIiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjowfSwic3Rkb3V0TWF0Y2hlcyI6eyIkcmVnZXhw
  IjpbIl4yY2YyNGRiYSIsInUiXX19fSx7ImlucHV0Ijp7ImFsZ29yaXRobSI6Im1kNSIsImZpbGVzIjpbImFscGhhIl0sInRhZyI6
  dHJ1ZX0sIm5hbWUiOiJ0YWdzIGFuIG1kNSBoYXNoIiwidG9vbCI6Imhhc2giLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUi
  OjF9LCJzdGRvdXRDb250YWlucyI6Ik1ENSAoYWxwaGEpID0ifX0seyJpbnB1dCI6eyJhbGdvcml0aG0iOiJzaGExIn0sIm5hbWUi
  OiJoYXNoZXMgc3RkaW4gd2hlbiBubyBmaWxlcyBhcmUgZ2l2ZW4iLCJ0b29sIjoiaGFzaCIsImV4cGVjdCI6eyJzdGRpbiI6Imhl
  bGxvIiwic3Rkb3V0Q29udGFpbnMiOiIgLSJ9fSx7ImlucHV0Ijp7fSwibmFtZSI6InJlamVjdHMgYSByZXF1ZXN0IHdpdGhvdXQg
  ZmlsZXMgb3Igc3RkaW4iLCJ0b29sIjoiaGFzaCIsImV4cGVjdCI6ImludmFsaWQifSx7ImlucHV0Ijp7Imh1bWFuIjp0cnVlLCJw
  YXRocyI6WyJkaXIiXSwic3VtbWFyaXplIjp0cnVlfSwibmFtZSI6InJlcG9ydHMgZGlzayB1c2FnZSBhbmQgZmlsZXN5c3RlbSBz
  cGFjZSIsInRvb2wiOiJkdSIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6Mn0sInN0ZG91dENvbnRhaW5zIjoiZGlyIn19
  LHsiaW5wdXQiOnsiYWxsIjp0cnVlLCJwYXRocyI6WyJkaXIiXSwidG90YWwiOnRydWV9LCJuYW1lIjoic3VtbWFyaXplcyBhbGwg
  ZW50cmllcyB3aXRoIGEgdG90YWwiLCJ0b29sIjoiZHUiLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjN9LCJzdGRvdXRD
  b250YWlucyI6InRvdGFsIn19LHsiaW5wdXQiOnsiaHVtYW4iOnRydWUsInByaW50VHlwZSI6dHJ1ZX0sIm5hbWUiOiJyZXBvcnRz
  IGZpbGVzeXN0ZW0gaGVhZGVycyIsInRvb2wiOiJkZiIsImV4cGVjdCI6eyJzdGRvdXRDb250YWlucyI6IkZpbGVzeXN0ZW0ifX0s
  eyJpbnB1dCI6eyJpbm9kZXMiOnRydWV9LCJuYW1lIjoicmVwb3J0cyBpbm9kZSB1c2FnZSIsInRvb2wiOiJkZiIsImV4cGVjdCI6
  eyJzdGRvdXRDb250YWlucyI6Iklub2RlcyJ9fSx7ImlucHV0Ijp7InBhdGhzIjpbImRpciJdLCJzdW1tYXJpemUiOnRydWV9LCJu
  YW1lIjoicmVwb3J0cyBhbGxvY2F0ZWQgYmxvY2tzIGNvbnNpc3RlbnRseSBmb3IgZmlsZXMgYW5kIGRpcmVjdG9yaWVzIiwidG9v
  bCI6ImR1IiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjo0fSwiY2hlY2siOnsiJGNoZWNrIjowfX19LHsiaW5wdXQiOnsi
  aHVtYW4iOnRydWUsInBhdGhzIjpbImRpciJdLCJzdW1tYXJpemUiOnRydWV9LCJuYW1lIjoicmVwb3J0cyBhbGxvY2F0ZWQgYmxv
  Y2tzIGluIGh1bWFuIHVuaXRzIiwidG9vbCI6ImR1IiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjo1fSwiY2hlY2siOnsi
  JGNoZWNrIjoxfX19XQ==
`;

const HOOKS: string = String.raw `
{
  "title": "hash, du and df",
  "before": [
    {
      "entries": {
        "alpha": "hello"
      }
    },
    {
      "entries": {
        "alpha": "hello"
      }
    },
    {
      "entries": {
        "dir": null,
        "dir/a": "12345",
        "dir/b": "12345"
      }
    },
    {
      "entries": {
        "dir": null,
        "dir/a": "12345",
        "dir/b": "12345"
      }
    },
    {
      "entries": {
        "dir": null,
        "dir/a": "12345",
        "dir/hard": {
          "hardlink": "dir/a"
        }
      }
    },
    {
      "entries": {
        "dir": null,
        "dir/a": "12345",
        "dir/hard": {
          "hardlink": "dir/a"
        }
      }
    }
  ],
  "check": [
    {
      "du": "blocks"
    },
    {
      "du": "human"
    }
  ]
}
`;

defineDecodedCases(Q1, HOOKS);
