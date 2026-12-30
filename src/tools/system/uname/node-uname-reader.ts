import * as os from 'node:os';
import type { Ro } from '@/core/readonly/ro.js';
import type { Info as UnameInfo } from '@/tools/system/uname/info.js';
import type { Reader as UnameReader } from '@/tools/system/uname/reader.js';

type OsSource = Pick<typeof os, 'hostname' | 'machine' | 'release' | 'type' | 'version'>;

/**
 * Uname reader backed by Node's OS module or an injected source.
 */
export class NodeUnameReader implements UnameReader {
  private readonly kernelReader: () => string;

  private readonly system: Ro<OsSource>;

  /**
   * Creates the node uname reader instance.
   *
   * @param system The system input.
   */
  public constructor(system: Ro<OsSource> = os) {
    /**
     * Handles the configured operation.
     *
     * @returns The resulting value.
     */
    this.kernelReader = (): string => system.type();
    this.system = system;
  }

  /**
   * Reads the configured value.
   *
   * @returns The resulting value.
   */
  public read(): UnameInfo {
    return {
      kernel: this.kernelReader(),
      machine: this.system.machine(),
      nodename: this.system.hostname(),
      release: this.system.release(),
      version: this.system.version(),
    };
  }
}
