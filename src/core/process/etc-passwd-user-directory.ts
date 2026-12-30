import { FsError } from '@/core/errors/fs-error.js';
import { NO_VALUE } from '@/core/no-value.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';

const PASSWD_PATH = '/etc/passwd';

const NUMERIC_PATTERN: RegExp = /^\d+$/u;

const ID_FIELD = 2;

const NAME_FIELD = 0;

const MINIMUM_FIELDS = 3;

interface UserTable {
  readonly byId: Map<number, string>;
  readonly byName: Map<string, number>;
}

/**
 * Runtime-backed /etc/passwd user directory with lazy cached loading.
 */
export class EtcPasswdUserDirectory extends RuntimeService {
  private readonly idField: number = ID_FIELD;

  private readonly minimumFields: number = MINIMUM_FIELDS;

  private readonly nameField: number = NAME_FIELD;

  private table: UserTable | undefined = NO_VALUE;

  /**
   * Handles the name for uid operation.
   *
   * @param uid The uid input.
   * @returns The resulting value.
   */
  public async nameForUid(uid: number): Promise<string> {
    const table: UserTable | undefined = await this.load();
    const name: string | undefined = table?.byId.get(uid);
    return name ?? String(uid);
  }

  /**
   * Handles the uid for operation.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  public async uidFor(value: string): Promise<number> {
    if (NUMERIC_PATTERN.test(value)) {
      return Number(value);
    }
    const table: UserTable | undefined = await this.load();
    const id: number | undefined = table?.byName.get(value);
    if (typeof id === 'undefined') {
      throw new FsError(`Unknown user: "${value}".`, 'invalid');
    }
    return id;
  }

  /**
   * Loads the configured value.
   *
   * @returns The resulting value.
   */
  private async load(): Promise<UserTable | undefined> {
    if (typeof this.table !== 'undefined') {
      return this.table;
    }
    let text: string;
    try {
      text = await this.runtime.fs.readFile(PASSWD_PATH, 'utf8');
    } catch {
      return NO_VALUE;
    }
    const table: UserTable = this.parse(text);
    this.table = table;
    return table;
  }

  /**
   * Parses the configured value.
   *
   * @param text The text input.
   * @returns The resulting value.
   */
  private parse(text: string): UserTable {
    const table: UserTable = {
      byId: new Map<number, string>(),
      byName: new Map<string, number>(),
    };
    for (const line of text.split('\n')) {
      const fields: string[] = line.split(':');
      if (fields.length >= this.minimumFields) {
        const id: number = Number(fields[this.idField]);
        const name: string = String(fields[this.nameField]);
        table.byId.set(id, name);
        table.byName.set(name, id);
      }
    }
    return table;
  }
}
