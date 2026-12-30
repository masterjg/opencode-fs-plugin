import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { ExitCodes } from '@/core/exit-codes.js';
import { Handler as PgrepHandler } from '@/tools/system/pgrep/handler.js';
import { PgrepTool } from '@/tools/system/pgrep-tool.js';
import { scenarioSupport as processScenarioSupport } from '@support/tools/system/process/scenario-support.js';
import { values as processValues } from '@support/tools/system/process/values.js';
import { fixtureSupport as procFixtureSupport } from '@support/tools/system/process/fixture-support.js';
import { metadataSupport as toolMetadataSupport } from '@support/tool/metadata-support.js';

const THREE_MATCH_COUNT = 3;

/**
 * Handles the pgrep line operation.
 *
 * @param pid The pid input.
 * @returns The resulting value.
 */
const pgrepLine = (pid: number): string => `${String(pid)}\n`;

const handler = new PgrepHandler();

it('matches by name and full command line', async (): Promise<void> => {
  await procFixtureSupport.withProc(processScenarioSupport.standardProcConfig, async ({ ctx }): Promise<void> => {
    const matches = await handler.execute(ctx, { pattern: 'node' });
    expect(matches.metadata).toEqual({ matched: CollectionSizes.single });
    expect(matches.stdout.toString('utf8')).toBe(pgrepLine(processValues.pidMain));
    const full = await handler.execute(ctx, { full: true, pattern: 'sleep 60' });
    expect(full.stdout.toString('utf8')).toBe(pgrepLine(processValues.pidSecond));
    const insensitive = await handler.execute(ctx, {
      full: true,
      ignoreCase: true,
      pattern: 'SLEEP 60',
    });
    expect(insensitive.metadata).toEqual({ matched: CollectionSizes.single });
    const count = await handler.execute(ctx, { count: true, pattern: 'node' });
    expect(count.stdout.toString('utf8')).toBe(`${String(CollectionSizes.single)}\n`);
  });
});

it('supports delimiters, users, ordering, and empty matches', async (): Promise<void> => {
  await procFixtureSupport.withProc(processScenarioSupport.standardProcConfig, async ({ ctx }): Promise<void> => {
    const delimited = await handler.execute(ctx, { delimiter: ' ', pattern: 'e' });
    expect(delimited.metadata).toEqual({ matched: THREE_MATCH_COUNT });
    expect(delimited.stdout.toString('utf8')).toBe('42 43 44 ');
    const user = await handler.execute(ctx, { pattern: 'e', user: String(processValues.uidSecond) });
    expect(user.stdout.toString('utf8')).toBe(pgrepLine(processValues.pidSecond));
    const newest = await handler.execute(ctx, { newest: true, pattern: 'e' });
    expect(newest.stdout.toString('utf8')).toBe(pgrepLine(processValues.pidThird));
    const oldest = await handler.execute(ctx, { oldest: true, pattern: 'e' });
    expect(oldest.stdout.toString('utf8')).toBe(pgrepLine(processValues.pidSecond));
    const none = await handler.execute(ctx, { pattern: 'no-such-process' });
    expect(none.stdout.toString('utf8')).toBe('');
    expect(none.exitCode).toBe(ExitCodes.failure);
    expect(none.metadata).toEqual({ matched: CollectionSizes.empty });
  });
});

it('rejects invalid pgrep patterns, ordering, and users', async (): Promise<void> => {
  await procFixtureSupport.withProc(processScenarioSupport.standardProcConfig, async ({ ctx }): Promise<void> => {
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
  toolMetadataSupport.assert(
    tool,
    'pgrep',
    false,
    false,
    '/proc',
  );
  await procFixtureSupport.withProc(processScenarioSupport.standardProcConfig, async ({ ctx }): Promise<void> => {
    const result = await tool.run(
      ctx,
      { pattern: 'node' },
      {},
    );
    expect(result.metadata).toEqual({ matched: CollectionSizes.single });
  });
});
