import { defineDecodedSuite } from './misc-options.js';

const Q1: string = `
  eyJ0aXRsZSI6ImFsaWFzIGNhc2VzIiwiY2FzZXMiOlt7ImlucHV0Ijp7ImV4cHJlc3Npb24iOiJzL2hlbGxvL2J5ZS8iLCJwYXRo
  IjoiYS50eHQifSwibmFtZSI6InNlZCBhY2NlcHRzIGV4cHJlc3Npb24gd2l0aG91dCBzY3JpcHQiLCJ0b29sIjoic2VkIiwiZXhw
  ZWN0Ijp7InN0ZG91dEVxdWFscyI6ImJ5ZVxuIn19LHsiaW5wdXQiOnsicGF0aHMiOlsiYS50eHQiXX0sIm5hbWUiOiJzZWQgcmVq
  ZWN0cyBhIHJlcXVlc3Qgd2l0aCBubyBzY3JpcHQgb3IgZXhwcmVzc2lvbiIsInRvb2wiOiJzZWQiLCJleHBlY3QiOiJpbnZhbGlk
  In0seyJpbnB1dCI6eyJsaW1pdCI6eyIkdmFsdWUiOjB9LCJwYXRoIjoiZy50eHQiLCJwYXR0ZXJuIjoiLisifSwibmFtZSI6Imdy
  ZXAgbGltaXRzIG1hdGNoZXMgd2l0aCBsaW1pdCIsInRvb2wiOiJncmVwIiwiZXhwZWN0Ijp7InN0ZG91dFRyaW1FcXVhbHMiOiJv
  bmUifX0seyJpbnB1dCI6eyJmaWxlc1dpdGhNYXRjaGVzIjp0cnVlLCJsaW1pdCI6eyIkdmFsdWUiOjB9LCJwYXRoIjoiZy50eHQi
  LCJwYXR0ZXJuIjoiLisifSwibmFtZSI6ImdyZXAgc3RvcHMgZmlsZXNXaXRoTWF0Y2hlcyBhdCBsaW1pdCIsInRvb2wiOiJncmVw
  IiwiZXhwZWN0Ijp7InN0ZG91dENvbnRhaW5zIjoiZy50eHQifX1dfQ==
`;

const HOOKS: string = String.raw `
{
  "setup": [
    {
      "entries": {
        "a.txt": "hello\n",
        "g.txt": "one\ntwo\n"
      }
    }
  ],
  "values": [
    1
  ]
}
`;

defineDecodedSuite(Q1, HOOKS);
