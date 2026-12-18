import { abortRuntime, type AbortRuntime } from "./command-abort-support-state.js";
import { magic1 } from "../magic-numbers.js";

/** Mock relay control server that aborts or throws on start, and counts closes. */
export class RelayControlServer {
  private readonly runtime: AbortRuntime = abortRuntime();

  /**
   * Records the close call.
   *
   * @returns Resolved promise.
   */
  public readonly close = async (): Promise<void> => { await Promise.resolve();
    this.runtime.abortState.closed += magic1;
  };

  /**
   * Aborts or throws according to the running scenario.
   *
   * @returns Fake control socket path.
   */
  public readonly start = async (): Promise<string> => { await Promise.resolve();
    const state = this.runtime.abortState;
    if (state.startAborts) {state.controller?.abort();}
    if (state.startThrows) {throw new Error("relay start failed");}
    return "/tmp/fake-relay.sock";
  };
}
