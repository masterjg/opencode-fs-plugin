import type {
  FormatLabel,
  Member,
} from './archive-security-support-model.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { encode } from './archive-security-support-tarzip.js';
import { encodeCpio } from './archive-security-support-encode-cpio.js';
import { writeArchive } from './archive-security-support-fixture.js';

type Input = Readonly<Record<string, unknown>>;
type Members = DeepReadonly<readonly Member[]>;

/** Builds an archive create input. */
export const createInput = (archive: string, paths: readonly string[], extra: Input = {}): Input => ({
  archive,
  mode: 'create',
  paths,
  ...extra,
});

/** Builds an archive extract input. */
export const extractInput = (archive: string, directory: string = 'out', extra: Input = {}): Input => ({
  archive,
  directory,
  mode: 'extract',
  ...extra,
});

/** Writes cpio members into an archive below a root. */
export const writeCpio = async (
  root: string,
  [archive, members]: readonly [string, Members],
): Promise<void> => {
  await writeArchive(root, [archive, encodeCpio(members)]);
};

/** Writes encoded members into an archive below a root. */
export const writeEncoded = async function writeEncoded(
  root: string,
  [
    label,
    archive,
    members,
  ]: readonly [
    FormatLabel,
    string,
    Members,
  ],
): Promise<void> {
  await writeArchive(root, [archive, await encode(label, members)]);
};
