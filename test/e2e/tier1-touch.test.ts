import { defineDecodedCases } from './misc-options.js';

const Q1: string = `
  W3siaW5wdXQiOnsiZGF0ZSI6IjIwMjAtMDEtMDJUMDM6MDQ6MDVaIiwicGF0aHMiOlsibmV3Il19LCJuYW1lIjoiY3JlYXRlcyBm
  aWxlcyBhbmQgdXBkYXRlcyB0aW1lcyIsInRvb2wiOiJ0b3VjaCIsImV4cGVjdCI6eyJjaGVjayI6eyIkY2hlY2siOjB9fX0seyJp
  bnB1dCI6eyJhY2Nlc3NPbmx5Ijp0cnVlLCJwYXRocyI6WyJuZXciXX0sIm5hbWUiOiJ1cGRhdGVzIGFjY2VzcyB0aW1lIG9ubHki
  LCJ0b29sIjoidG91Y2giLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjB9LCJleGlzdHMiOlt7InBhdGgiOiJuZXciLCJ2
  YWx1ZSI6dHJ1ZX1dfX0seyJpbnB1dCI6eyJtb2RpZnlPbmx5Ijp0cnVlLCJwYXRocyI6WyJuZXciXSwicmVmZXJlbmNlIjoibmV3
  In0sIm5hbWUiOiJ1cGRhdGVzIG1vZGlmeSB0aW1lIGZyb20gYSByZWZlcmVuY2UiLCJ0b29sIjoidG91Y2giLCJleHBlY3QiOnsi
  YmVmb3JlIjp7IiRiZWZvcmUiOjF9LCJleGlzdHMiOlt7InBhdGgiOiJuZXciLCJ2YWx1ZSI6dHJ1ZX1dfX0seyJpbnB1dCI6eyJu
  b0NyZWF0ZSI6dHJ1ZSwicGF0aHMiOlsibWlzc2luZyJdfSwibmFtZSI6ImRvZXMgbm90IGNyZWF0ZSBhIG1pc3NpbmcgZmlsZSB3
  aXRoIG5vQ3JlYXRlIiwidG9vbCI6InRvdWNoIiwiZXhwZWN0Ijp7ImV4aXN0cyI6W3sicGF0aCI6Im1pc3NpbmciLCJ2YWx1ZSI6
  ZmFsc2V9XX19LHsiaW5wdXQiOnsicGF0aHMiOlsibmV3Il0sInRpbWVzdGFtcCI6IjIwMDEwMjAzMDQwNS4wNiJ9LCJuYW1lIjoi
  YXBwbGllcyBhIHRpbWVzdGFtcCIsInRvb2wiOiJ0b3VjaCIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6Mn0sImV4aXN0
  cyI6W3sicGF0aCI6Im5ldyIsInZhbHVlIjp0cnVlfV19fSx7ImlucHV0Ijp7ImRhdGUiOiJub3BlIiwicGF0aHMiOlsieCJdfSwi
  bmFtZSI6InJlamVjdHMgYW4gaW52YWxpZCBkYXRlIiwidG9vbCI6InRvdWNoIiwiZXhwZWN0IjoiaW52YWxpZCJ9LHsiaW5wdXQi
  OnsicGF0aHMiOlsieCJdLCJ0aW1lc3RhbXAiOiJiYWQifSwibmFtZSI6InJlamVjdHMgYW4gaW52YWxpZCB0aW1lc3RhbXAiLCJ0
  b29sIjoidG91Y2giLCJleHBlY3QiOiJpbnZhbGlkIn0seyJpbnB1dCI6eyJwYXRocyI6WyJhbHBoYSJdLCJzaXplIjoiMiJ9LCJu
  YW1lIjoicmVzaXplcyBmaWxlcyBhYnNvbHV0ZWx5LCByZWxhdGl2ZWx5IGFuZCBieSByZWZlcmVuY2UiLCJ0b29sIjoidHJ1bmNh
  dGUiLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjN9LCJjaGVjayI6eyIkY2hlY2siOjF9fX0seyJpbnB1dCI6eyJwYXRo
  cyI6WyJhbHBoYSJdLCJzaXplIjoiKzMifSwibmFtZSI6Imdyb3dzIGEgZmlsZSByZWxhdGl2ZWx5IiwidG9vbCI6InRydW5jYXRl
  IiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjo0fSwiY2hlY2siOnsiJGNoZWNrIjoyfX19LHsiaW5wdXQiOnsicGF0aHMi
  OlsiYWxwaGEiXSwic2l6ZSI6Ii0yIn0sIm5hbWUiOiJzaHJpbmtzIGEgZmlsZSByZWxhdGl2ZWx5IiwidG9vbCI6InRydW5jYXRl
  IiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjo1fSwiY2hlY2siOnsiJGNoZWNrIjozfX19LHsiaW5wdXQiOnsibm9DcmVh
  dGUiOnRydWUsInBhdGhzIjpbIm1pc3NpbmciXSwic2l6ZSI6IjEifSwibmFtZSI6ImRvZXMgbm90IGNyZWF0ZSBhIG1pc3Npbmcg
  ZmlsZSB3aXRoIG5vQ3JlYXRlIiwidG9vbCI6InRydW5jYXRlIiwiZXhwZWN0Ijp7ImV4aXN0cyI6W3sicGF0aCI6Im1pc3Npbmci
  LCJ2YWx1ZSI6ZmFsc2V9XX19LHsiaW5wdXQiOnsicGF0aHMiOlsiYWxwaGEiXX0sIm5hbWUiOiJyZWplY3RzIGEgcmVzaXplIHdp
  dGhvdXQgc2l6ZSBvciByZWZlcmVuY2UiLCJ0b29sIjoidHJ1bmNhdGUiLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjZ9
  LCJlcnJvciI6ImludmFsaWQifX0seyJpbnB1dCI6eyJwYXRocyI6WyJzbWFsbCJdLCJzaXplIjoiLTIifSwibmFtZSI6InJlamVj
  dHMgc2hyaW5raW5nIGJlbG93IHplcm8iLCJ0b29sIjoidHJ1bmNhdGUiLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjd9
  LCJlcnJvciI6ImludmFsaWQifX0seyJpbnB1dCI6eyJwYXRocyI6WyJzb3VyY2UiXSwicmVmZXJlbmNlIjoicmVmIn0sIm5hbWUi
  OiJyZXNpemVzIGZyb20gYSByZWZlcmVuY2UgZmlsZSIsInRvb2wiOiJ0cnVuY2F0ZSIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJl
  Zm9yZSI6OH0sImNoZWNrIjp7IiRjaGVjayI6NH19fV0=
`;

const HOOKS: string = String.raw `
{
  "title": "touch and truncate",
  "before": [
    {
      "entries": {
        "new": "x"
      }
    },
    {
      "entries": {
        "new": "x"
      }
    },
    {
      "entries": {
        "new": "x"
      }
    },
    {
      "entries": {
        "alpha": "12345"
      }
    },
    {
      "entries": {
        "alpha": "12"
      }
    },
    {
      "entries": {
        "alpha": "12345"
      }
    },
    {
      "entries": {
        "alpha": "12345"
      }
    },
    {
      "entries": {
        "small": "x"
      }
    },
    {
      "entries": {
        "ref": "1234567890",
        "source": "12345"
      }
    }
  ],
  "check": [
    {
      "mtime": [
        "new",
        "2020-01-02T03:04:05.000Z"
      ]
    },
    {
      "size": [
        "alpha",
        2
      ]
    },
    {
      "size": [
        "alpha",
        5
      ]
    },
    {
      "size": [
        "alpha",
        3
      ]
    },
    {
      "size": [
        "source",
        10
      ]
    }
  ]
}
`;

defineDecodedCases(Q1, HOOKS);
