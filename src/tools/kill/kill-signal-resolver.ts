import { FsError } from '@/core/support/errors/fs-error.js';
import type { ResolvedSignal } from '@/tools/kill/resolved-signal.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { SignalCatalog } from '@/tools/shared/process/signal-catalog.js';
import type { SignalLookup } from '@/tools/shared/process/signal-lookup.js';
import type { SignalResolver } from '@/tools/kill/signal-resolver.js';

const DEFAULT_SIGNAL = 'TERM';

/** Resolves kill signal names using an injected signal catalog. */
export class KillSignalResolver implements SignalResolver {
  private readonly lookup: Ro<SignalLookup>;

  public constructor(lookup: Ro<SignalLookup> = new SignalCatalog()) {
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
