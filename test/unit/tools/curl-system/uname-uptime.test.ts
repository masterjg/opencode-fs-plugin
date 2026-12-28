import { expect, it } from 'vitest';
import { curlSystemSupport } from '@support/tools/curl-system/curl-system-support.js';
import { NodeUnameReader } from '@/tools/uname/node-uname-reader.js';
import { NodeUptimeReader } from '@/tools/uptime/node-uptime-reader.js';
import { ONE } from '@/core/support/numbers/one.js';
import { SIXTY } from '@/core/support/numbers/sixty.js';
import { THREE } from '@/core/support/numbers/three.js';
import { TWENTY_FOUR } from '@/core/support/numbers/twenty-four.js';
import { TWO } from '@/core/support/numbers/two.js';
import { UnameHandler } from '@/tools/uname/uname-handler.js';
import type { UnameInfo } from '@/tools/uname/uname-info.js';
import type { UnameReader } from '@/tools/uname/uname-reader.js';
import { UnameTool } from '@/tools/uname-tool.js';
import { UptimeHandler } from '@/tools/uptime/uptime-handler.js';
import type { UptimeMetrics } from '@/tools/uptime/uptime-metrics.js';
import type { UptimeReader } from '@/tools/uptime/uptime-reader.js';
import { UptimeTool } from '@/tools/uptime-tool.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const MINUTE = SIXTY;
const HOUR = SIXTY * SIXTY;
const DAY = HOUR * TWENTY_FOUR;
const TWO_DAYS = TWO * DAY;
const TWO_HOURS = TWO * HOUR;
const TWO_MINUTES = TWO * MINUTE;
const UNAME: UnameInfo = {
  kernel: 'Linux',
  machine: 'x86_64',
  nodename: 'host',
  release: '6.0',
  version: '#1',
};
const LOAD: readonly number[] = [
  ONE,
  TWO,
  THREE,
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
  expect(defaults.kernel.length).toBeGreaterThan(ZERO);
});

it('reads uptime through injected sources and defaults', (): void => {
  const source = {
    loadavg: (): number[] => [...LOAD],
    uptime: (): number => HOUR,
  };
  expect(new NodeUptimeReader(source).read()).toEqual({ load: LOAD, seconds: HOUR });
  const defaults = new NodeUptimeReader().read();
  expect(defaults.load).toHaveLength(THREE);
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
    expect(output.trim().length).toBeGreaterThan(ZERO);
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
