import type { FileIdentityResolver } from '@/core/fs/ids/file-identity-resolver.js';
import type { Reader as IdentityReader } from '@/tools/system/id/identity/reader.js';
import type { State as IdentityState } from '@/tools/system/id/identity/state.js';
import type { ProcessCredentials } from '@/tools/system/id/process-credentials.js';

const EARLIER_GID = 50;

const EXTRA_GID = 200;

const OTHER_GID = 300;

const PRIMARY_GID = 100;

const USER_UID = 7;

const FALLBACK_GID = 9;

const FALLBACK_UID = 11;

const MISSING_GROUP_GID = 500;

const USER_NAME = `u${String(USER_UID)}`;

const GROUPS_TEXT = [
  'badline',
  `primary:x:${String(PRIMARY_GID)}:nobody`,
  `extra:x:${String(EXTRA_GID)}:${USER_NAME},bob`,
  `other:x:${String(OTHER_GID)}:carol`,
  `early:x:${String(EARLIER_GID)}:${USER_NAME}`,
].join('\n');

const STATE: IdentityState = {
  gid: PRIMARY_GID,
  group: 'primary',
  groups: [{ gid: EARLIER_GID, name: 'early' }, { gid: EXTRA_GID, name: 'extra' }],
  uid: USER_UID,
  user: 'alice',
};

const CREDENTIALS = {
  /**
   * Implements the configured callback.
   *
   * @returns The resulting value.
   */
  read: (): ProcessCredentials => ({ gid: PRIMARY_GID, uid: USER_UID }),
};

const READER: IdentityReader = {
  /**
   * Reads the configured value.
   *
   * @returns The resulting value.
   */
  read: async (): Promise<IdentityState> => {
    await Promise.resolve();
    return STATE;
  },
};

const IDENTITY: FileIdentityResolver = {
  /**
   * Handles the lookup group operation.
   *
   * @param gid The gid input.
   * @returns The resulting value.
   */
  lookupGroup: async (gid: number): Promise<string> => {
    await Promise.resolve();
    return `g${String(gid)}`;
  },

  /**
   * Handles the lookup user operation.
   *
   * @param uid The uid input.
   * @returns The resulting value.
   */
  lookupUser: async (uid: number): Promise<string> => {
    await Promise.resolve();
    return `u${String(uid)}`;
  },

  /**
   * Resolves the gid.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  resolveGid: async (value: string): Promise<number> => {
    await Promise.resolve();
    return Number(value);
  },

  /**
   * Resolves the uid.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  resolveUid: async (value: string): Promise<number> => {
    await Promise.resolve();
    return Number(value);
  },
};

/**
 * Shared identity reader test fixtures and stub collaborators.
 */
export const idFixtures = {
  credentials: CREDENTIALS,
  earlierGid: EARLIER_GID,
  extraGid: EXTRA_GID,
  fallbackGid: FALLBACK_GID,
  fallbackUid: FALLBACK_UID,
  groupsText: GROUPS_TEXT,
  identity: IDENTITY,
  missingGroupGid: MISSING_GROUP_GID,
  primaryGid: PRIMARY_GID,
  reader: READER,
  state: STATE,
  userName: USER_NAME,
  userUid: USER_UID,
};
