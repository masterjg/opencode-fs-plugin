import type { Before, FixtureView } from './security-path-support-fixtures.js';
import {
  expectResource,
  expectSingleChown,
  runChownBoundary,
} from './security-path-support-gating.js';
import type { GatedRun } from '../gated.js';
import { modeAt } from './security-path-support-modes.js';
import { OCTAL_600 } from '../../src/core/numbers-base.js';

/** Checks chmod and chown through a parent symlink to the external target. */
export const expectNoDereferenceTargetChown = async function expectNoDereferenceTargetChown(
  fixture: FixtureView,
  [uid, before]: readonly [number, Before],
): Promise<void> {
  const changeInput = { ...{ mode: '600', noDereference: true }, ...{ paths: ['aliasdir/target.txt'] } };
  const changeRun: GatedRun = await modeAt(fixture, [fixture.external, fixture.outside])(changeInput, OCTAL_600);
  expectResource(changeRun, ['fs_chmod', fixture.external]);
  const input = { ...{ noDereference: true, paths: ['aliasdir/target.txt'] }, ...{ uid } };
  const { allowedMark, run } = await runChownBoundary(fixture, [before, input]);
  expectSingleChown(run)(allowedMark, [['lchown', fixture.external], [uid, before.gid]]);
};
