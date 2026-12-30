import type { CredentialReader } from '@/tools/system/id/credential-reader.js';
import type { FileIdentityResolver } from '@/core/fs/ids/file-identity-resolver.js';
import type { Group as IdentityGroup } from '@/tools/system/id/identity/group.js';
import type { Reader as IdentityReader } from '@/tools/system/id/identity/reader.js';
import type { State as IdentityState } from '@/tools/system/id/identity/state.js';
import { NodeCredentialReader } from '@/tools/system/id/node-credential-reader.js';
import { PasswdGroupIdentityResolver } from '@/core/fs/ids/passwd-group-identity-resolver.js';
import type { ProcessCredentials } from '@/tools/system/id/process-credentials.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';

const DEFAULT_GROUP_FILE = '/etc/group';

const GID_FIELD = 2;

const MEMBER_FIELD = 3;

const MINIMUM_GROUP_FIELDS = 4;

const NAME_FIELD = 0;

interface GroupSink {
  readonly set: (gid: number, name: string) => void;
}

/**
 * Reads the current identity and supplemental groups from /etc/group.
 */
export class SystemIdentityReader extends RuntimeService implements IdentityReader {
  private readonly credentials: CredentialReader;

  private readonly groupFile: string;

  private readonly identity: Ro<FileIdentityResolver>;

  /**
   * Creates the system identity reader instance.
   *
   * @param runtime The runtime input.
   * @param identity The identity input.
   * @param credentials The credentials input.
   * @param groupFile The group file input.
   */
  public constructor(
    runtime: Ro<Runtime>,
    identity: Ro<FileIdentityResolver> = new PasswdGroupIdentityResolver(runtime),
    credentials: CredentialReader = new NodeCredentialReader(),
    groupFile: string = DEFAULT_GROUP_FILE,
  ) {
    super(runtime);
    this.identity = identity;
    this.credentials = credentials;
    this.groupFile = groupFile;
  }

  /**
   * Adds the group.
   *
   * @param entries The entries input.
   * @param fields The fields input.
   * @param user The user input.
   * @param primary The primary input.
   */
  private static addGroup(
    entries: Ro<GroupSink>,
    fields: readonly string[],
    user: string,
    primary: number,
  ): void {
    if (fields.length < MINIMUM_GROUP_FIELDS) {
      return;
    }
    const gid: number = Number(fields[GID_FIELD]);
    if (gid === primary || String(fields[MEMBER_FIELD]).split(',')
      .includes(user)) {
      entries.set(gid, String(fields[NAME_FIELD]));
    }
  }

  /**
   * Reads the configured value.
   *
   * @returns The resulting value.
   */
  public async read(): Promise<IdentityState> {
    const ids: ProcessCredentials = this.credentials.read();
    const user: string = await this.identity.lookupUser(ids.uid);
    const groups: IdentityGroup[] = await this.groupsFor(user, ids.gid);
    const group: string = await this.identity.lookupGroup(ids.gid);
    return {
      gid: ids.gid,
      group,
      groups,
      uid: ids.uid,
      user,
    };
  }

  /**
   * Handles the groups for operation.
   *
   * @param user The user input.
   * @param primary The primary input.
   * @returns The resulting value.
   */
  private async groupsFor(user: string, primary: number): Promise<IdentityGroup[]> {
    const entries: Map<number, string> = new Map<number, string>();
    const text: string = await this.runtime.fs.readFile(this.groupFile, 'utf8').catch((): string => '');
    for (const fields of text.split('\n').map((line: string): string[] => line.split(':'))) {
      SystemIdentityReader.addGroup(
        entries,
        fields,
        user,
        primary,
      );
    }
    if (!entries.has(primary)) {
      entries.set(primary, await this.identity.lookupGroup(primary));
    }
    return [...entries.entries()]
      .sort(([leftGid]: Ro<[number, string]>, [rightGid]: Ro<[number, string]>): number => leftGid - rightGid)
      .map(([gid, name]: Ro<[number, string]>): IdentityGroup => ({ gid, name }));
  }
}
