import {
  errorOf,
  numberOf as num,
  stringOf as str,
} from '../values.js';
import {
  type Handler,
  stateOf,
  type SuiteFixture,
} from './archive-security-support-suite-model.js';
import { noRequest, requested } from './archive-security-support-assert.js';
import { expect } from 'vitest';
import type { GatedRun } from '../gated.js';
import { resolveValue } from './archive-security-support-suite-resolve.js';

const resultOf = (fx: SuiteFixture): GatedRun => {
  const state = stateOf(fx);
  const result: GatedRun | undefined = state.result;
  if (typeof result === 'undefined') {
    throw new TypeError('assertion requires a tool result');
  }
  return { ...result };
};

const stdoutOf = (fx: SuiteFixture): string => {
  const { result } = resultOf(fx);
  return result?.stdout.toString() ?? '';
};

export const expectNoRequest: Handler = (fx, [res]) => noRequest(resultOf(fx), str(res));
export const expectRequested: Handler = (fx, [arg, res]) => expect(requested(resultOf(fx), str(arg)))
  .toContain(str(resolveValue(fx, res)));
export const expectStdout: Handler = (fx, [tgt]) => expect(stdoutOf(fx)).toContain(str(tgt));
export const expectStdoutMissing: Handler = (fx, [tgt]) => expect(stdoutOf(fx)).not.toContain(str(tgt));
export const expectStdoutEqual: Handler = (fx, [tgt]) => expect(stdoutOf(fx)).toBe(str(tgt));
export const expectExit: Handler = (fx, [ct]) => expect(resultOf(fx).result?.exitCode).toBe(num(ct));
export const expectMembers: Handler = (fx, [val]) => expect(resultOf(fx).result?.metadata.members).toEqual(val);
export const expectMembersCount: Handler = (fx, [val]) => expect(resultOf(fx).result?.metadata)
  .toMatchObject({ members: num(val) });
export const expectChunks: Handler = (fx, [val]) => expect(resultOf(fx).result?.metadata.chunks).toBe(num(val));
export const expectErrorText: Handler = (fx, [tgt]) => expect(errorOf(resultOf(fx).error).message).toBe(str(tgt));
