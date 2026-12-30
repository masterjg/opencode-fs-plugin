import * as os from 'node:os';
import type { CredentialReader } from '@/tools/system/id/credential-reader.js';
import type { ProcessCredentials } from '@/tools/system/id/process-credentials.js';

interface MinimalUserInfo {
  readonly gid: number;
  readonly uid: number;
}

type GetId = () => number | undefined;
type GetUserInfo = () => MinimalUserInfo;

/**
 * Credential reader using process ids with an OS user info fallback.
 */
export class NodeCredentialReader implements CredentialReader {
  private readonly getGid: GetId;

  private readonly getUid: GetId;

  private readonly getUserInfo: GetUserInfo;

  /**
   * Creates the node credential reader instance.
   *
   * @param getUid The get uid input.
   * @param getGid The get gid input.
   * @param getUserInfo The get user info input.
   */
  public constructor(
    getUid: GetId = (): number | undefined => process.getuid?.(),
    getGid: GetId = (): number | undefined => process.getgid?.(),
    getUserInfo: GetUserInfo = (): MinimalUserInfo => os.userInfo(),
  ) {
    this.getUid = getUid;
    this.getGid = getGid;
    this.getUserInfo = getUserInfo;
  }

  /**
   * Reads the configured value.
   *
   * @returns The resulting value.
   */
  public read(): ProcessCredentials {
    const uid: number | undefined = this.getUid();
    const gid: number | undefined = this.getGid();
    if (typeof uid !== 'undefined' && typeof gid !== 'undefined') {
      return { gid, uid };
    }
    const info: MinimalUserInfo = this.getUserInfo();
    return {
      gid: gid ?? info.gid,
      uid: uid ?? info.uid,
    };
  }
}
