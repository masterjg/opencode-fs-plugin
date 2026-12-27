import * as os from 'node:os';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { UnameInfo } from './uname-info.js';
import type { UnameReader } from './uname-reader.js';

type OsSource = Pick<typeof os, 'hostname' | 'machine' | 'release' | 'type' | 'version'>;

/** Uname reader backed by Node's OS module or an injected source. */
export class NodeUnameReader implements UnameReader {
  private readonly kernelReader: () => string;

  private readonly system: Ro<OsSource>;

  public constructor(system: Ro<OsSource> = os) {
    this.kernelReader = (): string => system.type();
    this.system = system;
  }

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
