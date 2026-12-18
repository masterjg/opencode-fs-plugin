import * as fs from "node:fs/promises";
import * as path from "node:path";
import type { AnySpec, CaseContext } from "../cases.js";
import { makeSandbox, runSpec } from "../helpers.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { eachSequential } from "../../src/core/sequential.js";
import { expect } from "vitest";

/** One tool invocation used by fixture helpers. */
export interface ArchiveCall {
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



/**
 * Creates an empty sandbox.
 *
 * @returns The fixture context.
 */
export const setup = ((async function setup(): Promise<CaseContext> {
  return await makeSandbox();
}));

/**
 * Writes fixture files below a root.
 *
 * @param root - Sandbox root.
 * @param files - Relative path to content.
 */
export const seed = ((async function seed(root: string, files: DeepReadonly<Record<string, string>>): Promise<void> {
  await eachSequential(Object.entries(files), async ([name, content]): Promise<void> => {
    const target: string = path.join(root, name);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, content, "utf8");
  });
}));

/**
 * Seeds files and runs one create call.
 *
 * @param root - Sandbox root.
 * @param sb - Sandbox.
 * @param files - Files to seed.
 * @param create - Create call.
 */
export const seedCreate = ((async function seedCreate(root: string, sb: DeepReadonly<CaseContext["sb"]>, files: DeepReadonly<Record<string, string>>, create: DeepReadonly<ArchiveCall>): Promise<void> {
  await seed(root, files);
  await runSpec(create.spec, create.input, sb);
}));

/**
 * Extracts into the out directory.
 *
 * @param root - Sandbox root.
 * @param sb - Sandbox.
 * @param extract - Extract call.
 */
export const extractOut = ((async function extractOut(root: string, sb: DeepReadonly<CaseContext["sb"]>, extract: DeepReadonly<ArchiveCall>): Promise<void> {
  await fs.mkdir(path.join(root, "out"), { recursive: true });
  await runSpec(extract.spec, extract.input, sb);
}));

/**
 * Runs one create/list/extract round trip.
 *
 * @param context - Fixture context.
 * @param trip - Round-trip fixture.
 */
export const roundTrip = ((async function roundTrip(context: DeepReadonly<CaseContext>, trip: DeepReadonly<Trip>): Promise<void> {
  const { root, sb }: CaseContext = context;
  await seedCreate(root, sb, trip.files, trip.create);
  const listed = await runSpec(trip.list.spec, trip.list.input, sb);
  expect(listed.result.stdout.toString()).toContain(trip.contains);
  await extractOut(root, sb, trip.extract);
  expect(await fs.readFile(path.join(root, trip.output.path), "utf8")).toBe(trip.output.content);
}));
