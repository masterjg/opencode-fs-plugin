import { expect, it } from 'vitest';
import { Digits } from '@/core/support/numbers/digits.js';
import { GapReason as ProxyGapReason } from '@/tools/system/command/proxy/gap-reason.js';

class GapError extends Error {
  public readonly gaps: unknown;

  public constructor(message: string = 'gap', gaps: unknown = [{ construct: 'net-proxy' }]) {
    super(message);
    this.gaps = gaps;
  }
}

const gapApi = (gapErrorClass: unknown): unknown => ({ capabilityGapError: gapErrorClass });

const notError = (): object => ({ gaps: [] });

it('rejects invalid capability gap inputs', (): void => {
  const detector = new ProxyGapReason();
  const api = gapApi(GapError);
  expect(detector.reason(new GapError(), null)).toBeUndefined();
  expect(detector.reason(new GapError(), 'bad')).toBeUndefined();
  expect(detector.reason(new GapError(), {})).toBeUndefined();
  expect(detector.reason(new GapError(), gapApi(Digits.one))).toBeUndefined();
  expect(detector.reason(new Error('plain'), api)).toBeUndefined();
  expect(detector.reason(notError(), gapApi(Object))).toBeUndefined();
  expect(detector.reason(new GapError('bad', 'bad'), api)).toBeUndefined();
  expect(detector.reason(new Error('no gaps'), gapApi(Error))).toBeUndefined();
});

it('requires a net-proxy construct entry', (): void => {
  const detector = new ProxyGapReason();
  const api = gapApi(GapError);
  expect(detector.reason(new GapError('x', []), api)).toBeUndefined();
  expect(detector.reason(new GapError('x', [
    null,
    'a',
    {},
    { construct: 'other' },
  ]), api)).toBeUndefined();
});

it('returns trimmed proxy gap messages with a fallback', (): void => {
  const detector = new ProxyGapReason();
  const api = gapApi(GapError);
  expect(detector.reason(new GapError('  gap message  '), api)).toBe('gap message');
  expect(detector.reason(new GapError('   '), api)).toBe(
    "procage's egress proxy is unavailable on this host",
  );
});
