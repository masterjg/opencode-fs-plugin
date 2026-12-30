import type { FileIdentityResolver } from '@/core/fs/ids/file-identity-resolver.js';
import { FsError } from '@/core/errors/fs-error.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';

const ID_FIELD_INDEX: number = 2;

const MINIMUM_ID_FIELDS: number = 3;

const NAME_FIELD_INDEX: number = 0;

interface IdTable {
  readonly byId: Map<number, string>;
  readonly byName: Map<string, number>;
}

interface IdFilePaths {
  readonly group: string;
  readonly user: string;
}

const DEFAULT_FILES: IdFilePaths = {
  group: '/etc/group',
  user: '/etc/passwd',
};

/**
 * Cached POSIX user and group resolver backed by passwd and group files.
 */
export class PasswdGroupIdentityResolver extends RuntimeService implements FileIdentityResolver {
  private readonly files: IdFilePaths;

  private readonly tables: Map<string, IdTable> = new Map<string, IdTable>();

  /**
   * Creates the passwd group identity resolver instance.
   *
   * @param runtime The runtime input.
   * @param files The files input.
   */
  public constructor(runtime: Ro<Runtime>, files: Ro<IdFilePaths> = DEFAULT_FILES) {
    super(runtime);
    this.files = files;
  }

  /**
   * Handles the lookup group operation.
   *
   * @param gid The gid input.
   * @returns The resulting value.
   */
  public async lookupGroup(gid: number): Promise<string> {
    return await this.lookupName(this.files.group, gid);
  }

  /**
   * Handles the lookup user operation.
   *
   * @param uid The uid input.
   * @returns The resulting value.
   */
  public async lookupUser(uid: number): Promise<string> {
    return await this.lookupName(this.files.user, uid);
  }

  /**
   * Resolves the gid.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  public async resolveGid(value: string): Promise<number> {
    return await this.resolveId(value, 'group');
  }

  /**
   * Resolves the uid.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  public async resolveUid(value: string): Promise<number> {
    return await this.resolveId(value, 'user');
  }

  /**
   * Loads the ids.
   *
   * @param file The file input.
   * @returns The resulting value.
   */
  private async loadIds(file: string): Promise<IdTable | undefined> {
    const cached: IdTable | undefined = this.tables.get(file);
    if (typeof cached !== 'undefined') {
      return cached;
    }
    let text: string;
    try {
      text = await this.runtime.fs.readFile(file, 'utf8');
    } catch {
      return NO_VALUE;
    }
    const table: IdTable = { byId: new Map<number, string>(), byName: new Map<string, number>() };
    for (const line of text.split('\n')) {
      const fields: string[] = line.split(':');
      if (fields.length >= MINIMUM_ID_FIELDS) {
        table.byId.set(Number(fields[ID_FIELD_INDEX]), String(fields[NAME_FIELD_INDEX]));
        table.byName.set(String(fields[NAME_FIELD_INDEX]), Number(fields[ID_FIELD_INDEX]));
      }
    }
    this.tables.set(file, table);
    return table;
  }

  /**
   * Handles the lookup name operation.
   *
   * @param file The file input.
   * @param id The id input.
   * @returns The resulting value.
   */
  private async lookupName(file: string, id: number): Promise<string> {
    const name: string | undefined = (await this.loadIds(file))?.byId.get(id);
    return name ?? String(id);
  }

  /**
   * Resolves the id.
   *
   * @param value The value input.
   * @param kind The kind input.
   * @returns The resulting value.
   */
  private async resolveId(value: string, kind: 'group' | 'user'): Promise<number> {
    if ((/^\d+$/u).test(value)) {
      return Number(value);
    }
    const file: string = kind === 'group' ? this.files.group : this.files.user;
    const id: number | undefined = (await this.loadIds(file))?.byName.get(value);
    if (typeof id === 'undefined') {
      throw new FsError(`Unknown ${kind}: "${value}".`, 'invalid');
    }
    return id;
  }
}
