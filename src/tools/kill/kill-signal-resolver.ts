import { FsError } from '@/core/support/errors/fs-error.js';
import type { ResolvedSignal } from '@/core/process/resolved-signal.js';
import { SignalCatalog } from '@/core/process/signal-catalog.js';

const DEFAULT_SIGNAL = 'TERM';

/** Resolves kill signal names using an injected signal catalog. */
export class KillSignalResolver {
  private readonly lookup: SignalCatalog;

  public constructor(lookup: SignalCatalog = new SignalCatalog()) {
    this.lookup = lookup;
  }

  public resolve(name: string | undefined): ResolvedSignal {
    const chosen: string = name ?? DEFAULT_SIGNAL;
    const signal: NodeJS.Signals | undefined = this.lookup.signalFor(chosen);
    if (typeof signal === 'undefined') {
      throw new FsError(`Unknown signal: ${chosen}.`, 'invalid');
    }
    return {
      name: chosen,
      signal,
    };
  }
}
