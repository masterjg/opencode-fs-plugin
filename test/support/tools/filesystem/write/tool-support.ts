import type { Ro } from '@/core/readonly/ro.js';
import { support as writeFixtureSupport } from '@support/tools/filesystem/write/fixture/support.js';

type Arguments = Parameters<typeof writeFixtureSupport.withWriteFixture>;

type Fixture = Parameters<Arguments[RunParameterPosition]>[FixtureParameterPosition];

type FixtureParameterPosition = 0;

type RunParameterPosition = 0;

const OLD_EPOCH_MS = 1_000_000;

const NEW_EPOCH_MS = 2_000_000;

interface UpdatePairOptions {
  readonly destination: string;
  readonly sourceNewer: boolean;
}

/**
 * Handles the seed alpha beta dest operation.
 *
 * @param fixture The fixture input.
 */
const seedAlphaBetaDest = async (fixture: Fixture): Promise<void> => {
  await fixture.write('alpha.txt', 'alpha');
  await fixture.write('beta.txt', 'beta');
  await fixture.mkdir('dest');
};

/**
 * Handles the seed linked tree operation.
 *
 * @param fixture The fixture input.
 */
const seedLinkedTree = async (fixture: Fixture): Promise<void> => {
  await fixture.mkdir('tree');
  await fixture.write('tree/file.txt', 'file');
  await fixture.link('tree/link', 'file.txt');
};

/**
 * Handles the seed symlink destination operation.
 *
 * @param fixture The fixture input.
 */
const seedSymlinkDestination = async (fixture: Fixture): Promise<void> => {
  await fixture.write('alpha.txt', 'alpha');
  await fixture.write('victim.txt', 'victim');
  await fixture.link('dest-link', 'victim.txt');
};

/**
 * Handles the seed update pair operation.
 *
 * @param fixture The fixture input.
 * @param options The options input.
 */
const seedUpdatePair = async (
  fixture: Fixture,
  options: Ro<UpdatePairOptions>,
): Promise<void> => {
  const oldDate = new Date(OLD_EPOCH_MS);
  const newDate = new Date(NEW_EPOCH_MS);
  await fixture.write('alpha.txt', 'alpha');
  await fixture.write(options.destination, 'old-content');
  await fixture.utimes(
    'alpha.txt',
    options.sourceNewer ? newDate : oldDate,
    options.sourceNewer ? newDate : oldDate,
  );
  await fixture.utimes(
    options.destination,
    options.sourceNewer ? oldDate : newDate,
    options.sourceNewer ? oldDate : newDate,
  );
};

/**
 * Generic bound write-tool invocation and scenario helpers.
 */
export const toolSupport = {
  bind: writeFixtureSupport.bind,
  seedAlphaBetaDest,
  seedLinkedTree,
  seedSymlinkDestination,
  seedUpdatePair,
};
