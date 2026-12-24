import { registerOptionTables } from './misc-options.js';

const Q1: string = `
  W1sic2VkIGNvdmVycyBwcmludCwgcXVpZXQsIGZsYWdzIGFuZCBpbi1wbGFjZSBlcnJvcnMiLHsiJHNldHVwIjowfSxbeyJpbnB1
  dCI6eyJxdWlldCI6dHJ1ZSwic2NyaXB0Ijoicy9hL2IvcCJ9LCJuYW1lIjoicHJpbnRzIG9ubHkgc3Vic3RpdHV0ZWQgbGluZXMi
  LCJ0b29sIjoic2VkIiwiZXhwZWN0Ijp7InN0ZGluIjoiYVxuY1xuIiwic3Rkb3V0RXF1YWxzIjoiYlxuIn19LHsiaW5wdXQiOnsi
  c2NyaXB0Ijoicy9hIn0sIm5hbWUiOiJyZWplY3RzIGFuIGluY29tcGxldGUgc3Vic3RpdHV0aW9uIiwidG9vbCI6InNlZCIsImV4
  cGVjdCI6eyJlcnJvciI6InVuc3VwcG9ydGVkIiwic3RkaW4iOiJhIn19LHsiaW5wdXQiOnsic2NyaXB0Ijoicy9BL3gvZ2kifSwi
  bmFtZSI6Imhvbm91cnMgdGhlIGdsb2JhbCBpbnNlbnNpdGl2ZSBmbGFncyIsInRvb2wiOiJzZWQiLCJleHBlY3QiOnsic3RkaW4i
  OiJhQVxuIiwic3Rkb3V0RXF1YWxzIjoieHhcbiJ9fSx7ImlucHV0Ijp7ImluUGxhY2UiOnRydWUsInBhdGhzIjpbImFscGhhIl0s
  InNjcmlwdCI6InMvYS9iLyJ9LCJuYW1lIjoiZWRpdHMgYSBmaWxlIGluIHBsYWNlIiwidG9vbCI6InNlZCIsImV4cGVjdCI6eyJm
  aWxlIjp7ImNvbnRlbnQiOiJiXG4iLCJwYXRoIjoiYWxwaGEifX19XV0sWyJwaXBlIGNvdmVycyBpbnB1dCwgc2luayBhbmQgYXBw
  ZW5kIix7IiRzZXR1cCI6MX0sW3siaW5wdXQiOnsiaW5wdXQiOiJiXG5hXG4iLCJzdGFnZXMiOlt7InRvb2wiOiJzb3J0In1dfSwi
  bmFtZSI6InNvcnRzIHBpcGVkIGlucHV0IiwidG9vbCI6InBpcGUiLCJleHBlY3QiOnsic3Rkb3V0RXF1YWxzIjoiYVxuYlxuIn19
  LHsiaW5wdXQiOnsic3RhZ2VzIjpbeyJ0b29sIjoiY3AifV19LCJuYW1lIjoicmVqZWN0cyBhIG5vbi1waXBlYWJsZSBzdGFnZSIs
  InRvb2wiOiJwaXBlIiwiZXhwZWN0IjoidW5zdXBwb3J0ZWQifSx7ImlucHV0Ijp7ImlucHV0IjoiYWJjIiwic3RhZ2VzIjpbeyJh
  cmdzIjp7ImFsZ29yaXRobSI6InNoYTI1NiJ9LCJ0b29sIjoiaGFzaCJ9XX0sIm5hbWUiOiJyb3V0ZXMgaW5wdXQgdGhyb3VnaCBh
  IGhhc2ggc2luayIsInRvb2wiOiJwaXBlIiwiZXhwZWN0Ijp7InN0ZG91dE1hdGNoZXMiOnsiJHJlZ2V4cCI6WyJeYmE3ODE2YmYi
  LCJ1Il19fX0seyJpbnB1dCI6eyJzdGFnZXMiOlt7ImFyZ3MiOnsicGF0dGVybiI6IngifSwidG9vbCI6ImdyZXAifV19LCJuYW1l
  IjoicmVqZWN0cyBhIHBpcGUgd2l0aG91dCBpbnB1dCIsInRvb2wiOiJwaXBlIiwiZXhwZWN0IjoiaW52YWxpZCJ9LHsiaW5wdXQi
  OnsiYXBwZW5kIjp0cnVlLCJpbnB1dCI6Im5ldyIsIm91dHB1dCI6Im91dCIsInN0YWdlcyI6W3sidG9vbCI6ImNhdCJ9XX0sIm5h
  bWUiOiJhcHBlbmRzIG91dHB1dCB0byBhIGZpbGUiLCJ0b29sIjoicGlwZSIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6
  MH0sImZpbGUiOnsiY29udGVudCI6Im9sZG5ldyIsInBhdGgiOiJvdXQifX19XV1d
`;

const HOOKS: string = String.raw `
{
  "before": [
    {
      "entries": {
        "out": "old"
      }
    }
  ],
  "setup": [
    {
      "entries": {
        "alpha": "a\n"
      }
    },
    {}
  ]
}
`;

registerOptionTables(Q1, HOOKS);
