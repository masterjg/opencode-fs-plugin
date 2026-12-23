import * as fs from 'node:fs/promises';
import {
  expectUnchanged,
  type Fixture,
  modeOf,
} from './security-path-support-fixtures.js';
import type { AnySpec } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import type { GatedRun } from '../gated.js';
import { runWithBoundary } from './security-path-support-gating.js';
import type { Stats } from 'node:fs';
import { truncateTool } from '../../src/tools/truncate.js';

interface ReferenceTruncateOptions {
  after: number;
  before: DeepReadonly<Stats>;
  fixture: Fixture;
  local: string;
}

interface ModeChangeOptions {
  after: number;
  allowed: unknown;
  before: number;
  boundary: string;
  denied: unknown;
  fixture: Fixture;
  spec: AnySpec;
  target: string;
}

type ModeOptions = DeepReadonly<ModeChangeOptions>;
type ReferenceView = DeepReadonly<ReferenceTruncateOptions>;
type Outcome = Promise<GatedRun>;

/** Exercises a denied and an allowed chmod, checking the mode around both. */
export const expectModeChange = async ({
  after,
  allowed,
  before,
  boundary,
  denied,
  fixture,
  spec,
  target,
}: ModeOptions): Outcome => {
  await runWithBoundary(
    spec,
    denied,
    fixture,
    boundary,
  );
  expect(await modeOf(target)).toBe(before);
  const run: GatedRun = await runWithBoundary(
    spec,
    allowed,
    fixture,
  );
  expect(await modeOf(target)).toBe(after);
  return run;
};

/** Exercises a denied and an allowed truncate through an external reference. */
export const expectReferenceTruncate = async ({
  after,
  before,
  fixture,
  local,
}: ReferenceView): Outcome => {
  await runWithBoundary(
    truncateTool,
    { paths: ['local'], reference: 'reference' },
    fixture,
    fixture.outside,
  );
  await expectUnchanged(
    local,
    before,
    ['size', 'mtimeMs'],
  );
  const run: GatedRun = await runWithBoundary(
    truncateTool,
    { paths: ['local'], reference: 'reference' },
    fixture,
  );
  expect((await fs.stat(local)).size).toBe(after);
  return run;
};
