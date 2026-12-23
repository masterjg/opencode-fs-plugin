import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { AnySpec, CaseContext } from '../cases.js';
import { makeSandbox, runSpec } from '../helpers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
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
type CreateCall = DeepReadonly<ArchiveCall>;
type TripView = DeepReadonly<Trip>;

/**
 * Creates an empty sandbox.
 *
 * @returns The fixture context.
 */
export const setup = async function setup(): Promise<CaseContext> {
  return await makeSandbox();
};

/**
 * Writes fixture files below a root.
 *
 * @param root - Sandbox root.
 * @param files - Relative path to content.
 */
export const seed = async (root: string, files: Files): Promise<void> => {
  await eachSequential(Object.entries(files), async ([name, content]): Promise<void> => {
    const target: string = path.join(root, name);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(
      target,
      content,
      'utf8',
    );
  });
};

/**
 * Seeds files and runs one create call.
 *
 * @param root - Sandbox root.
 * @param sb - Sandbox.
 * @param files - Files to seed.
 * @param create - Create call.
 */
export const seedCreate: (
  root: string,
  sb: SandboxRef,
  files: Files,
  create: CreateCall,
) => Promise<void>
  = async function seedCreate(root: string, sb: SandboxRef, files: Files, create: CreateCall): Promise<void> {
    await seed(root, files);
    const { input, spec }: CreateCall = create;
    await runSpec(
      spec,
      input,
      sb,
    );
  };

/**
 * Runs one create/list/extract round trip.
 *
 * @param context - Fixture context.
 * @param trip - Round-trip fixture.
 */
export const roundTrip: (context: Context, trip: TripView) => Promise<void> = async function roundTrip(
  context: Context,
  trip: TripView,
): Promise<void> {
  const { root, sb }: CaseContext = context;
  await seedCreate(
    root,
    sb,
    trip.files,
    trip.create,
  );
  const listed = await runSpec(
    trip.list.spec,
    trip.list.input,
    sb,
  );
  expect(listed.result.stdout.toString()).toContain(trip.contains);
  await fs.mkdir(path.join(root, 'out'), { recursive: true });
  await runSpec(
    trip.extract.spec,
    trip.extract.input,
    sb,
  );
  expect(await fs.readFile(path.join(root, trip.output.path), 'utf8')).toBe(trip.output.content);
};
