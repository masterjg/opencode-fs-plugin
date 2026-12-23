import {
  describe,
  it,
  vi,
} from 'vitest';
import { CASES } from './command-relay-support-success-cases.js';
import { eachSequential } from '../../src/core/sequential.js';
import { resetRelayState } from './command-relay-support-success-state.js';
import { runCase } from './command-relay-support-success-fixtures.js';

vi.mock('procage', async (): Promise<Record<string, unknown>> => {
  const mock = await import('./command-mock-procage.js');
  return mock.procageMock('success');
});

describe('command proxy success', (): void => {
  it('covers the proxy success table', async (): Promise<void> => {
    await eachSequential(CASES, async (entry): Promise<void> => {
      resetRelayState();
      await runCase(entry);
    });
  });
});
