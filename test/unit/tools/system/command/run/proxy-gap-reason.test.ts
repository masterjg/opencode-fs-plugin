import { expect, it } from 'vitest';
import { GapReason as ProxyGapReason } from '@/tools/system/command/proxy/gap-reason.js';

/**
 * Represents the gap error component.
 */
class GapError extends Error {
  public readonly gaps: unknown;

  /**
   * Creates the gap error instance.
   *
   * @param message The message input.
   * @param gaps The gaps input.
   */
  public constructor(message: string = 'gap', gaps: unknown = [{ construct: 'net-proxy' }]) {
    super(message);
    this.gaps = gaps;
  }
}

const INVALID_API_VALUE = 1;

/**
 * Handles the gap api operation.
 *
 * @param gapErrorClass The gap error class input.
 * @returns The resulting value.
 */
const gapApi = (gapErrorClass: unknown): unknown => ({ capabilityGapError: gapErrorClass });

/**
 * Handles the not error operation.
 *
 * @returns The resulting value.
 */
const notError = (): object => ({ gaps: [] });

const detector = new ProxyGapReason();

const api = gapApi(GapError);

it('rejects invalid capability gap inputs', (): void => {
  expect(detector.reason(new GapError(), null)).toBeUndefined();
  expect(detector.reason(new GapError(), 'bad')).toBeUndefined();
  expect(detector.reason(new GapError(), {})).toBeUndefined();
  expect(detector.reason(new GapError(), gapApi(INVALID_API_VALUE))).toBeUndefined();
  expect(detector.reason(new Error('plain'), api)).toBeUndefined();
  expect(detector.reason(notError(), gapApi(Object))).toBeUndefined();
  expect(detector.reason(new GapError('bad', 'bad'), api)).toBeUndefined();
  expect(detector.reason(new Error('no gaps'), gapApi(Error))).toBeUndefined();
});

it('requires a net-proxy construct entry', (): void => {
  expect(detector.reason(new GapError('x', []), api)).toBeUndefined();
  expect(detector.reason(new GapError('x', [
    null,
    'a',
    {},
    { construct: 'other' },
  ]), api)).toBeUndefined();
});

it('returns trimmed proxy gap messages with a fallback', (): void => {
  expect(detector.reason(new GapError('  gap message  '), api)).toBe('gap message');
  expect(detector.reason(new GapError('   '), api)).toBe(
    "procage's egress proxy is unavailable on this host",
  );
});
