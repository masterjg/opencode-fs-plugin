import { AsyncLocalStorage } from 'node:async_hooks';
import type { Ro } from '../support/readonly/ro.js';
import type { Runtime } from './runtime.js';
import type { RuntimeScope } from './runtime-scope.js';

/** Async-context runtime scope backed by Node AsyncLocalStorage. */
export class AsyncRuntimeScope implements RuntimeScope {
  private readonly fallback: Runtime;

  private readonly storage: AsyncLocalStorage<Runtime>;

  public constructor(fallback: Ro<Runtime>) {
    this.fallback = fallback;
    this.storage = new AsyncLocalStorage<Runtime>();
  }

  public current(): Runtime {
    return this.storage.getStore() ?? this.fallback;
  }

  public run<T>(runtime: Ro<Runtime>, task: () => T): T {
    return this.storage.run(runtime, task);
  }
}
