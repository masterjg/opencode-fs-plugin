import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { invocationSupport } from '@support/execution/invocation-support.js';
import { TimeUnits } from '@/core/support/time-units.js';

const INVALID_INPUT_VALUE = 1;
const JOB_WAIT_TIMEOUT_MS = TimeUnits.millisecondsPerSecond;

it('renders validation failures without invoking tools', async (): Promise<void> => {
  await invocationSupport.invokeFixture((fixture, result): void => {
    expect(result.content).toContain('Invalid demo input');
    expect(result.metadata).toMatchObject({
      blocked: false,
      code: 'invalid',
      ok: false,
    });
    expect(fixture.calls).toEqual([]);
    expect(fixture.gateActions).toEqual([]);
  }, { input: { value: INVALID_INPUT_VALUE } });
});

it('authorizes and executes valid foreground tool calls', async (): Promise<void> => {
  await invocationSupport.invokeFixture((fixture, result): void => {
    expect(result.content).toBe('hello');
    expect(result.metadata).toMatchObject({
      echoed: true,
      ok: true,
    });
    expect(fixture.gateActions).toEqual(['fs_demo']);
    expect(fixture.gateCalls).toEqual([{
      agent: 'agent',
      id: 'call',
      messageID: 'message',
      sessionID: 'session',
    }]);
    expect(fixture.calls).toEqual([{
      input: { value: 'hello' },
      tmpdir: fixture.runtime.tmpdir(),
    }]);
  }, { input: { value: 'hello' } });
});

it('renders blocked errors for outside-path failures', async (): Promise<void> => {
  await invocationSupport.invokeFixture((fixture, result): void => {
    expect(result.content).toBe('BLOCKED: outside failure');
    expect(result.metadata).toMatchObject({
      blocked: true,
      code: 'outside',
      ok: false,
    });
    expect(fixture.gateActions).toEqual(['fs_demo']);
  }, {
    input: { value: 'x' },
    tool: 'outsideTool',
  });
});

it('starts and completes background tool invocations', async (): Promise<void> => {
  await invocationSupport.invokeFixture(async (fixture, result): Promise<void> => {
    expect(result.metadata).toMatchObject({
      background: true,
      ok: true,
    });
    const jobId: unknown = result.metadata.jobId;
    if (typeof jobId !== 'string') {
      throw new Error('missing job id');
    }
    const waited = await fixture.jobs.wait(
      jobId,
      JOB_WAIT_TIMEOUT_MS,
      'session',
    );
    expect(waited.status.state).toBe('completed');
    expect(waited.result?.content).toBe('bg');
    expect(fixture.calls).toHaveLength(CollectionSizes.single);
    expect(fixture.gateActions).toEqual(['fs_demo']);
  }, {
    input: {
      background: true,
      value: 'bg',
    },
  });
});

it('renders errors raised while starting background jobs', async (): Promise<void> => {
  await invocationSupport.invokeFixture((fixture, result): void => {
    expect(result.metadata).toMatchObject({
      blocked: false,
      code: 'invalid',
      ok: false,
    });
    expect(result.content).toContain('ERROR:');
    expect(fixture.calls).toEqual([]);
  }, {
    input: {
      background: true,
      value: 'bg',
    },
    sessionID: '',
  });
});
