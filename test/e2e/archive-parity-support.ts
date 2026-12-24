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
[{"input":{"$value":0},"name":"creates a tar archive from input text","tool":"tar"},\
{"input":{"archive":"stream.tar","mode":"list"},"name":"lists the tar archive created from input text",\
"tool":"tar","expect":{"before":{"$before":0},"stdoutContains":"hello.txt"}},\
{"input":{"archive":"stream.zip","mode":"list"},"name":"lists the zip archive created from input text",\
"tool":"unzip","expect":{"before":{"$before":1},"stdoutContains":"hello.txt"}},\
{"input":{"archive":"bad.tar","mode":"create"},"name":"tar rejects create without input text",\
"tool":"tar","expect":"invalid"},{"input":{"archive":"bad.zip"},"name":"zip rejects create without input \
text","tool":"zip","expect":"invalid"},{"input":{"archive":"bad.tar","input":"x","member":"",\
"mode":"create"},"name":"tar rejects an empty member name","tool":"tar","expect":"invalid"},\
{"input":{"archive":"bad.zip","input":"x","member":""},"name":"zip rejects an empty member name",\
"tool":"zip","expect":"invalid"},{"input":{"archive":"default.zip","input":"x"},"name":"zip defaults to a \
single member","tool":"zip","expect":{"metadata":{"members":{"$value":1}}}},\
{"input":{"archive":"default.tgz","input":"x","mode":"create","verbose":true},"name":"tar defaults a \
verbose member name to stdin","tool":"tar","expect":{"stdoutContains":"stdin"}},{"input":{"$value":2},\
"name":"creates a zip archive from input text","tool":"zip"}]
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
[{"input":{"archive":"pipe.tar","mode":"list"},"name":"lists the piped tar archive","tool":"tar",\
"expect":{"before":{"$before":0},"stdoutContains":"data.txt"}},{"input":{"$value":0},"name":"pipes cat \
into tar","tool":"pipe"},{"input":{"archive":"pipe.zip","mode":"list"},"name":"lists the piped zip \
archive","tool":"unzip","expect":{"before":{"$before":1},"file":{"content":"streamed\\n",\
"path":"data.txt"},"stdoutContains":"data.txt"}},{"input":{"$value":1},"name":"pipes cat into zip",\
"tool":"pipe"}]
`;
const Q2V: readonly unknown[] = [TAR_PIPE, ZIP_PIPE];
export const pipeCases: readonly ToolCase[] = decodeJsonCases(Q2, {
  before: beforeFor([[pipeTool, TAR_PIPE], [pipeTool, ZIP_PIPE]]),
  values: Q2V,
});
