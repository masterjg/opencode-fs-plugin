import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import type { AnySpec, CaseContext } from '../cases.js';
import type { BeforeHook, CheckHook } from '../case-builder.js';
import {
  bufferStream,
  makeSandbox,
  runSpec,
  type RunSpecOptions,
  type RunSpecResult,
} from '../helpers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { runtimeRoots } from '../setup-runtime.js';
import { Sandbox } from '../../src/core/sandbox.js';

export { tarBytes } from './edge-support-tar.js';

/** Fixture entry: content, a directory, or a symbolic link target. */
export type Fixture = string | Buffer | null | { readonly symlink: string };

/** Fixture entries keyed by sandbox-relative path. */
export type Fixtures = Readonly<Record<string, Fixture>>;

type SandboxView = DeepReadonly<Sandbox>;
type Options = DeepReadonly<RunSpecOptions>;

/** Cross-device move destination for this process. */
export const MOVED: string = path.join(os.tmpdir(), `fs-plugin-moved-${process.pid}`);

/** Cross-device trash data directory for this process. */
export const TRASH_DATA: string = path.join(os.tmpdir(), `fs-plugin-trash-${process.pid}`);

/** Creates an empty sandbox for one case. */
export const setup = async (): Promise<CaseContext> => await makeSandbox();

/** Creates a sandbox rooted on another filesystem for one case. */
export const shmSetup = async (prefix: string = '/dev/shm/fs-plugin-test-'): Promise<CaseContext> => {
  const root: string = await fs.mkdtemp(prefix);
  const sandbox: Sandbox = await Sandbox.create(root);
  runtimeRoots().push(root);
  return { ...{ root }, ...{ sb: sandbox } };
};

/** Writes fixture entries below a sandbox root. */
export const seed = async (
  ...args: readonly [string, DeepReadonly<Fixtures>]
): Promise<void> => {
  const [root, entries] = args;
  const writes: Promise<void>[] = Object.entries(entries).map(
    async ([name, value]: readonly [string, DeepReadonly<Fixture>]): Promise<void> => {
      const target: string = path.join(root, name);
      if (value === null) {
        await fs.mkdir(target, { recursive: true });
        return;
      }
      await fs.mkdir(path.dirname(target), { recursive: true });
      if (typeof value === 'string') {
        await fs.writeFile(target, value);
        return;
      }
      if ('symlink' in value) {
        await fs.symlink(value.symlink, target);
        return;
      }
      await fs.writeFile(target, Buffer.from(value));
    },
  );
  await Promise.all(writes);
};

/** Returns a fixture hook that seeds entries below the sandbox root. */
export type Hook = BeforeHook;

/** A check hook over a completed successful run. */
export type CheckFn = CheckHook;

export const seeded = (entries: DeepReadonly<Fixtures>): Hook => async (
  { root }: DeepReadonly<CaseContext>,
): Promise<void> => await seed(root, entries);

/** A sandbox-bound tool invocation helper. */
export type BoundRunner = (
  sb: SandboxView,
  input: unknown,
  options?: Options,
) => Promise<RunSpecResult<unknown>>;

/** Binds a tool spec to a sandbox-bound invocation helper. */
export const runnerFor = function runnerFor(spec: AnySpec): BoundRunner {
  return async (
    sb: SandboxView,
    input: unknown,
    options: Options = {},
  ): Promise<RunSpecResult<unknown>> => {
    const execute = runSpec;
    return await execute(
      spec,
      input,
      sb,
      { ...options },
    );
  };
};

/** A bound rejection helper for one sandbox and error code. */
export type Failer = (...args: readonly [AnySpec, unknown]) => Promise<void>;

/** Binds a sandbox and error code to a rejection assertion helper. */
export const failer = function failer(sb: SandboxView, code: string, options: Options = {}): Failer {
  return async function boundFailer(spec: AnySpec, input: unknown): Promise<void> {
    let outcome: unknown = null;
    try {
      await runSpec(
        spec,
        input,
        sb,
        options,
      );
    } catch (caught: unknown) {
      outcome = caught;
    }
    expect(outcome).toMatchObject({ code });
  };
};

/** Binds a sandbox to an invalid-argument stdin rejection helper. */
export const stdinFailer = (sb: SandboxView): Failer => async (spec: AnySpec, input: unknown): Promise<void> => {
  const options: Options = { stdin: bufferStream('x') };
  await failer(
    sb,
    'invalid',
    options,
  )(spec, input);
};

/** Returns the text written to stdout by a run. */
export const stdoutOf = function stdoutOf<I>(run: DeepReadonly<RunSpecResult<I>>): string {
  const bytes: Buffer = run.result.stdout;
  return bytes.toString('utf8');
};
