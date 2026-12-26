import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { AnySpec, CaseContext } from '../cases.js';
import {
  makeSandbox,
  runSpec,
  type RunSpecResult,
} from '../helpers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';

/** One tool invocation used by fixture helpers. */
interface ArchiveCall {
  readonly input: unknown;
  readonly spec: AnySpec;
}

/** One create/list/extract round-trip fixture. */
export interface Trip {
  readonly contains: string;
  readonly create: ArchiveCall;
  readonly extract: ArchiveCall;
  readonly files: Record<string, string>;
  readonly list: ArchiveCall;
  readonly output: { readonly content: string; readonly path: string };
}

type Context = DeepReadonly<CaseContext>;
type SandboxRef = DeepReadonly<CaseContext['sb']>;
type Files = DeepReadonly<Record<string, string>>;
type TripView = DeepReadonly<Trip>;
type RuntimeCall = readonly [AnySpec, unknown];

/** Creates an empty sandbox. */
export const setup = async (): Promise<CaseContext> => await makeSandbox();

const callSpec = async (sb: SandboxRef, [spec, input]: RuntimeCall): Promise<RunSpecResult<unknown>> => {
  const pending = runSpec(
    spec,
    input,
    sb,
  );
  return await Promise.resolve(pending);
};

const invokeSpec = async function invokeSpec(sb: SandboxRef, call: RuntimeCall): Promise<RunSpecResult<unknown>> {
  return await callSpec(sb, call);
};

export { invokeSpec as runCall };

/** Asserts one tool spec/input pair rejects with a code. */
export const rejectCall = async (
  sb: SandboxRef,
  spec: Readonly<{ call: RuntimeCall; code: string }>,
): Promise<void> => {
  const pending = callSpec(sb, spec.call);
  await expect(pending).rejects.toMatchObject({ code: spec.code });
};

/** Writes fixture files below a root. */
export const seed = async (
  { files, root }: Readonly<{ files: Files; root: string }>,
): Promise<void> => {
  const names: readonly string[] = Object.keys(files);
  await Promise.all(names.map(async (name: string): Promise<void> => {
    const target: string = path.join(root, name);
    const content: string = files[name] ?? '';
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(
      target,
      content,
      'utf8',
    );
  }));
};

type RoundTripRequest = Readonly<{ context: Context; trip: TripView }>;

/** Runs one create/list/extract round trip. */
export const roundTrip = async ({ context, trip }: RoundTripRequest): Promise<void> => {
  const { root, sb }: CaseContext = context;
  await seed({ files: trip.files, root });
  await callSpec(sb, [trip.create.spec, trip.create.input]);
  const listed = await callSpec(sb, [trip.list.spec, trip.list.input]);
  expect(listed.result.stdout.toString()).toContain(trip.contains);
  await fs.mkdir(path.join(root, 'out'), { recursive: true });
  await callSpec(sb, [trip.extract.spec, trip.extract.input]);
  expect(await fs.readFile(path.join(root, trip.output.path), 'utf8')).toBe(trip.output.content);
};
