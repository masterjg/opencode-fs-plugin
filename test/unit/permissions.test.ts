import {
  describe,
  expect,
  it,
} from 'vitest';
import {
  GATE_CASES,
  type GateCase,
  type GateExpectations,
  type GateHarness,
  type RequestExpectation,
} from './permissions-cases.js';
import {
  type PermissionAssertInput,
  type PermissionContext,
  PermissionGate,
} from '../../src/core/permissions.js';
import { makeSandbox } from '../helpers.js';
import { NO_VALUE } from '../../src/core/absent.js';
import type { Sandbox } from '../../src/core/sandbox.js';

const GATE_CONTEXT: PermissionContext = {
  agent: 'a',
  id: 'i',
  messageID: 'm',
  sessionID: 's',
};

const makeGate = async (action: string): Promise<GateHarness> => {
  const { sb }: { sb: Sandbox } = await makeSandbox('fs-plugin-gate-');
  const requests: PermissionAssertInput[] = [];
  const gate: PermissionGate = new PermissionGate(
    GATE_CONTEXT,
    action,
    sb.resource.bind(sb),
    async (request: PermissionAssertInput): Promise<void> => {
      await Promise.resolve();
      requests.push(request);
    },
  );
  return {
    gate,
    requests,
    sb,
  };
};

const expectRequests = (requests: readonly PermissionAssertInput[], expected: GateExpectations): void => {
  expected.forEach((item: RequestExpectation | undefined, index: number): void => {
    if (item !== NO_VALUE) {
      expect(requests[index]).toMatchObject(item);
    }
  });
};

const runGateCase = async (item: GateCase): Promise<void> => {
  const harness: GateHarness = await makeGate(item.action);
  const expected: GateExpectations = await item.run(harness);
  if (item.exactCount ?? false) {
    expect(harness.requests).toHaveLength(expected.length);
  }
  expectRequests(harness.requests, expected);
};

describe('PermissionGate', (): void => {
  GATE_CASES.forEach((item: GateCase): void => {
    it(item.name, async (): Promise<void> => await runGateCase(item));
  });
});
