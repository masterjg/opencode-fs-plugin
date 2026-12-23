import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import * as tar from 'tar-stream';
import {
  type AnySpec,
  type CaseContext,
  type ToolCase,
  toolCase,
} from '../cases.js';
import {
  makeSandbox,
  runSpec,
  type RunSpecOptions,
  type RunSpecResult,
} from '../helpers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import { NO_VALUE } from '../../src/core/absent.js';
import { runtimeRoots } from '../setup-runtime.js';
import { Sandbox } from '../../src/core/sandbox.js';
import type { ToolSpec } from '../../src/core/types.js';

/** Fixture entry: file content, a directory, or a symbolic link target. */
export type Fixture = string | Buffer | null | { readonly symlink: string };

/** Fixture entries keyed by sandbox-relative path. */
export type Fixtures = Readonly<Record<string, Fixture>>;

/** One expected failing call with its stable error code. */
export type ErrnoCase = readonly [
  AnySpec,
  unknown,
  string,
];

/** Cross-device move destination for this process. */
export const MOVED: string = path.join(os.tmpdir(), `fs-plugin-moved-${process.pid}`);

/** Cross-device trash data directory for this process. */
export const TRASH_DATA: string = path.join(os.tmpdir(), `fs-plugin-trash-${process.pid}`);

/**
 * Creates an empty sandbox for one case.
 *
 * @returns The fixture context.
 */
export const setup = async (): Promise<CaseContext> => await makeSandbox();

/**
 * Creates a sandbox rooted on another filesystem for one case.
 *
 * @returns The fixture context.
 */
export const shmSetup = async function shmSetup(): Promise<CaseContext> {
  const root: string = await fs.mkdtemp('/dev/shm/fs-plugin-test-');
  runtimeRoots().push(root);
  const sb: Sandbox = await Sandbox.create(root);
  return { root, sb };
};

/**
 * Writes fixture entries below a sandbox root.
 *
 * @param root - Sandbox root.
 * @param entries - Relative paths mapped to fixture entries.
 * @returns Resolves once every entry exists.
 */
export const seed = async function seed(root: string, entries: DeepReadonly<Fixtures>): Promise<void> {
  await Promise.all(
    Object.entries(entries).map(async ([name, value]: readonly [string, DeepReadonly<Fixture>]): Promise<void> => {
      const target: string = path.join(root, name);
      await fs.mkdir(path.dirname(target), { recursive: true });
      if (value === null) {
        await fs.mkdir(target, { recursive: true });
      } else if (typeof value === 'string') {
        await fs.writeFile(target, value);
      } else if ('symlink' in value) {
        await fs.symlink(value.symlink, target);
      } else {
        await fs.writeFile(target, Buffer.from(value));
      }
    }),
  );
};

/**
 * Returns a fixture hook that seeds entries below the sandbox root.
 *
 * @param entries - Relative paths mapped to fixture entries.
 * @returns The fixture hook.
 */
export const seeded
  = (entries: DeepReadonly<Fixtures>): (context: DeepReadonly<CaseContext>) => Promise<void> =>
    async ({ root }: DeepReadonly<CaseContext>): Promise<void> =>
      await seed(root, entries);

/** Input for an error case row. */
export interface ErrorCaseInput {
  readonly before: NonNullable<ToolCase['before']>;
  readonly error: string;
  readonly input: unknown;
  readonly name: string;
  readonly spec: AnySpec;
}

/**
 * Builds a tool case that expects a stable error code.
 *
 * @param spec - Case fields.
 * @returns The case row.
 */
export const errorCase = function errorCase(spec: ErrorCaseInput): ToolCase {
  return toolCase(
    spec.name,
    spec.spec,
    spec.input,
    { before: spec.before, error: spec.error },
  );
};

/**
 * Asserts that a tool run rejects with a stable error code.
 *
 * @param spec - Tool under test.
 * @param input - Raw tool input.
 * @param sb - Target sandbox.
 * @param code - Expected stable error code.
 * @param options - Optional run options.
 * @returns Resolves when the rejection matches.
 */
export const fails = async function fails<I>(
  spec: DeepReadonly<ToolSpec<I>>,
  input: unknown,
  sb: DeepReadonly<Sandbox>,
  code: string,
  options: DeepReadonly<RunSpecOptions> = {},
): Promise<void> {
  await expect(runSpec(
    spec,
    input,
    sb,
    options,
  )).rejects.toMatchObject({ code });
};

/**
 * Asserts that every listed call rejects with its expected code.
 *
 * @param sb - Target sandbox.
 * @param cases - Tool, raw input and expected code triples.
 * @returns Resolves once every rejection matches.
 */
export const failAll = async function failAll(
  sb: DeepReadonly<Sandbox>,
  cases: DeepReadonly<readonly ErrnoCase[]>,
): Promise<void> {
  await eachSequential(cases, async ([
    spec,
    input,
    code,
  ]): Promise<void> => {
    await fails(
      spec,
      input,
      sb,
      code,
    );
  });
};

/**
 * Returns the text written to stdout by a run.
 *
 * @param run - Completed tool run.
 * @returns Decoded stdout.
 */
export const stdoutOf = function stdoutOf<I>(run: DeepReadonly<RunSpecResult<I>>): string {
  return run.result.stdout.toString();
};

/**
 * Builds a tar stream from header and body pairs.
 *
 * Each pair is one tar header plus its optional file body.
 *
 * @param entries - Archive members.
 * @returns The tar bytes.
 */
export const tarBytes = async function tarBytes(
  entries: DeepReadonly<readonly (readonly [Partial<tar.Header> & { name: string }, string?])[]>,
): Promise<Buffer> {
  await Promise.resolve();
  const pack: tar.Pack = tar.pack();
  for (const [header, body] of entries) {
    if (body === NO_VALUE) {
      pack.entry(header);
    } else {
      pack.entry(header, body);
    }
  }
  pack.finalize();
  const chunks: Buffer[] = [];
  for await (const chunk of pack) {
    if (!(chunk instanceof Uint8Array)) {
      throw new TypeError('unexpected tar chunk');
    }
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
};
