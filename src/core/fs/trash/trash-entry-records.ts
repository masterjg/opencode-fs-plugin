import * as path from 'node:path';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

const TRASH_INFO_MODE = 0o600;

/**
 * Allocates trash entry names and writes their `.trashinfo` records.
 */
export class TrashEntryRecords {
  private readonly errors: Ro<ErrnoErrorNormalizer> = new ErrnoErrorNormalizer();

  private readonly runtime: Ro<Runtime>;

  /**
   * Creates the trash entry records instance.
   *
   * @param runtime The runtime input.
   */
  public constructor(runtime: Ro<Runtime>) {
    this.runtime = runtime;
  }

  /**
   * Handles the available name operation.
   *
   * @param dir The dir input.
   * @param base The base input.
   * @param suffix The suffix input.
   * @returns The resulting value.
   */
  public async availableName(dir: string, base: string, suffix: number): Promise<string> {
    const candidate: string = suffix === SequenceIndexes.first ? base : `${base}.${String(suffix)}`;
    const exists: boolean = await this.runtime.fs.lstat(path.join(dir, candidate))
      .then((): boolean => true, (): boolean => false);
    if (!exists) {
      return candidate;
    }
    return await this.availableName(
      dir,
      base,
      suffix + SequenceIndexes.next,
    );
  }

  /**
   * Writes the info.
   *
   * @param infoPath The info path input.
   * @param full The full input.
   */
  public async write(infoPath: string, full: string): Promise<void> {
    const deleted: string = new Date(this.runtime.now()).toISOString();
    const body: string = `[Trash Info]\nPath=${encodeURIComponent(full)}\nDeletionDate=${deleted}\n`;
    try {
      await this.runtime.fs.writeFile(
        infoPath,
        body,
        { mode: TRASH_INFO_MODE },
      );
    } catch (error: unknown) {
      throw this.errors.from(error);
    }
  }
}
