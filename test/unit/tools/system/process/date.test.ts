import { expect, it } from 'vitest';
import { curlSystemSupport } from '@support/tools/system/network/curl-system-support.js';
import { TextFormatter as DateTextFormatter } from '@/tools/system/date/text-formatter.js';
import { DateTool } from '@/tools/system/date-tool.js';
import { Digits } from '@/core/support/numbers/digits.js';

const OFFSET_EAST = -330;
const OFFSET_WEST = 120;
const NOW_MS = 1_577_934_245_000;
const LOCAL_ISO_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}\n$/u;

it('exposes the date tool specification', (): void => {
  const tool = new DateTool();
  expect(tool.name).toBe('date');
  expect(tool.mutates).toBe(false);
  expect(tool.pipeable).toBe(false);
  expect(tool.description).toContain('date');
  expect(tool.schema).toMatchObject({ type: 'object' });
});

it('formats UTC, Unix, RFC, date, and default current values', async (): Promise<void> => {
  await curlSystemSupport.withFixture(async (fixture): Promise<void> => {
    const iso = await curlSystemSupport.invoke(
      new DateTool(),
      fixture,
      { utc: true, value: '@0' },
    );
    expect(curlSystemSupport.text(iso)).toBe('1970-01-01T00:00:00.000Z\n');
    expect(iso.metadata).toEqual({ epoch: Digits.zero });
    const unix = await curlSystemSupport.invoke(
      new DateTool(),
      fixture,
      { format: 'unix', value: '@0' },
    );
    expect(curlSystemSupport.text(unix)).toBe('0\n');
    const rfc = await curlSystemSupport.invoke(
      new DateTool(),
      fixture,
      { format: 'rfc', value: '@0' },
    );
    expect(curlSystemSupport.text(rfc)).toBe('Thu, 01 Jan 1970 00:00:00 GMT\n');
    const dateText = await curlSystemSupport.invoke(new DateTool(), fixture, {
      format: 'date',
      utc: true,
      value: '@0',
    });
    expect(curlSystemSupport.text(dateText)).toBe('Thu, 01 Jan 1970 00:00:00 GMT\n');
    expect(fixture.permission.trusted).toContainEqual(['*']);
  }, { now: NOW_MS });
});

it('formats local values, uses the runtime clock, and rejects invalid dates', async (): Promise<void> => {
  await curlSystemSupport.withFixture(async (fixture): Promise<void> => {
    const current = await curlSystemSupport.invoke(
      new DateTool(),
      fixture,
      {},
    );
    expect(curlSystemSupport.text(current)).toMatch(LOCAL_ISO_PATTERN);
    expect(current.metadata).toEqual({ epoch: NOW_MS });
    const localDate = await curlSystemSupport.invoke(new DateTool(), fixture, {
      format: 'date',
      utc: false,
      value: '2020-01-02T12:00:00Z',
    });
    expect(curlSystemSupport.text(localDate)).toContain('2020');
    const localIso = await curlSystemSupport.invoke(new DateTool(), fixture, {
      value: '2020-01-02T12:00:00Z',
    });
    expect(curlSystemSupport.text(localIso)).toMatch(LOCAL_ISO_PATTERN);
    await expect(curlSystemSupport.invoke(
      new DateTool(),
      fixture,
      { value: 'not-a-date' },
    ))
      .rejects.toMatchObject({ code: 'invalid' });
  }, { now: NOW_MS });
});

it('formats east and west timezone offsets with injected providers', (): void => {
  const date = new Date('2020-01-02T12:00:00Z');
  const east = new DateTextFormatter((): number => OFFSET_EAST);
  const west = new DateTextFormatter((): number => OFFSET_WEST);
  expect(east.format(date, { format: 'iso', utc: false }))
    .toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+05:30\n$/u);
  expect(west.format(date, { format: 'iso', utc: false }))
    .toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}-02:00\n$/u);
  expect(west.format(date, { format: 'iso', utc: true })).toBe('2020-01-02T12:00:00.000Z\n');
  expect(west.format(date, { format: 'date', utc: true })).toBe('Thu, 02 Jan 2020 12:00:00 GMT\n');
  expect(west.format(date, { format: 'rfc', utc: false })).toBe('Thu, 02 Jan 2020 12:00:00 GMT\n');
  expect(west.format(date, { format: 'unix', utc: false })).toBe('1577966400\n');
});
