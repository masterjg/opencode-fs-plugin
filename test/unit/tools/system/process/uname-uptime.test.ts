import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { curlSystemSupport } from '@support/tools/system/network/curl-system-support.js';
import { NodeUnameReader } from '@/tools/system/uname/node-uname-reader.js';
import { NodeUptimeReader } from '@/tools/system/uptime/node-uptime-reader.js';
import { Handler as UnameHandler } from '@/tools/system/uname/handler.js';
import { UnameTool } from '@/tools/system/uname-tool.js';
import { unameUptimeFixtures } from '@support/tools/system/process/uname-uptime-fixtures.js';
import { Handler as UptimeHandler } from '@/tools/system/uptime/handler.js';
import type { Metrics as UptimeMetrics } from '@/tools/system/uptime/metrics.js';
import type { Reader as UptimeReader } from '@/tools/system/uptime/reader.js';
import { UptimeTool } from '@/tools/system/uptime-tool.js';

it('reads OS info through injected sources and defaults', (): void => {
  const source = {
    /**
     * Handles the hostname operation.
     *
     * @returns The resulting value.
     */
    hostname: (): string => 'host',

    /**
     * Handles the machine operation.
     *
     * @returns The resulting value.
     */
    machine: (): string => 'x86_64',

    /**
     * Handles the release operation.
     *
     * @returns The resulting value.
     */
    release: (): string => '6.0',

    /**
     * Handles the type operation.
     *
     * @returns The resulting value.
     */
    type: (): string => 'Linux',

    /**
     * Handles the version operation.
     *
     * @returns The resulting value.
     */
    version: (): string => '#1',
  };
  expect(new NodeUnameReader(source).read()).toEqual(unameUptimeFixtures.uname);
  const defaults = new NodeUnameReader().read();
  expect(defaults.kernel.length).toBeGreaterThan(CollectionSizes.empty);
});

it('reads uptime through injected sources and defaults', (): void => {
  const source = {
    /**
     * Handles the loadavg operation.
     *
     * @returns The resulting value.
     */
    loadavg: (): number[] => [...unameUptimeFixtures.load],

    /**
     * Handles the uptime operation.
     *
     * @returns The resulting value.
     */
    uptime: (): number => unameUptimeFixtures.hour,
  };
  expect(new NodeUptimeReader(source).read()).toEqual({
    load: unameUptimeFixtures.load,
    seconds: unameUptimeFixtures.hour,
  });
  const defaults = new NodeUptimeReader().read();
  expect(defaults.load).toHaveLength(unameUptimeFixtures.loadAverageCount);
});

it('runs uname default, explicit flags, and false flags', async (): Promise<void> => {
  await curlSystemSupport.withFixture(async (fixture): Promise<void> => {
    const all = await new UnameHandler(unameUptimeFixtures.unameReader).execute(fixture.ctx, {});
    expect(curlSystemSupport.text(all)).toBe('Linux host 6.0 #1 x86_64\n');
    expect(all.metadata).toEqual({});
    const kernel = await new UnameHandler(unameUptimeFixtures.unameReader)
      .execute(fixture.ctx, { kernel: true });
    expect(curlSystemSupport.text(kernel)).toBe('Linux\n');
    const mixed = await new UnameHandler(unameUptimeFixtures.unameReader)
      .execute(fixture.ctx, { kernel: false, machine: true });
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
    const reader: UptimeReader = {
      /**
       * Implements the configured callback.
       *
       * @returns The resulting value.
       */
      read: (): UptimeMetrics => ({
        load: unameUptimeFixtures.load,
        seconds: unameUptimeFixtures.minute,
      }),
    };
    const handler = new UptimeHandler(reader);
    const plain = await handler.execute(fixture.ctx, {});
    expect(curlSystemSupport.text(plain)).toBe('60.00 seconds\n');
    expect(plain.metadata).toEqual({
      load: unameUptimeFixtures.load,
      seconds: unameUptimeFixtures.minute,
    });
    const loaded = await handler.execute(fixture.ctx, { loadAverage: true });
    expect(curlSystemSupport.text(loaded)).toBe('60.00 seconds load average: 1.00, 2.00, 3.00\n');
    const pretty = await handler.execute(fixture.ctx, { pretty: true });
    expect(curlSystemSupport.text(pretty)).toBe('up 1 minute\n');
    expect(fixture.permission.trusted).toContainEqual(['*']);
  });
});

it('covers plural duration branches and uptime tool defaults', async (): Promise<void> => {
  await curlSystemSupport.withFixture(async (fixture): Promise<void> => {
    await Promise.all(unameUptimeFixtures.prettyCases.map(
      async ([seconds, expected]): Promise<void> => {
        const handler = new UptimeHandler({
          /**
           * Implements the configured callback.
           *
           * @returns The resulting value.
           */
          read: (): UptimeMetrics => ({ load: unameUptimeFixtures.load, seconds }),
        });
        const result = await handler.execute(fixture.ctx, { pretty: true });
        expect(curlSystemSupport.text(result)).toBe(`${expected}\n`);
      },
    ));
    const tool = new UptimeTool();
    expect(tool.description).toContain('uptime');
    expect(tool.mutates).toBe(false);
    expect(tool.name).toBe('uptime');
    expect(tool.pipeable).toBe(false);
    expect(tool.schema).toMatchObject({ type: 'object' });
    const run = await curlSystemSupport.calls(tool, fixture).invoke({
      loadAverage: true,
      pretty: true,
    });
    expect(curlSystemSupport.text(run)).toMatch(/^up .*load average: /u);
  });
});
