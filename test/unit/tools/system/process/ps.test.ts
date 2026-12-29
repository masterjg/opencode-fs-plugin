import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { NO_VALUE } from '@/core/support/no-value.js';
import { scenarioSupport as processScenarioSupport } from '@support/tools/system/process/scenario-support.js';
import { values as processValues } from '@support/tools/system/process/values.js';
import { fixtureSupport as procFixtureSupport } from '@support/tools/system/process/fixture-support.js';
import { EntrySorter as PsEntrySorter } from '@/tools/system/ps/entry-sorter.js';
import { Handler as PsHandler } from '@/tools/system/ps/handler.js';
import type { Row as PsRow } from '@/tools/system/ps/row.js';
import { RowFormatter as PsRowFormatter } from '@/tools/system/ps/row-formatter.js';
import { PsTool } from '@/tools/system/ps-tool.js';
import { SequenceIndexes } from '@/core/support/sequence-indexes.js';
import { metadataSupport as toolMetadataSupport } from '@support/tool/metadata-support.js';

const PROCESS_LIMIT = 1;
const PROCESS_THREAD_COUNT = 1;
const PROCESS_UID = 1;
const ROOT_PARENT_PID = 1;
const SAMPLE_PID = 1;
const SAMPLE_PPID = 2;
const SAMPLE_RSS_BYTE_COUNT = 3;
const SAMPLE_START_TIME = 1;
const SORTED_FIRST_PID = 1;
const SORTED_SECOND_PID = 2;
const SORT_START_EARLIER = 1;
const SORT_START_LATER = 2;
const THIRD_PROCESS_INDEX = 2;
const THREE_PROCESS_COUNT = 3;

const sampleRow = (): PsRow => ({
  comm: 'node',
  command: 'node app.js',
  pid: SAMPLE_PID,
  ppid: SAMPLE_PPID,
  rssBytes: SAMPLE_RSS_BYTE_COUNT,
  startTime: SAMPLE_START_TIME,
  state: 'S',
  threads: PROCESS_THREAD_COUNT,
  uid: PROCESS_UID,
  user: 'u',
});

it('formats headers and aligned rows with optional header suppression', (): void => {
  const formatter = new PsRowFormatter();
  const row = sampleRow();
  const lines = formatter.format([row], false);
  expect(lines[SequenceIndexes.first]).toBe('   PID   PPID USER       STAT        RSS COMMAND');
  expect(lines[SequenceIndexes.next]).toBe('     1      2 u          S             3 node app.js');
  expect(formatter.format([row], true)).toHaveLength(CollectionSizes.single);
});

const SORT_ROWS = [
  {
    comm: 'a',
    command: 'a',
    pid: SORTED_SECOND_PID,
    ppid: ROOT_PARENT_PID,
    rssBytes: processValues.rssBytesLow,
    startTime: SORT_START_LATER,
    state: 'S',
    threads: PROCESS_THREAD_COUNT,
    uid: PROCESS_UID,
  },
  {
    comm: 'b',
    command: 'b',
    pid: SORTED_FIRST_PID,
    ppid: ROOT_PARENT_PID,
    rssBytes: processValues.rssBytes,
    startTime: SORT_START_EARLIER,
    state: 'S',
    threads: PROCESS_THREAD_COUNT,
    uid: PROCESS_UID,
  },
];

it('sorts clones of process rows by pid, rss, and start time', (): void => {
  const sorter = new PsEntrySorter();
  expect(sorter.sort(SORT_ROWS, 'pid').map((row): number => row.pid)).toEqual([SORTED_FIRST_PID, SORTED_SECOND_PID]);
  expect(sorter.sort(SORT_ROWS, 'rss').map((row): number => row.pid)).toEqual([SORTED_FIRST_PID, SORTED_SECOND_PID]);
  expect(sorter.sort(SORT_ROWS, 'start').map((row): number => row.pid)).toEqual([SORTED_FIRST_PID, SORTED_SECOND_PID]);
  expect(SORT_ROWS[SequenceIndexes.first]?.pid).toBe(SORTED_SECOND_PID);
});

it('filters, formats, and reports ps table rows', async (): Promise<void> => {
  await procFixtureSupport.withProc(
    processScenarioSupport.standardProcConfig,
    async ({ ctx, permission }): Promise<void> => {
      const handler = new PsHandler();
      const table = await handler.execute(ctx, { pids: [processValues.pidMain] });
      expect(table.metadata).toEqual({ processes: CollectionSizes.single });
      expect(table.stdout.toString('utf8')).toContain('node app.js');
      expect(permission.trusted).toEqual([['*']]);
      const empty = await handler.execute(ctx, { noHeader: true, pids: [] });
      expect(empty.stdout.toString('utf8')).toBe('');
      expect(empty.metadata).toEqual({ processes: CollectionSizes.empty });
    },
  );
});

it('filters by command and user with limit and sorting', async (): Promise<void> => {
  await procFixtureSupport.withProc(processScenarioSupport.standardProcConfig, async ({ ctx }): Promise<void> => {
    const handler = new PsHandler();
    const filtered = await handler.execute(ctx, {
      command: '^node',
      limit: PROCESS_LIMIT,
      noHeader: true,
      sortBy: 'rss',
      user: String(processValues.uidMain),
    });
    expect(filtered.metadata).toEqual({ processes: CollectionSizes.single });
    expect(filtered.stdout.toString('utf8')).toContain('node app.js');
    const sorted = await handler.execute(ctx, { noHeader: true, sortBy: 'start' });
    expect(sorted.metadata).toEqual({ processes: THREE_PROCESS_COUNT });
    expect(sorted.stdout.toString('utf8')).toContain('node app.js');
  });
});

it('formats ps json output and rejects invalid filters', async (): Promise<void> => {
  await procFixtureSupport.withProc(processScenarioSupport.standardProcConfig, async ({ ctx }): Promise<void> => {
    const handler = new PsHandler();
    const json = await handler.execute(ctx, { format: 'json' });
    const parsed: unknown = JSON.parse(json.stdout.toString('utf8').trim());
    expect(parsed).toHaveLength(THREE_PROCESS_COUNT);
    expect(Array.isArray(parsed) ? parsed[SequenceIndexes.first] : NO_VALUE).toMatchObject({
      pid: processValues.pidMain,
      user: 'marius',
    });
    expect(Array.isArray(parsed) ? parsed[THIRD_PROCESS_INDEX] : NO_VALUE).toMatchObject({
      command: processValues.commandThird,
    });
    await expect(handler.execute(ctx, { command: '[' })).rejects.toMatchObject({ code: 'invalid' });
    await expect(handler.execute(ctx, { user: 'nobody-missing' }))
      .rejects.toMatchObject({ code: 'invalid' });
  });
});

it('exposes ps tool metadata and delegates execution', async (): Promise<void> => {
  const tool = new PsTool();
  toolMetadataSupport.assert(
    tool,
    'ps',
    false,
    false,
    '/proc',
  );
  await procFixtureSupport.withProc(
    processScenarioSupport.standardProcConfig,
    async ({ ctx: runContext }): Promise<void> => {
      const listing = await tool.run(
        runContext,
        { noHeader: true, pids: [processValues.pidMain] },
        {},
      );
      expect(listing.stdout.toString('utf8')).toContain('node app.js');
    },
  );
});
