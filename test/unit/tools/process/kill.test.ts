import { expect, it } from 'vitest';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { KillHandler } from '@/tools/kill/kill-handler.js';
import { KillSignalResolver } from '@/tools/kill/resolve-kill-signal.js';
import { KillTargetValidator } from '@/tools/kill/validate-kill-target.js';
import { KillTool } from '@/tools/kill-tool.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import { NodeKillSignalSender } from '@/tools/kill/send-kill-signal.js';
import { ONE } from '@/core/support/numbers/one.js';
import { processContextSupport } from '@support/tools/process/process-context-support.js';
import { processValues } from '@support/tools/process/process-values.js';
import { TWO } from '@/core/support/numbers/two.js';

it('resolves, validates, and sends kill signals', (): void => {
  const resolver = new KillSignalResolver();
  expect(resolver.resolve(NO_VALUE)).toEqual({ name: 'TERM', signal: 'SIGTERM' });
  expect(resolver.resolve('CONT')).toEqual({ name: 'CONT', signal: 'SIGCONT' });
  expect((): unknown => resolver.resolve('BOGUS')).toThrow('Unknown signal: BOGUS.');
  const validator = new KillTargetValidator();
  validator.validate([TWO]);
  expect((): void => validator.validate([])).toThrow('Pid must be an integer of at least 2.');
  expect((): void => validator.validate([ONE])).toThrow('Pid must be an integer of at least 2.');
  expect((): void => validator.validate([(TWO + ONE) / TWO])).toThrow('Pid must be an integer of at least 2.');
  const sender = new NodeKillSignalSender(new ErrnoErrorNormalizer());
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
    await expect(handler.execute(ctx, { pids: [ONE] })).rejects.toMatchObject({ code: 'invalid' });
  });
});

it('exposes kill tool metadata and delegates execution', async (): Promise<void> => {
  const tool = new KillTool();
  expect(tool.name).toBe('kill');
  expect(tool.mutates).toBe(true);
  expect(tool.pipeable).toBe(false);
  expect(tool.description).toContain('Send a signal');
  expect(tool.schema).toMatchObject({ type: 'object' });
  await processContextSupport.withContext(async ({ ctx }): Promise<void> => {
    const result = await tool.run(ctx, { dryRun: true, pids: [processValues.pidMain] });
    expect(result.stdout.toString('utf8')).toContain(String(processValues.pidMain));
  });
});
