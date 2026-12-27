import { expect, it } from 'vitest';
import { ONE } from '@/core/support/numbers/one.js';
import { PgrepHandler } from '@/tools/pgrep/pgrep-handler.js';
import { PgrepTool } from '@/tools/pgrep-tool.js';
import { processScenarioSupport } from '@support/tools/process/process-scenario-support.js';
import { processValues } from '@support/tools/process/process-values.js';
import { procFixtureSupport } from '@support/tools/process/proc-fixture-support.js';
import { THREE } from '@/core/support/numbers/three.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const pgrepLine = (pid: number): string => `${String(pid)}\n`;

it('matches by name and full command line', async (): Promise<void> => {
  await procFixtureSupport.withProc(processScenarioSupport.standardProcConfig, async ({ ctx }): Promise<void> => {
    const handler = new PgrepHandler();
    const matches = await handler.execute(ctx, { pattern: 'node' });
    expect(matches.metadata).toEqual({ matched: ONE });
    expect(matches.stdout.toString('utf8')).toBe(pgrepLine(processValues.pidMain));
    const full = await handler.execute(ctx, { full: true, pattern: 'sleep 60' });
    expect(full.stdout.toString('utf8')).toBe(pgrepLine(processValues.pidSecond));
    const insensitive = await handler.execute(ctx, {
      full: true,
      ignoreCase: true,
      pattern: 'SLEEP 60',
    });
    expect(insensitive.metadata).toEqual({ matched: ONE });
    const count = await handler.execute(ctx, { count: true, pattern: 'node' });
    expect(count.stdout.toString('utf8')).toBe(`${ONE}\n`);
  });
});

it('supports delimiters, users, ordering, and empty matches', async (): Promise<void> => {
  await procFixtureSupport.withProc(processScenarioSupport.standardProcConfig, async ({ ctx }): Promise<void> => {
    const handler = new PgrepHandler();
    const delimited = await handler.execute(ctx, { delimiter: ' ', pattern: 'e' });
    expect(delimited.metadata).toEqual({ matched: THREE });
    expect(delimited.stdout.toString('utf8')).toBe('42 43 44 ');
    const user = await handler.execute(ctx, { pattern: 'e', user: String(processValues.uidSecond) });
    expect(user.stdout.toString('utf8')).toBe(pgrepLine(processValues.pidSecond));
    const newest = await handler.execute(ctx, { newest: true, pattern: 'e' });
    expect(newest.stdout.toString('utf8')).toBe(pgrepLine(processValues.pidThird));
    const oldest = await handler.execute(ctx, { oldest: true, pattern: 'e' });
    expect(oldest.stdout.toString('utf8')).toBe(pgrepLine(processValues.pidSecond));
    const none = await handler.execute(ctx, { pattern: 'no-such-process' });
    expect(none.stdout.toString('utf8')).toBe('');
    expect(none.exitCode).toBe(ONE);
    expect(none.metadata).toEqual({ matched: ZERO });
  });
});

it('rejects invalid pgrep patterns, ordering, and users', async (): Promise<void> => {
  await procFixtureSupport.withProc(processScenarioSupport.standardProcConfig, async ({ ctx }): Promise<void> => {
    const handler = new PgrepHandler();
    await expect(handler.execute(ctx, { pattern: '[' })).rejects.toMatchObject({ code: 'invalid' });
    await expect(handler.execute(ctx, {
      newest: true,
      oldest: true,
      pattern: 'x',
    })).rejects.toMatchObject({ code: 'invalid' });
    await expect(handler.execute(ctx, { pattern: 'x', user: 'missing-user' }))
      .rejects.toMatchObject({ code: 'invalid' });
  });
});

it('exposes pgrep tool metadata and delegates execution', async (): Promise<void> => {
  const tool = new PgrepTool();
  expect({
    mutates: tool.mutates,
    name: tool.name,
    pipeable: tool.pipeable,
  }).toEqual({
    mutates: false,
    name: 'pgrep',
    pipeable: false,
  });
  expect(tool.description.includes('/proc')).toBe(true);
  expect(tool.schema.type).toBe('object');
  await procFixtureSupport.withProc(processScenarioSupport.standardProcConfig, async ({ ctx }): Promise<void> => {
    const result = await tool.run(ctx, { pattern: 'node' });
    expect(result.metadata).toEqual({ matched: ONE });
  });
});
