import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import {
  PermissionCheckingReadTargetResolver,
} from '@/core/sandbox/targets/permission-checking-read-target-resolver.js';
import { RecordingPermissionGate } from '@support/fs/recording-permission-gate.js';
import { runContextSupport } from '@support/tool/run-context-support.js';
import { support as sandboxSupport } from '@support/sandbox/support.js';
import { SequenceIndexes } from '@/core/support/sequence-indexes.js';

const EXPECTED_READ_TARGET_COUNT = 2;

it('resolves read targets in order and asserts permission entries', async (): Promise<void> => {
  await sandboxSupport.withSandbox(async (fixture): Promise<void> => {
    const permission = new RecordingPermissionGate();
    const ctx = runContextSupport.create({
      permission,
      runtime: fixture.runtime,
      sandbox: fixture.sandbox,
    });
    await fixture.write('first.txt', '1');
    await fixture.write('second.txt', '2');
    const resolver = new PermissionCheckingReadTargetResolver();
    const targets = await resolver.resolve(ctx, ['first.txt', 'second.txt']);
    expect(targets.map((target): string => target.requested)).toEqual([
      'first.txt',
      'second.txt',
    ]);
    expect(targets.map((target): string => target.full)).toEqual([
      `${fixture.sandbox.root}/first.txt`,
      `${fixture.sandbox.root}/second.txt`,
    ]);
    expect(permission.requests).toHaveLength(CollectionSizes.single);
    const entries = permission.requests.at(SequenceIndexes.first);
    if (typeof entries === 'undefined') {
      throw new Error('missing permission entries');
    }
    expect(entries).toHaveLength(EXPECTED_READ_TARGET_COUNT);
    expect(entries.at(SequenceIndexes.first)?.boundary).toBe(targets.at(SequenceIndexes.first)?.full);
    expect(entries.at(SequenceIndexes.first)?.target).toBe(targets.at(SequenceIndexes.first)?.target);
  });
});

it('skips permission assertions when there are no read targets', async (): Promise<void> => {
  await sandboxSupport.withSandbox(async (fixture): Promise<void> => {
    const fixtureContext = runContextSupport.fixture({
      runtime: fixture.runtime,
      sandbox: fixture.sandbox,
    });
    const targets = await new PermissionCheckingReadTargetResolver().resolve(
      fixtureContext.ctx,
      [],
    );
    const { permission } = fixtureContext;
    expect(targets).toEqual([]);
    expect(permission.requests).toEqual([]);
  });
});
