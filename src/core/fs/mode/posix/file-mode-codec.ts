import type { FileModeCodec as BaseFileModeCodec } from '@/core/fs/mode/file-mode-codec.js';
import { FileModeMasks } from '@/core/fs/mode/file-mode-masks.js';
import { IntegerBitwiseOperations } from '@/core/integer-bitwise-operations.js';
import { NamedRegexGroups } from '@/core/regex/named-regex-groups.js';
import { PermissionBits } from '@/core/fs/mode/posix/permission-bits.js';
import { ModeClauseApplier as PosixModeClauseApplier } from '@/core/fs/mode/posix/mode-clause-applier.js';
import { PosixModeFormatter } from '@/core/fs/mode/posix/posix-mode-formatter.js';
import { ModeParser as PosixModeParser } from '@/core/fs/mode/posix/mode-parser.js';
import {
  PermissionBitsResolver as PosixPermissionBitsResolver,
} from '@/core/fs/mode/posix/permission-bits-resolver.js';
import { WhoMaskResolver as PosixWhoMaskResolver } from '@/core/fs/mode/posix/who-mask-resolver.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';

/**
 * POSIX mode formatter, parser, and umask-safe mode transformer.
 */
export class FileModeCodec extends RuntimeService implements BaseFileModeCodec {
  private readonly bitwise: IntegerBitwiseOperations;

  private readonly defaultUmask: number = FileModeMasks.defaultUmask;

  private readonly formatter: PosixModeFormatter;

  private readonly parser: PosixModeParser;

  /**
   * Creates the file mode codec instance.
   *
   * @param runtime The runtime input.
   */
  public constructor(runtime: Ro<Runtime>) {
    super(runtime);
    const bitwise = new IntegerBitwiseOperations();
    this.bitwise = bitwise;
    this.formatter = new PosixModeFormatter(bitwise);
    const regexGroups = new NamedRegexGroups();
    const whoMasks = new PosixWhoMaskResolver(bitwise);
    const permissionBits = new PosixPermissionBitsResolver(bitwise);
    const clauses = new PosixModeClauseApplier({
      bitwise,
      permissionBits,
      regexGroups,
      whoMasks,
    });
    this.parser = new PosixModeParser(bitwise, clauses);
  }

  /**
   * Formats the configured value.
   *
   * @param mode The mode input.
   * @returns The resulting value.
   */
  public format(mode: number): string {
    return this.formatter.format(mode);
  }

  /**
   * Formats the octal.
   *
   * @param mode The mode input.
   * @returns The resulting value.
   */
  public formatOctal(mode: number): string {
    return this.formatter.formatOctal(mode);
  }

  /**
   * Parses the configured value.
   *
   * @param mode The mode input.
   * @param base The base input.
   * @param isDirectory The is directory input.
   * @param umask The umask input.
   * @returns The resulting value.
   */
  public parse(mode: string, base: number, isDirectory: boolean, umask?: number): number {
    const effectiveUmask: number = typeof umask === 'undefined' ? this.defaultUmask : umask;
    return this.parser.parse(
      mode,
      base,
      isDirectory,
      effectiveUmask,
    );
  }

  /**
   * Handles the safe directory mode operation.
   *
   * @param mode The mode input.
   * @param umask The umask input.
   * @returns The resulting value.
   */
  public safeDirectoryMode(mode: number, umask?: number): number {
    const effectiveUmask: number = typeof umask === 'undefined' ? this.runtime.umask() : umask;
    const sticky: number = this.bitwise.and(mode, PermissionBits.sticky);
    return this.bitwise.or(sticky, this.maskPermissions(mode, effectiveUmask));
  }

  /**
   * Handles the safe mode operation.
   *
   * @param mode The mode input.
   * @param umask The umask input.
   * @returns The resulting value.
   */
  public safeMode(mode: number, umask?: number): number {
    const effectiveUmask: number = typeof umask === 'undefined' ? this.runtime.umask() : umask;
    return this.maskPermissions(mode, effectiveUmask);
  }

  /**
   * Handles the mask permissions operation.
   *
   * @param mode The mode input.
   * @param umask The umask input.
   * @returns The resulting value.
   */
  private maskPermissions(mode: number, umask: number): number {
    const filtered: number = this.bitwise.and(mode, PermissionBits.all);
    return this.bitwise.and(filtered, this.bitwise.complement(umask, PermissionBits.all));
  }
}
