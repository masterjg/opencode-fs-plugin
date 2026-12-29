
import type { CredentialReader } from './credential-reader.js';
import type { FileIdentityResolver } from '@/core/fs/ids/file-identity-resolver.js';
import { FOUR } from '@/core/support/numbers/digits/four.js';
import type { Group as IdentityGroup } from './identity/group.js';
import type { Reader as IdentityReader } from './identity/reader.js';
import type { State as IdentityState } from './identity/state.js';
import { NodeCredentialReader } from './node-credential-reader.js';
import { PasswdGroupIdentityResolver } from '@/core/fs/ids/passwd-group-identity-resolver.js';
import type { ProcessCredentials } from './process-credentials.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';
import { THREE } from '@/core/support/numbers/digits/three.js';
import { TWO } from '@/core/support/numbers/digits/two.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

const DEFAULT_GROUP_FILE = '/etc/group';
const GID_FIELD = TWO;
const MEMBER_FIELD = THREE;
const MINIMUM_GROUP_FIELDS = FOUR;
const NAME_FIELD = ZERO;

interface GroupSink {
  readonly set: (gid: number, name: string) => void;
}

/** Reads the current identity and supplemental groups from /etc/group. */
export class SystemIdentityReader extends RuntimeService implements IdentityReader {
  private readonly credentials: CredentialReader;

  private readonly groupFile: string;

  private readonly identity: Ro<FileIdentityResolver>;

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
      .sort((left: Ro<[number, string]>, right: Ro<[number, string]>): number => left[ZERO] - right[ZERO])
      .map(([gid, name]: Ro<[number, string]>): IdentityGroup => ({ gid, name }));
  }
}
