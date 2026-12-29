import type { FileIdentityResolver } from './file-identity-resolver.js';
import { FsError } from '../../support/errors/fs-error.js';
import { NO_VALUE } from '../../support/no-value.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { Runtime } from '../../runtime/runtime.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';
import { THREE } from '../../support/numbers/digits/three.js';
import { TWO } from '../../support/numbers/digits/two.js';
import { ZERO } from '../../support/numbers/digits/zero.js';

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

/** Cached POSIX user and group resolver backed by passwd and group files. */
export class PasswdGroupIdentityResolver extends RuntimeService implements FileIdentityResolver {
  private readonly files: IdFilePaths;

  private readonly tables: Map<string, IdTable> = new Map<string, IdTable>();

  public constructor(runtime: Ro<Runtime>, files: Ro<IdFilePaths> = DEFAULT_FILES) {
    super(runtime);
    this.files = files;
  }

  public async lookupGroup(gid: number): Promise<string> {
    return await this.lookupName(this.files.group, gid);
  }

  public async lookupUser(uid: number): Promise<string> {
    return await this.lookupName(this.files.user, uid);
  }

  public async resolveGid(value: string): Promise<number> {
    return await this.resolveId(value, 'group');
  }

  public async resolveUid(value: string): Promise<number> {
    return await this.resolveId(value, 'user');
  }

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
      if (fields.length >= THREE) {
        table.byId.set(Number(fields[TWO]), String(fields[ZERO]));
        table.byName.set(String(fields[ZERO]), Number(fields[TWO]));
      }
    }
    this.tables.set(file, table);
    return table;
  }

  private async lookupName(file: string, id: number): Promise<string> {
    const name: string | undefined = (await this.loadIds(file))?.byId.get(id);
    return name ?? String(id);
  }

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
