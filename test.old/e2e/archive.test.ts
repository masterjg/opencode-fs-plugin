import {
  describe,
  expect,
  it,
} from 'vitest';
import { fx, type Trip } from './archive-support.js';
import { unzipTool, zipTool } from '../../src/tools/zip.js';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { runCall } from './archive-common.js';
import { tarTool } from '../../src/tools/tar.js';
import { withProperty } from '../values.js';

type CaseRun = (context: DeepReadonly<CaseContext>) => Promise<void>;
type Body = CaseRun;

interface Group {
  readonly cases: readonly (readonly [string, CaseRun])[];
  readonly title: string;
}

const GZIP_STRIP_TRIP: Trip = {
  contains: 'a',
  create: {
    input: {
      archive: 'a.tgz',
      gzip: true,
      mode: 'create',
      paths: ['alpha'],
    },
    spec: tarTool,
  },
  extract: {
    input: {
      archive: 'a.tgz',
      directory: 'out',
      mode: 'extract',
    },
    spec: tarTool,
  },
  files: { alpha: 'alpha' },
  list: { input: { archive: 'a.tgz', mode: 'list' }, spec: tarTool },
  output: { content: 'alpha', path: 'out/alpha' },
};

const gzipStripTrip: Body = async context => {
  await fx.roundTrip({ context, trip: GZIP_STRIP_TRIP });
  await expect(runCall(context.sb, [tarTool, { archive: 'x.tar', mode: 'create' }])).rejects.toMatchObject({
    code: 'invalid',
  });
};

const dirTrip = (zip: boolean): Trip => {
  const archive: string = zip ? 'a.zip' : 'a.tar';
  const createInput = zip
    ? { archive, paths: ['dir'] }
    : {
      archive,
      mode: 'create',
      paths: ['dir'],
    };
  const extractInput = zip
    ? { archive, directory: 'out' }
    : {
      archive,
      directory: 'out',
      mode: 'extract',
    };
  const extractSpec = zip ? unzipTool : tarTool;
  const list = { input: { archive, mode: 'list' }, spec: extractSpec };
  const output = { content: 'b', path: 'out/dir/sub/b' };
  return {
    contains: 'dir/sub/b',
    create: { input: createInput, spec: zip ? zipTool : tarTool },
    extract: { input: extractInput, spec: extractSpec },
    files: { ...withProperty('dir/a', 'a'), ...withProperty('dir/sub/b', 'b') },
    list,
    output,
  };
};

const TAR_TRIP: Trip = dirTrip(false);
const ZIP_TRIP: Trip = dirTrip(true);

const tripRun = function tripRun(trip: DeepReadonly<Trip>): CaseRun {
  return async (context): Promise<void> => await fx.roundTrip({ context, trip });
};
const tripRuns: readonly [CaseRun, CaseRun] = [tripRun(TAR_TRIP), tripRun(ZIP_TRIP)];
const [tarDirRun, zipDirRun] = tripRuns;

type CaseRow = readonly [string, CaseRun];
const caseRow = (name: string, run: CaseRun): CaseRow => [name, run];

const zipCases: readonly CaseRow[] = [
  ['creates, lists and extracts zip archives', zipDirRun],
  caseRow('honors overwrite flags', fx.zipOverwrite),
  ['skips an entry with an empty member name', fx.zipEmpty],
  caseRow('rejects a zip with a corrupt central directory', fx.zipCorrupt),
  ['rejects an encrypted zip entry', fx.zipEncrypted],
];
const mktempCases = [
  caseRow('creates unique files and directories', fx.mktempUnique),
  ['moves paths to the XDG trash', fx.trashXdg],
] satisfies readonly CaseRow[];
const trashCases: readonly CaseRow[] = [
  ['falls back to the home data directory', fx.trashHome],
  caseRow('falls back to the runtime home directory when HOME is unset', fx.trashRuntimeHome),
];
const gzipCases = [
  ['round-trips files and stdin', fx.gzipRoundTrip],
  caseRow('keeps inputs with keep and refuses existing output', fx.gzipKeep),
] satisfies readonly CaseRow[];
const tarCases = [
  caseRow('creates, lists and extracts tar archives', tarDirRun),
  ['creates and extracts gzipped archives with strip-components', gzipStripTrip],
] satisfies readonly CaseRow[];
const diffCases = [caseRow('compares files and directories', fx.diffCompare)] satisfies readonly CaseRow[];

const groupOf = function groupOf(title: string, cases: readonly CaseRow[]): Group {
  return { cases, title };
};

const GROUPS: readonly Group[] = [
  { cases: gzipCases, title: 'gzip and gunzip' },
  groupOf('tar', tarCases),
  { cases: zipCases, title: 'zip and unzip' },
  groupOf('diff', diffCases),
  {
    cases: [...mktempCases, ...trashCases],
    title: 'mktemp and trash',
  },
];

for (const group of GROUPS) {
  describe(group.title, (): void => {
    for (const [name, run] of group.cases) {
      it(name, async (): Promise<void> => {
        const context: DeepReadonly<CaseContext> = await fx.setup();
        await run(context);
      });
    }
  });
}
