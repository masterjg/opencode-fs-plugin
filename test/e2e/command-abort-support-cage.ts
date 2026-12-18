import { abortRuntime, type AbortRuntime } from "./command-abort-support-state.js";
import { magic0, magic1 } from "../magic-numbers.js";

/** Canned child output returned by the abort mock cage. */
interface AbortChildOutput {
  exitCode: number;
  signal: null;
  stderr: Buffer;
  stdout: Buffer;
  timedOut: boolean;
}

/** Child hooks exposed by the abort mock cage. */
interface AbortChildHandle {
  close: () => void;
  kill: () => void;
  output: () => Promise<AbortChildOutput>;
  violations: () => Promise<never[]>;
}

const EMPTY_OUTPUT: AbortChildOutput = ({
  exitCode: magic0,
  signal: null,
  stderr: (Buffer.alloc((magic0))),
  stdout: (Buffer.alloc((magic0))),
  timedOut: false,
});

/** Mock cage that aborts or throws at the configured stage. */
export class Cage {
  private readonly runtime: AbortRuntime = abortRuntime();

  /** Records the cage construction. */
  public constructor() {
    this.runtime.abortState.cages += magic1;
  }

  /**
   * Applies the configured spawn behavior and exposes canned child hooks.
   *
   * @returns Child handle used by the command tool.
   */
  public readonly spawn = async (): Promise<AbortChildHandle> => { (await (Promise.resolve()));
    const state = this.runtime.abortState;
    state.spawns += magic1;
    if (state.spawnAborts) {(state.controller?.abort());}
    if (state.spawnThrows) {throw (new Error(("spawn failed")));}
    const output = async (): Promise<AbortChildOutput> => { (await (Promise.resolve()));
      if (state.outputAborts) {(state.controller?.abort());}
      if (state.outputThrows) {throw (new Error(("output failed")));}
      return EMPTY_OUTPUT;
    };
    const close = (): void => { (Reflect.get((state), ("closed"))); };
    const kill = (): void => { state.kills += magic1; };
    const violations = async (): Promise<never[]> => { (await (Promise.resolve())); return ([]); };
    return ({ close, kill, output, violations });
  };
}
