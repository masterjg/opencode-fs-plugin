import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { curlSystemSupport } from '@support/tools/system/network/curl-system-support.js';
import { NodeUnameReader } from '@/tools/system/uname/node-uname-reader.js';
import { NodeUptimeReader } from '@/tools/system/uptime/node-uptime-reader.js';
import { TimeUnits } from '@/core/time-units.js';
import { Handler as UnameHandler } from '@/tools/system/uname/handler.js';
import type { Info as UnameInfo } from '@/tools/system/uname/info.js';
import type { Reader as UnameReader } from '@/tools/system/uname/reader.js';
import { UnameTool } from '@/tools/system/uname-tool.js';
import { Handler as UptimeHandler } from '@/tools/system/uptime/handler.js';
import type { Metrics as UptimeMetrics } from '@/tools/system/uptime/metrics.js';
import type { Reader as UptimeReader } from '@/tools/system/uptime/reader.js';
import { UptimeTool } from '@/tools/system/uptime-tool.js';

const FIRST_LOAD_AVERAGE = 1;

const SECOND_LOAD_AVERAGE = 2;

const THIRD_LOAD_AVERAGE = 3;

const LOAD_AVERAGE_COUNT = 3;

const PLURAL_UNIT_COUNT = 2;

const MINUTE = TimeUnits.secondsPerMinute;

const HOUR = TimeUnits.secondsPerHour;

const DAY = TimeUnits.secondsPerDay;

const TWO_DAYS = PLURAL_UNIT_COUNT * DAY;

const TWO_HOURS = PLURAL_UNIT_COUNT * HOUR;

const TWO_MINUTES = PLURAL_UNIT_COUNT * MINUTE;

const UNAME: UnameInfo = {
  kernel: 'Linux',
  machine: 'x86_64',
  nodename: 'host',
  release: '6.0',
  version: '#1',
};

const LOAD: readonly number[] = [
  FIRST_LOAD_AVERAGE,
  SECOND_LOAD_AVERAGE,
  THIRD_LOAD_AVERAGE,
];

const UNAME_READER: UnameReader = { read: (): UnameInfo => UNAME };

const PRETTY_CASES: readonly (readonly [number, string])[] = [
  [MINUTE, 'up 1 minute'],
  [HOUR + MINUTE, 'up 1 hour, 1 minute'],
  [DAY + HOUR + MINUTE, 'up 1 day, 1 hour, 1 minute'],
  [TWO_DAYS + TWO_HOURS + TWO_MINUTES, 'up 2 days, 2 hours, 2 minutes'],
];

it('reads OS info through injected sources and defaults', (): void => {
  const source = {
    hostname: (): string => 'host',
    machine: (): string => 'x86_64',
    release: (): string => '6.0',
    type: (): string => 'Linux',
    version: (): string => '#1',
  };
  expect(new NodeUnameReader(source).read()).toEqual(UNAME);
  const defaults = new NodeUnameReader().read();
  expect(defaults.kernel.length).toBeGreaterThan(CollectionSizes.empty);
});

it('reads uptime through injected sources and defaults', (): void => {
  const source = {
    loadavg: (): number[] => [...LOAD],
    uptime: (): number => HOUR,
  };
  expect(new NodeUptimeReader(source).read()).toEqual({ load: LOAD, seconds: HOUR });
  const defaults = new NodeUptimeReader().read();
  expect(defaults.load).toHaveLength(LOAD_AVERAGE_COUNT);
});

it('runs uname default, explicit flags, and false flags', async (): Promise<void> => {
  await curlSystemSupport.withFixture(async (fixture): Promise<void> => {
    const all = await new UnameHandler(UNAME_READER).execute(fixture.ctx, {});
    expect(curlSystemSupport.text(all)).toBe('Linux host 6.0 #1 x86_64\n');
    expect(all.metadata).toEqual({});
    const kernel = await new UnameHandler(UNAME_READER).execute(fixture.ctx, { kernel: true });
    expect(curlSystemSupport.text(kernel)).toBe('Linux\n');
    const mixed = await new UnameHandler(UNAME_READER).execute(fixture.ctx, { kernel: false, machine: true });
    expect(curlSystemSupport.text(mixed)).toBe('x86_64\n');
    expect(fixture.permission.trusted).toContainEqual(['*']);
  });
});

it('exposes uname tool metadata and runs with the default reader', async (): Promise<void> => {
  const tool = new UnameTool();
  expect(tool.name).toBe('uname');
  expect(tool.mutates).toBe(false);
  expect(tool.pipeable).toBe(false);
  expect(tool.description).toContain('system');
  expect(tool.schema).toMatchObject({ type: 'object' });
  await curlSystemSupport.withFixture(async (fixture): Promise<void> => {
    const output = await curlSystemSupport.calls(tool, fixture).text({ kernel: true });
    expect(output.trim().length).toBeGreaterThan(CollectionSizes.empty);
  });
});

it('runs uptime default, load averages, and pretty durations', async (): Promise<void> => {
  await curlSystemSupport.withFixture(async (fixture): Promise<void> => {
    const reader: UptimeReader = { read: (): UptimeMetrics => ({ load: LOAD, seconds: MINUTE }) };

    const handler = new UptimeHandler(reader);

    const plain = await handler.execute(fixture.ctx, {});
    expect(curlSystemSupport.text(plain)).toBe('60.00 seconds\n');
    expect(plain.metadata).toEqual({ load: LOAD, seconds: MINUTE });
    const loaded = await handler.execute(fixture.ctx, { loadAverage: true });
    expect(curlSystemSupport.text(loaded)).toBe('60.00 seconds load average: 1.00, 2.00, 3.00\n');
    const pretty = await handler.execute(fixture.ctx, { pretty: true });
    expect(curlSystemSupport.text(pretty)).toBe('up 1 minute\n');
    expect(fixture.permission.trusted).toContainEqual(['*']);
  });
});

it('covers plural duration branches and uptime tool defaults', async (): Promise<void> => {
  await curlSystemSupport.withFixture(async (fixture): Promise<void> => {
    await Promise.all(PRETTY_CASES.map(async ([seconds, expected]): Promise<void> => {
      const reader: UptimeReader = { read: (): UptimeMetrics => ({ load: LOAD, seconds }) };

      const result = await new UptimeHandler(reader).execute(fixture.ctx, { pretty: true });
      expect(curlSystemSupport.text(result)).toBe(`${expected}\n`);
    }));
    const tool = new UptimeTool();
    expect(tool.description).toContain('uptime');
    expect(tool.mutates).toBe(false);
    expect(tool.name).toBe('uptime');
    expect(tool.pipeable).toBe(false);
    expect(tool.schema).toMatchObject({ type: 'object' });
    const run = await curlSystemSupport.calls(tool, fixture).invoke({ loadAverage: true, pretty: true });
    expect(curlSystemSupport.text(run)).toMatch(/^up .*load average: /u);
  });
});
