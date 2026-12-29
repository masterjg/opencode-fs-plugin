import type * as Procage from 'procage';
import { expect, it } from 'vitest';
import { AssertNotAborted } from '@/tools/system/command/guards/assert-not-aborted.js';
import { DecideNetwork } from '@/tools/system/command/approval/decide-network.js';
import { IsAborted } from '@/tools/system/command/guards/is-aborted.js';

const FLOW_PORT = 0;

const FLOW_RUN_NUMBER = 0;

const flow: Procage.Flow = {
  host: 'example.test',
  port: FLOW_PORT,
  protocol: 'http',
  run: FLOW_RUN_NUMBER,
};

it('reports abort state and asserts non-aborted signals', (): void => {
  const detector = new IsAborted();

  const asserter = new AssertNotAborted(detector);

  const controller = new AbortController();
  expect(detector.isAborted(controller.signal)).toBe(false);
  expect((): void => {
    asserter.check(controller.signal);
  }).not.toThrow();
  controller.abort();
  expect(detector.isAborted(controller.signal)).toBe(true);
  expect((): void => {
    asserter.check(controller.signal);
  }).toThrow('exec interrupted.');
});

it('decides proxied flows from permission assertion results', async (): Promise<void> => {
  const seen: string[] = [];

  const decide = new DecideNetwork().create(async (resource: string): Promise<void> => {
    await Promise.resolve();
    seen.push(resource);
  });
  expect(await decide(flow)).toBe(true);
  expect(seen).toEqual(['example.test']);
});

it('denies proxied flows when the assertion fails', async (): Promise<void> => {
  const denied = new DecideNetwork().create(async (): Promise<void> => {
    await Promise.resolve();
    throw new Error('denied');
  });
  expect(await denied(flow)).toBe(false);
});
