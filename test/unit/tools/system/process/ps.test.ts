import { expect, it } from 'vitest';
import { Digits } from '@/core/support/numbers/digits.js';
import { NO_VALUE } from '@/core/support/no-value.js';
import { scenarioSupport as processScenarioSupport } from '@support/tools/system/process/scenario-support.js';
import { values as processValues } from '@support/tools/system/process/values.js';
import { fixtureSupport as procFixtureSupport } from '@support/tools/system/process/fixture-support.js';
import { EntrySorter as PsEntrySorter } from '@/tools/system/ps/entry-sorter.js';
import { Handler as PsHandler } from '@/tools/system/ps/handler.js';
import type { Row as PsRow } from '@/tools/system/ps/row.js';
import { RowFormatter as PsRowFormatter } from '@/tools/system/ps/row-formatter.js';
import { PsTool } from '@/tools/system/ps-tool.js';
import { metadataSupport as toolMetadataSupport } from '@support/tool/metadata-support.js';

const sampleRow = (): PsRow => ({
  comm: 'node',
  command: 'node app.js',
  pid: Digits.one,
  ppid: Digits.two,
  rssBytes: Digits.three,
  startTime: Digits.one,
  state: 'S',
  threads: Digits.one,
  uid: Digits.one,
  user: 'u',
});

it('formats headers and aligned rows with optional header suppression', (): void => {
  const formatter = new PsRowFormatter();
  const row = sampleRow();
  const lines = formatter.format([row], false);
  expect(lines[Digits.zero]).toBe('   PID   PPID USER       STAT        RSS COMMAND');
  expect(lines[Digits.one]).toBe('     1      2 u          S             3 node app.js');
  expect(formatter.format([row], true)).toHaveLength(Digits.one);
});

const SORT_ROWS = [
  {
    comm: 'a',
    command: 'a',
    pid: Digits.two,
    ppid: Digits.one,
    rssBytes: processValues.rssBytesLow,
    startTime: Digits.two,
    state: 'S',
    threads: Digits.one,
    uid: Digits.one,
  },
  {
    comm: 'b',
    command: 'b',
    pid: Digits.one,
    ppid: Digits.one,
    rssBytes: processValues.rssBytes,
    startTime: Digits.one,
    state: 'S',
    threads: Digits.one,
    uid: Digits.one,
  },
];

it('sorts clones of process rows by pid, rss, and start time', (): void => {
  const sorter = new PsEntrySorter();
  expect(sorter.sort(SORT_ROWS, 'pid').map((row): number => row.pid)).toEqual([Digits.one, Digits.two]);
  expect(sorter.sort(SORT_ROWS, 'rss').map((row): number => row.pid)).toEqual([Digits.one, Digits.two]);
  expect(sorter.sort(SORT_ROWS, 'start').map((row): number => row.pid)).toEqual([Digits.one, Digits.two]);
  expect(SORT_ROWS[Digits.zero]?.pid).toBe(Digits.two);
});

it('filters, formats, and reports ps table rows', async (): Promise<void> => {
  await procFixtureSupport.withProc(
    processScenarioSupport.standardProcConfig,
    async ({ ctx, permission }): Promise<void> => {
      const handler = new PsHandler();
      const table = await handler.execute(ctx, { pids: [processValues.pidMain] });
      expect(table.metadata).toEqual({ processes: Digits.one });
      expect(table.stdout.toString('utf8')).toContain('node app.js');
      expect(permission.trusted).toEqual([['*']]);
      const empty = await handler.execute(ctx, { noHeader: true, pids: [] });
      expect(empty.stdout.toString('utf8')).toBe('');
      expect(empty.metadata).toEqual({ processes: Digits.zero });
    },
  );
});

it('filters by command and user with limit and sorting', async (): Promise<void> => {
  await procFixtureSupport.withProc(processScenarioSupport.standardProcConfig, async ({ ctx }): Promise<void> => {
    const handler = new PsHandler();
    const filtered = await handler.execute(ctx, {
      command: '^node',
      limit: Digits.one,
      noHeader: true,
      sortBy: 'rss',
      user: String(processValues.uidMain),
    });
    expect(filtered.metadata).toEqual({ processes: Digits.one });
    expect(filtered.stdout.toString('utf8')).toContain('node app.js');
    const sorted = await handler.execute(ctx, { noHeader: true, sortBy: 'start' });
    expect(sorted.metadata).toEqual({ processes: Digits.three });
    expect(sorted.stdout.toString('utf8')).toContain('node app.js');
  });
});

it('formats ps json output and rejects invalid filters', async (): Promise<void> => {
  await procFixtureSupport.withProc(processScenarioSupport.standardProcConfig, async ({ ctx }): Promise<void> => {
    const handler = new PsHandler();
    const json = await handler.execute(ctx, { format: 'json' });
    const parsed: unknown = JSON.parse(json.stdout.toString('utf8').trim());
    expect(parsed).toHaveLength(Digits.three);
    expect(Array.isArray(parsed) ? parsed[Digits.zero] : NO_VALUE).toMatchObject({
      pid: processValues.pidMain,
      user: 'marius',
    });
    expect(Array.isArray(parsed) ? parsed[Digits.two] : NO_VALUE).toMatchObject({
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
