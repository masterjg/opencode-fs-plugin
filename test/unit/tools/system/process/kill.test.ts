import { expect, it } from 'vitest';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { Handler as KillHandler } from '@/tools/system/kill/handler.js';
import { SignalResolver as KillSignalResolver } from '@/tools/system/kill/signal-resolver.js';
import { TargetValidator as KillTargetValidator } from '@/tools/system/kill/target-validator.js';
import { KillTool } from '@/tools/system/kill-tool.js';
import { NO_VALUE } from '@/core/support/no-value.js';
import { NodeSignalSender } from '@/core/process/node-signal-sender.js';
import { contextSupport as processContextSupport } from '@support/tools/system/process/context-support.js';
import { values as processValues } from '@support/tools/system/process/values.js';
import { metadataSupport as toolMetadataSupport } from '@support/tool/metadata-support.js';

const BELOW_MINIMUM_PID = 1;
const MINIMUM_PID = 2;
const NON_INTEGER_PID = 1.5;

it('resolves, validates, and sends kill signals', (): void => {
  const resolver = new KillSignalResolver();
  expect(resolver.resolve(NO_VALUE)).toEqual({ name: 'TERM', signal: 'SIGTERM' });
  expect(resolver.resolve('CONT')).toEqual({ name: 'CONT', signal: 'SIGCONT' });
  expect((): unknown => resolver.resolve('BOGUS')).toThrow('Unknown signal: BOGUS.');
  const validator = new KillTargetValidator();
  validator.validate([MINIMUM_PID]);
  expect((): void => validator.validate([])).toThrow('Pid must be an integer of at least 2.');
  expect((): void => validator.validate([BELOW_MINIMUM_PID])).toThrow('Pid must be an integer of at least 2.');
  expect((): void => validator.validate([NON_INTEGER_PID]))
    .toThrow('Pid must be an integer of at least 2.');
  const sender = new NodeSignalSender(new ErrnoErrorNormalizer());
  sender.send(process.pid, 'SIGCONT');
  expect((): void => sender.send(processValues.pidMissing, 'SIGTERM')).toThrow();
});

it('reports dry-run kill results', async (): Promise<void> => {
  await processContextSupport.withContext(async ({ ctx, permission }): Promise<void> => {
    const handler = new KillHandler();
    const dry = await handler.execute(ctx, {
      dryRun: true,
      pids: [processValues.pidMain, processValues.pidSecond],
      signal: 'HUP',
    });
    expect(dry.metadata).toEqual({
      dryRun: true,
      signal: 'HUP',
      signalled: [processValues.pidMain, processValues.pidSecond],
    });
    expect(dry.stdout.toString('utf8')).toBe(
      `would signal ${String(processValues.pidMain)} (HUP)\nwould signal ${String(processValues.pidSecond)} (HUP)\n`,
    );
    expect(permission.trusted).toEqual([[String(processValues.pidMain), String(processValues.pidSecond)]]);
    const defaultSignal = await handler.execute(ctx, { dryRun: true, pids: [processValues.pidMain] });
    expect(defaultSignal.metadata).toMatchObject({ signal: 'TERM' });
  });
});

it('sends signals and maps failures in the kill handler', async (): Promise<void> => {
  await processContextSupport.withContext(async ({ ctx }): Promise<void> => {
    const handler = new KillHandler();
    const sent = await handler.execute(ctx, { pids: [process.pid], signal: 'CONT' });
    expect(sent.stdout.toString('utf8')).toBe('');
    expect(sent.metadata).toEqual({
      dryRun: false,
      signal: 'CONT',
      signalled: [process.pid],
    });
    await expect(handler.execute(ctx, {
      pids: [processValues.pidMissing],
      signal: 'TERM',
    })).rejects.toMatchObject({ code: 'not-found' });
    await expect(handler.execute(ctx, { pids: [BELOW_MINIMUM_PID] })).rejects.toMatchObject({ code: 'invalid' });
  });
});

it('exposes kill tool metadata and delegates execution', async (): Promise<void> => {
  const tool = new KillTool();
  toolMetadataSupport.assert(
    tool,
    'kill',
    true,
    false,
    'Send a signal',
  );
  await processContextSupport.withContext(async ({ ctx }): Promise<void> => {
    const outcome = await tool.run(
      ctx,
      { dryRun: true, pids: [processValues.pidMain] },
      {},
    );
    expect(outcome.stdout.toString('utf8')).toContain(String(processValues.pidMain));
  });
});
