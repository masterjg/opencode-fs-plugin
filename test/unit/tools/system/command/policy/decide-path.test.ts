import * as path from 'node:path';
import type * as Procage from 'procage';
import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { fixtures as commandFixtures } from '@support/tools/system/command/fixtures.js';
import { contextFixture } from '@support/tools/system/command/context-fixture.js';
import { DecidePath } from '@/tools/system/command/approval/decide-path.js';
import type { RecordingPermissionGate } from '@support/fs/recording-permission-gate.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { TestRuntime } from '@support/test-runtime.js';

const REQUEST_RUN_NUMBER = 1;

interface OutsideFixture {
  readonly ctx: Ro<RunContext>;
  readonly gate: Ro<RecordingPermissionGate>;
  readonly outside: string;
  readonly runtime: Ro<TestRuntime>;
}

/**
 * Builds a procage open request for one path.
 *
 * @param target The target input.
 * @param creates The creates input.
 * @returns The resulting value.
 */
const readRequest = function readRequest(
  target: string,
  creates: boolean = false,
): Procage.PathRequest {
  return {
    access: 'read',
    creates,
    path: target,
    run: REQUEST_RUN_NUMBER,
  };
};

/**
 * Extracts asserted permission entries from a recording gate.
 *
 * @param gate The gate input.
 * @returns The resulting value.
 */
const entriesOf = function entriesOf(gate: Ro<RecordingPermissionGate>): unknown[] {
  return gate.requests.map((request): unknown => request[SequenceIndexes.first]);
};

/**
 * Runs with a real external directory and a recording permission gate.
 *
 * @param prefix The prefix input.
 * @param run The run input.
 */
const withOutside = async function withOutside(
  prefix: string,
  run: (fixture: OutsideFixture) => Promise<void>,
): Promise<void> {
  await contextFixture.withContext(async ({
    ctx,
    gate,
    runtime,
  }): Promise<void> => {
    const temp: string = await runtime.createTempRoot(prefix);
    const outside: string = await runtime.fs.realpath(temp);
    await run({
      ctx,
      gate,
      outside,
      runtime,
    });
  });
};

it('allows internal opens without an external-directory request', async (): Promise<void> => {
  await contextFixture.withContext(async ({
    ctx,
    gate,
    root,
  }): Promise<void> => {
    const decider = new DecidePath().create(ctx);
    expect(await decider(readRequest(path.join(root, 'inside.txt')))).toBe(true);
    expect(gate.requests).toHaveLength(CollectionSizes.empty);
  });
});

it('asks for external file and directory paths', async (): Promise<void> => {
  await withOutside('fs-command-outside-', async ({
    ctx,
    gate,
    outside,
    runtime,
  }): Promise<void> => {
    const file = path.join(outside, 'file.txt');
    const dir = path.join(outside, 'dir');
    await runtime.fs.writeFile(file, 'x');
    await runtime.fs.mkdir(dir);
    const decider = new DecidePath().create(ctx);
    expect(await decider(readRequest(file))).toBe(true);
    expect(await decider(readRequest(dir))).toBe(true);
    expect(entriesOf(gate)).toMatchObject([
      { boundary: outside, target: {
        full: file,
        outside: true,
        requested: file,
      } },
      { boundary: dir, target: {
        full: dir,
        outside: true,
        requested: dir,
      } },
    ]);
  });
});

it('still asks when an external-directory ask rule matches', async (): Promise<void> => {
  const askGate = contextFixture.gate([
    {
      action: 'external_directory',
      effect: 'ask',
      resource: '*',
    },
  ]);
  await contextFixture.withContext(async ({
    ctx,
    runtime,
  }): Promise<void> => {
    const temp: string = await runtime.createTempRoot('fs-command-ask-');
    const outside: string = await runtime.fs.realpath(temp);
    const file = path.join(outside, 'file.txt');
    await runtime.fs.writeFile(file, 'x');
    const decider = new DecidePath().create(ctx);
    expect(await decider(readRequest(file))).toBe(true);
    expect(entriesOf(askGate)).toMatchObject([
      { boundary: outside, target: {
        full: file,
        outside: true,
        requested: file,
      } },
    ]);
  }, { permission: askGate });
});

it('asks for missing and created paths using their parent boundary', async (): Promise<void> => {
  await withOutside('fs-command-missing-', async ({
    ctx,
    gate,
    outside,
  }): Promise<void> => {
    const missing = path.join(outside, 'missing.txt');
    const created = path.join(outside, 'created.txt');
    const decider = new DecidePath().create(ctx);
    expect(await decider(readRequest(missing))).toBe(true);
    expect(await decider(readRequest(created, true))).toBe(true);
    const entries = entriesOf(gate);
    expect(entries[SequenceIndexes.first]).toMatchObject({
      boundary: outside,
      target: {
        full: missing,
        outside: true,
      },
    });
    expect(entries[SequenceIndexes.next]).toMatchObject({
      boundary: outside,
      target: {
        full: created,
        outside: true,
      },
    });
  });
});

it('returns false when the permission gate rejects an external open', async (): Promise<void> => {
  await contextFixture.withContext(async ({
    ctx,
    runtime,
  }): Promise<void> => {
    const outside = await runtime.createTempRoot('fs-command-denied-');
    const decider = new DecidePath().create(ctx);
    expect(await decider(readRequest(path.join(outside, 'secret.txt')))).toBe(false);
  }, { permission: commandFixtures.rejectGate });
});

it('decides each external boundary once when rejected', async (): Promise<void> => {
  const gate = contextFixture.gate();
  gate.rejectExternal = true;
  await contextFixture.withContext(async ({
    ctx,
    runtime,
  }): Promise<void> => {
    const outside: string = await runtime.fs.realpath(await runtime.createTempRoot('fs-command-once-'));
    const decider = new DecidePath().create(ctx);
    expect(await decider(readRequest(path.join(outside, 'a.txt')))).toBe(false);
    expect(await decider(readRequest(path.join(outside, 'b.txt')))).toBe(false);
    expect(gate.requests).toHaveLength(CollectionSizes.single);
  }, { permission: gate });
});
