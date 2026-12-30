
const SIGNAL_ENTRIES: readonly (readonly [string, NodeJS.Signals])[] = [
  ['CHLD', 'SIGCHLD'],
  ['CONT', 'SIGCONT'],
  ['HUP', 'SIGHUP'],
  ['INT', 'SIGINT'],
  ['KILL', 'SIGKILL'],
  ['QUIT', 'SIGQUIT'],
  ['STOP', 'SIGSTOP'],
  ['TERM', 'SIGTERM'],
  ['USR1', 'SIGUSR1'],
  ['USR2', 'SIGUSR2'],
];

/**
 * Signal catalog mapping supported Linux signal names to Node signals.
 */
export class SignalCatalog {
  private readonly signals: ReadonlyMap<string, NodeJS.Signals>;

  public constructor() {
    this.signals = new Map<string, NodeJS.Signals>(SIGNAL_ENTRIES);
  }

  /**
   * Handles the signal for operation.
   *
   * @param name The name input.
   * @returns The resulting value.
   */
  public signalFor(name: string): NodeJS.Signals | undefined {
    return this.signals.get(name);
  }
}
