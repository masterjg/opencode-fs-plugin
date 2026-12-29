import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { EtcPasswdUserDirectory } from '@/core/process/etc-passwd-user-directory.js';
import { NO_VALUE } from '@/core/support/no-value.js';
import { values as processValues } from '@support/tools/system/process/values.js';
import { fixtureSupport as procFixtureSupport } from '@support/tools/system/process/fixture-support.js';
import { ProcessLister as ProcProcessLister } from '@/core/process/proc/process-lister.js';
import { ProcessReader as ProcProcessReader } from '@/core/process/proc/process-reader.js';
import { StatLineParser as ProcStatLineParser } from '@/core/process/proc/stat-line-parser.js';
import { SignalCatalog } from '@/core/process/signal-catalog.js';
import { starterRow } from '@support/tools/system/process/starter-row.js';

const PARENT_PID = 1;
const THREAD_COUNT = 4;
const ROOT_UID = 0;
const EMPTY_BUFFER_BYTES = CollectionSizes.empty;
const CLAMP_CONCURRENCY = 0;
const LIST_CONCURRENCY = 2;
const EXPECTED_PROCESS_COUNT = 2;
const ABORT_CONCURRENCY = CollectionSizes.single;

const PASSWD_CONFIG = {
  passwd: 'badline\nmarius:x:1000:1000::/home/marius:/bin/bash\n',
  processes: [],
};

const READ_CONFIG = {
  processes: [
    {
      cmdline: processValues.commandMain,
      comm: 'node',
      pid: processValues.pidMain,
      uid: processValues.uidMain,
    },
    {
      comm: 'quiet',
      pid: processValues.pidSecond,
      uid: processValues.uidSecond,
    },
    {
      comm: 'nostats',
      noStats: true,
      pid: processValues.pidThird,
    },
  ],
};

const LIST_CONFIG = {
  entries: [
    String(processValues.pidMain),
    'notapid',
    String(processValues.pidSecond),
    String(processValues.pidMissing),
  ],
  processes: [
    { comm: 'one', pid: processValues.pidMain },
    { comm: 'two', pid: processValues.pidSecond },
  ],
};

it('parses stat rows and command lines', (): void => {
  const parser = new ProcStatLineParser();
  const parsed = parser.parse(
    processValues.pidMain,
    starterRow(processValues.pidMain, 'a b'),
    Buffer.from('node\0test\0', 'utf8'),
    processValues.uidMain,
  );
  expect(parsed).toMatchObject({
    comm: 'a b',
    command: 'node test',
    pid: processValues.pidMain,
    ppid: PARENT_PID,
    rssBytes: processValues.rssBytes,
    startTime: processValues.startTimeMain,
    state: 'S',
    threads: THREAD_COUNT,
    uid: processValues.uidMain,
  });
});

it('falls back to comm when cmdline is absent or empty', (): void => {
  const parser = new ProcStatLineParser();
  expect(parser.parse(
    processValues.pidMain,
    starterRow(processValues.pidMain, 'solo'),
    NO_VALUE,
    ROOT_UID,
  )?.command).toBe('solo');
  expect(parser.parse(
    processValues.pidMain,
    starterRow(processValues.pidMain, 'empty'),
    Buffer.alloc(EMPTY_BUFFER_BYTES),
    ROOT_UID,
  )?.command).toBe('empty');
});

it('rejects malformed stat rows', (): void => {
  const parser = new ProcStatLineParser();
  expect(parser.parse(
    processValues.pidMain,
    'no parentheses',
    NO_VALUE,
    ROOT_UID,
  )).toBeUndefined();
  expect(parser.parse(
    processValues.pidMain,
    '7 )broken(',
    NO_VALUE,
    ROOT_UID,
  )).toBeUndefined();
  expect(parser.parse(
    processValues.pidMain,
    '7 (short) S 1',
    NO_VALUE,
    ROOT_UID,
  )).toBeUndefined();
});

it('reads processes from a synthetic proc runtime', async (): Promise<void> => {
  await procFixtureSupport.withProc(READ_CONFIG, async (fixture): Promise<void> => {
    const reader = new ProcProcessReader(fixture.runtime, new ProcStatLineParser());
    expect(await reader.read(processValues.pidMain)).toMatchObject({
      comm: 'node',
      command: processValues.commandMain,
      pid: processValues.pidMain,
      uid: processValues.uidMain,
    });
    expect(await reader.read(processValues.pidSecond)).toMatchObject({ command: 'quiet' });
    expect(await reader.read(processValues.pidThird)).toBeUndefined();
    expect(await reader.read(processValues.pidMissing)).toBeUndefined();
  });
});

it('lists numeric proc entries concurrently', async (): Promise<void> => {
  await procFixtureSupport.withProc(LIST_CONFIG, async (fixture): Promise<void> => {
    const reader = new ProcProcessReader(fixture.runtime, new ProcStatLineParser());
    const lister = new ProcProcessLister(fixture.runtime, reader);
    const rows = await lister.list(CLAMP_CONCURRENCY);
    expect(rows.map((row): number => row.pid).sort((left, right): number => left - right)).toEqual([
      processValues.pidMain,
      processValues.pidSecond,
    ]);
    expect(await lister.list(LIST_CONCURRENCY, new AbortController().signal))
      .toHaveLength(EXPECTED_PROCESS_COUNT);
    await expect(lister.list(ABORT_CONCURRENCY, AbortSignal.abort()))
      .rejects.toMatchObject({ code: 'interrupted' });
  });
});

it('resolves signal names and user directory records', async (): Promise<void> => {
  const catalog = new SignalCatalog();
  expect(catalog.signalFor('TERM')).toBe('SIGTERM');
  expect(catalog.signalFor('NOPE')).toBeUndefined();
  await procFixtureSupport.withProc(PASSWD_CONFIG, async (fixture): Promise<void> => {
    const users = new EtcPasswdUserDirectory(fixture.runtime);
    expect(await users.nameForUid(processValues.uidMain)).toBe('marius');
    expect(await users.nameForUid(processValues.uidSecond)).toBe(String(processValues.uidSecond));
    expect(await users.uidFor(String(processValues.uidMain))).toBe(processValues.uidMain);
    expect(await users.uidFor('marius')).toBe(processValues.uidMain);
    expect(await users.nameForUid(processValues.uidMain)).toBe('marius');
    await expect(users.uidFor('missing')).rejects.toMatchObject({ code: 'invalid' });
  });
});

it('falls back when passwd is unreadable', async (): Promise<void> => {
  await procFixtureSupport.withProc({
    failPasswd: true,
    processes: [],
  }, async (fixture): Promise<void> => {
    const users = new EtcPasswdUserDirectory(fixture.runtime);
    expect(await users.nameForUid(ROOT_UID)).toBe('0');
    await expect(users.uidFor('root')).rejects.toMatchObject({ code: 'invalid' });
  });
});
