import type {
  AnySpec,
  CaseContext,
  ToolCase,
} from '../cases.js';
import { type BeforeHook, decodeJsonCases } from '../json-cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { mv } from '../magic-numbers.js';
import { pipeTool } from '../../src/tools/pipe.js';
import { runSpec } from '../helpers.js';
import { tarTool } from '../../src/tools/tar.js';
import { zipTool } from '../../src/tools/zip.js';

const STREAM_BASE: object = { input: 'hello', member: 'hello.txt' };
const TAR_STREAM: object = {
  archive: 'stream.tar',
  ...STREAM_BASE,
  mode: 'create',
};
const ZIP_STREAM: object = { archive: 'stream.zip', ...STREAM_BASE };

const pipeCase = (tool: 'tar' | 'zip', args: Readonly<Record<string, unknown>>): object => ({
  stages: [
    { args: { paths: ['data.txt'] }, tool: 'cat' },
    { args, tool },
  ],
});

const PIPE_ARGS: Readonly<Record<'tar' | 'zip', Readonly<Record<string, unknown>>>> = {
  tar: { archive: 'pipe.tar', member: 'data.txt' },
  zip: { archive: 'pipe.zip', member: 'data.txt' },
};
const [TAR_PIPE, ZIP_PIPE]: readonly [object, object] = [
  pipeCase('tar', { ...PIPE_ARGS.tar, mode: 'create' }),
  pipeCase('zip', PIPE_ARGS.zip),
];

const beforeFor = function beforeFor(
  calls: readonly (readonly [AnySpec, object])[],
): readonly BeforeHook[] {
  return calls.map(([spec, input]): BeforeHook => async (context: DeepReadonly<CaseContext>): Promise<void> => {
    const args: readonly [
      AnySpec,
      unknown,
      DeepReadonly<CaseContext['sb']>,
    ] = [
      spec,
      input,
      context.sb,
    ];
    await runSpec(...args);
  });
};

const Q1: string = `
W3siaW5wdXQiOnsiJHZhbHVlIjowfSwibmFtZSI6ImNyZWF0ZXMgYSB0YXIgYXJjaGl2ZSBmcm9tIGlucHV0IHRleHQiLCJ0b29s
IjoidGFyIn0seyJpbnB1dCI6eyJhcmNoaXZlIjoic3RyZWFtLnRhciIsIm1vZGUiOiJsaXN0In0sIm5hbWUiOiJsaXN0cyB0aGUg
dGFyIGFyY2hpdmUgY3JlYXRlZCBmcm9tIGlucHV0IHRleHQiLCJ0b29sIjoidGFyIiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVm
b3JlIjowfSwic3Rkb3V0Q29udGFpbnMiOiJoZWxsby50eHQifX0seyJpbnB1dCI6eyJhcmNoaXZlIjoic3RyZWFtLnppcCIsIm1v
ZGUiOiJsaXN0In0sIm5hbWUiOiJsaXN0cyB0aGUgemlwIGFyY2hpdmUgY3JlYXRlZCBmcm9tIGlucHV0IHRleHQiLCJ0b29sIjoi
dW56aXAiLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjF9LCJzdGRvdXRDb250YWlucyI6ImhlbGxvLnR4dCJ9fSx7Imlu
cHV0Ijp7ImFyY2hpdmUiOiJiYWQudGFyIiwibW9kZSI6ImNyZWF0ZSJ9LCJuYW1lIjoidGFyIHJlamVjdHMgY3JlYXRlIHdpdGhv
dXQgaW5wdXQgdGV4dCIsInRvb2wiOiJ0YXIiLCJleHBlY3QiOiJpbnZhbGlkIn0seyJpbnB1dCI6eyJhcmNoaXZlIjoiYmFkLnpp
cCJ9LCJuYW1lIjoiemlwIHJlamVjdHMgY3JlYXRlIHdpdGhvdXQgaW5wdXQgdGV4dCIsInRvb2wiOiJ6aXAiLCJleHBlY3QiOiJp
bnZhbGlkIn0seyJpbnB1dCI6eyJhcmNoaXZlIjoiYmFkLnRhciIsImlucHV0IjoieCIsIm1lbWJlciI6IiIsIm1vZGUiOiJjcmVh
dGUifSwibmFtZSI6InRhciByZWplY3RzIGFuIGVtcHR5IG1lbWJlciBuYW1lIiwidG9vbCI6InRhciIsImV4cGVjdCI6ImludmFs
aWQifSx7ImlucHV0Ijp7ImFyY2hpdmUiOiJiYWQuemlwIiwiaW5wdXQiOiJ4IiwibWVtYmVyIjoiIn0sIm5hbWUiOiJ6aXAgcmVq
ZWN0cyBhbiBlbXB0eSBtZW1iZXIgbmFtZSIsInRvb2wiOiJ6aXAiLCJleHBlY3QiOiJpbnZhbGlkIn0seyJpbnB1dCI6eyJhcmNo
aXZlIjoiZGVmYXVsdC56aXAiLCJpbnB1dCI6IngifSwibmFtZSI6InppcCBkZWZhdWx0cyB0byBhIHNpbmdsZSBtZW1iZXIiLCJ0
b29sIjoiemlwIiwiZXhwZWN0Ijp7Im1ldGFkYXRhIjp7Im1lbWJlcnMiOnsiJHZhbHVlIjoxfX19fSx7ImlucHV0Ijp7ImFyY2hp
dmUiOiJkZWZhdWx0LnRneiIsImlucHV0IjoieCIsIm1vZGUiOiJjcmVhdGUiLCJ2ZXJib3NlIjp0cnVlfSwibmFtZSI6InRhciBk
ZWZhdWx0cyBhIHZlcmJvc2UgbWVtYmVyIG5hbWUgdG8gc3RkaW4iLCJ0b29sIjoidGFyIiwiZXhwZWN0Ijp7InN0ZG91dENvbnRh
aW5zIjoic3RkaW4ifX0seyJpbnB1dCI6eyIkdmFsdWUiOjJ9LCJuYW1lIjoiY3JlYXRlcyBhIHppcCBhcmNoaXZlIGZyb20gaW5w
dXQgdGV4dCIsInRvb2wiOiJ6aXAifV0=
`;
const Q1V: readonly unknown[] = [
  TAR_STREAM,
  mv('magic1'),
  ZIP_STREAM,
];
export const textCases: readonly ToolCase[] = decodeJsonCases(Q1, {
  before: beforeFor([[tarTool, TAR_STREAM], [zipTool, ZIP_STREAM]]),
  values: Q1V,
});

const Q2: string = `
  W3siaW5wdXQiOnsiYXJjaGl2ZSI6InBpcGUudGFyIiwibW9kZSI6Imxpc3QifSwibmFtZSI6Imxpc3RzIHRoZSBwaXBlZCB0YXIg
  YXJjaGl2ZSIsInRvb2wiOiJ0YXIiLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjB9LCJzdGRvdXRDb250YWlucyI6ImRh
  dGEudHh0In19LHsiaW5wdXQiOnsiJHZhbHVlIjowfSwibmFtZSI6InBpcGVzIGNhdCBpbnRvIHRhciIsInRvb2wiOiJwaXBlIn0s
  eyJpbnB1dCI6eyJhcmNoaXZlIjoicGlwZS56aXAiLCJtb2RlIjoibGlzdCJ9LCJuYW1lIjoibGlzdHMgdGhlIHBpcGVkIHppcCBh
  cmNoaXZlIiwidG9vbCI6InVuemlwIiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjoxfSwiZmlsZSI6eyJjb250ZW50Ijoi
  c3RyZWFtZWRcbiIsInBhdGgiOiJkYXRhLnR4dCJ9LCJzdGRvdXRDb250YWlucyI6ImRhdGEudHh0In19LHsiaW5wdXQiOnsiJHZh
  bHVlIjoxfSwibmFtZSI6InBpcGVzIGNhdCBpbnRvIHppcCIsInRvb2wiOiJwaXBlIn1d
`;
const Q2V: readonly unknown[] = [TAR_PIPE, ZIP_PIPE];
export const pipeCases: readonly ToolCase[] = decodeJsonCases(Q2, {
  before: beforeFor([[pipeTool, TAR_PIPE], [pipeTool, ZIP_PIPE]]),
  values: Q2V,
});
