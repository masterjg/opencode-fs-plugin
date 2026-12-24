import { optionTables } from './misc-options.js';
import type { Table } from './misc-tables.js';

const Q1: string = `
  W1siZmluZCBjb3ZlcnMgaGlkZGVuLCBkZXB0aCwgdGltZSwgcHJpbnQwIGFuZCBzb3J0IGNvbnRyb2xzIix7IiRzZXR1cCI6MH0s
  W3siaW5wdXQiOnsibmFtZSI6Ii5oaWRkZW4iLCJwYXRocyI6WyJkaXIiXX0sIm5hbWUiOiJmaW5kcyBhIGhpZGRlbiBmaWxlIGJ5
  IG5hbWUiLCJ0b29sIjoiZmluZCIsImV4cGVjdCI6eyJzdGRvdXRDb250YWlucyI6Ii5oaWRkZW4ifX0seyJpbnB1dCI6eyJtYXhE
  ZXB0aCI6eyIkdmFsdWUiOjB9LCJtaW5EZXB0aCI6eyIkdmFsdWUiOjB9LCJwYXRocyI6WyJkaXIiXX0sIm5hbWUiOiJsaW1pdHMg
  ZGVwdGggb24gYm90aCBlbmRzIiwidG9vbCI6ImZpbmQiLCJleHBlY3QiOnsiY2hlY2siOnsiJGNoZWNrIjowfX19LHsiaW5wdXQi
  OnsibW1pbiI6Ii0xIiwicGF0aHMiOlsiZGlyIl19LCJuYW1lIjoiZmlsdGVycyBieSBtb2RpZmljYXRpb24gbWludXRlcyIsInRv
  b2wiOiJmaW5kIiwiZXhwZWN0Ijp7InN0ZG91dENvbnRhaW5zIjoiYSJ9fSx7ImlucHV0Ijp7InBhdGhzIjpbImRpciJdLCJzb3J0
  IjpmYWxzZX0sIm5hbWUiOiJsZWF2ZXMgb3V0cHV0IHVuc29ydGVkIiwidG9vbCI6ImZpbmQiLCJleHBlY3QiOnsiY2hlY2siOnsi
  JGNoZWNrIjoxfX19LHsiaW5wdXQiOnt9LCJuYW1lIjoiZGVmYXVsdHMgdG8gdGhlIHNhbmRib3ggcm9vdCIsInRvb2wiOiJmaW5k
  IiwiZXhwZWN0Ijp7InN0ZG91dENvbnRhaW5zIjoiZGlyIn19LHsiaW5wdXQiOnsiaW5hbWUiOiJBIiwicGF0aHMiOlsiZGlyIl19
  LCJuYW1lIjoiZmluZHMgYSBuYW1lIGNhc2UtaW5zZW5zaXRpdmVseSIsInRvb2wiOiJmaW5kIiwiZXhwZWN0Ijp7InN0ZG91dENv
  bnRhaW5zIjoiYSJ9fSx7ImlucHV0Ijp7InBhdGhzIjpbImRpciJdLCJwcmludDAiOnRydWV9LCJuYW1lIjoicHJpbnRzIE5VTC10
  ZXJtaW5hdGVkIHBhdGhzIiwidG9vbCI6ImZpbmQiLCJleHBlY3QiOnsic3Rkb3V0Q29udGFpbnMiOiJcdTAwMDAifX0seyJpbnB1
  dCI6eyJwYXRoUGF0dGVybiI6IioqL3N1YiIsInBhdGhzIjpbImRpciJdfSwibmFtZSI6Im1hdGNoZXMgYSBwYXRoIHBhdHRlcm4i
  LCJ0b29sIjoiZmluZCIsImV4cGVjdCI6eyJzdGRvdXRDb250YWlucyI6InN1YiJ9fSx7ImlucHV0Ijp7Im1heERlcHRoIjp7IiR2
  YWx1ZSI6MX0sInBhdGhzIjpbImRpciJdfSwibmFtZSI6InByaW50cyBvbmx5IHRoZSByb290IGF0IGRlcHRoIHplcm8iLCJ0b29s
  IjoiZmluZCIsImV4cGVjdCI6eyJzdGRvdXRDb250YWlucyI6ImRpciJ9fSx7ImlucHV0Ijp7ImVtcHR5Ijp0cnVlLCJwYXRocyI6
  WyJkaXIiXX0sIm5hbWUiOiJmaW5kcyBlbXB0eSBkaXJlY3RvcmllcyIsInRvb2wiOiJmaW5kIiwiZXhwZWN0Ijp7InN0ZG91dENv
  bnRhaW5zIjoiZW1wdHkifX0seyJpbnB1dCI6eyJwYXRocyI6WyJkaXIiXSwic2l6ZSI6IjEifSwibmFtZSI6ImZpbHRlcnMgYnkg
  c2l6ZSIsInRvb2wiOiJmaW5kIiwiZXhwZWN0Ijp7InN0ZG91dENvbnRhaW5zIjoiYSJ9fSx7ImlucHV0Ijp7Im5hbWUiOiJub3Ro
  aW5nIiwicGF0aHMiOlsiZGlyIl19LCJuYW1lIjoicHJpbnRzIG5vdGhpbmcgd2l0aG91dCBhIG1hdGNoIiwidG9vbCI6ImZpbmQi
  LCJleHBlY3QiOnsic3Rkb3V0RXF1YWxzIjoiIn19LHsiaW5wdXQiOnsiZm9sbG93Ijp0cnVlLCJwYXRocyI6WyJkaXIiXX0sIm5h
  bWUiOiJmb2xsb3dzIHN5bWxpbmtzIiwidG9vbCI6ImZpbmQiLCJleHBlY3QiOnsic3Rkb3V0Q29udGFpbnMiOiJkaXIifX0seyJp
  bnB1dCI6eyJwYXRocyI6WyJkaXIiXSwic2l6ZSI6Ii0yIn0sIm5hbWUiOiJmaWx0ZXJzIGJ5IG5lZ2F0aXZlIHNpemUiLCJ0b29s
  IjoiZmluZCIsImV4cGVjdCI6eyJzdGRvdXRDb250YWlucyI6ImEifX0seyJpbnB1dCI6eyJwYXRocyI6WyJkaXIiXSwidHlwZSI6
  ImwifSwibmFtZSI6InByaW50cyBub3RoaW5nIGZvciBhIHN5bWxpbmsgdHlwZSIsInRvb2wiOiJmaW5kIiwiZXhwZWN0Ijp7InN0
  ZG91dEVxdWFscyI6IiJ9fSx7ImlucHV0Ijp7Im1taW4iOiItMSIsInBhdGhzIjpbImRpciJdfSwibmFtZSI6ImZpbHRlcnMgYnkg
  cmVjZW50IG1pbnV0ZXMiLCJ0b29sIjoiZmluZCIsImV4cGVjdCI6eyJzdGRvdXRDb250YWlucyI6ImEifX0seyJpbnB1dCI6eyJw
  YXRocyI6WyJkaXIiXSwic2l6ZSI6IjEifSwibmFtZSI6Im1hdGNoZXMgYW4gZXhhY3Qgc2l6ZSIsInRvb2wiOiJmaW5kIiwiZXhw
  ZWN0Ijp7InN0ZG91dENvbnRhaW5zIjoiYSJ9fV1dXQ==
`;

const HOOKS: string = String.raw `
{
  "check": [
    {
      "hasLacks": [
        "deep",
        "dir/a"
      ]
    },
    {
      "longer": 0
    }
  ],
  "setup": [
    {
      "entries": {
        "dir/.hidden": "x",
        "dir/a": "x",
        "dir/sub/deep": "x",
        "dir/empty": null
      }
    }
  ],
  "values": [
    2,
    0
  ]
}
`;

export const FIND_TABLES: readonly Table[] = optionTables(Q1, HOOKS);
