import * as path from 'node:path';
import {
  type Failure,
  failure,
  markerScript,
  source,
} from './command-support-cli-fixture.js';
import { pathExists, type RunSpecResult } from '../helpers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import type { EnvFileSource } from '../../src/core/env-file.js';
import { expect } from 'vitest';
import { mv } from '../magic-numbers.js';
import { runNode } from './command-support-cli-runner.js';
import type { Sandbox } from '../../src/core/sandbox.js';

type EnvContextLike = DeepReadonly<{ root: string; sb: Sandbox }>;

/** A failed env-file command run and its spawn marker path. */
export interface EnvFailure extends Failure {
  readonly marker: string;
}

interface EnvReadSpec {
  readonly context: EnvContextLike;
  readonly file: string;
  readonly markerName: string;
}

interface EnvRejectSpec extends EnvReadSpec {
  readonly code: string;
}

/** Creates the marker path and pending command run for one env file. */
const envFileRun = function envFileRun(
  spec: Readonly<EnvReadSpec>,
): { readonly marker: string; readonly run: Promise<RunSpecResult<unknown>> } {
  const marker: string = path.join(spec.context.root, spec.markerName);
  return {
    marker,
    run: runNode(
      spec.context.sb,
      markerScript(marker),
      { commandEnvFiles: [source(spec.file)] },
    ),
  };
};

/** Runs a command with a failing env file and returns the failure and marker. */
export const failEnvFile = async (
  request: Readonly<{
    context: EnvContextLike;
    file: string;
    markerName: string;
  }>,
): Promise<EnvFailure> => {
  const {
    context,
    file,
    markerName,
  } = request;
  const entry = envFileRun({
    context,
    file,
    markerName,
  });
  const outcome: Failure = await failure(async (): Promise<RunSpecResult<unknown>> => await entry.run);
  return {
    error: outcome.error,
    marker: entry.marker,
    message: outcome.message,
  };
};

/** Builds ordered env-file sources for a two-file env case. */
export const twoFileSources = function twoFileSources(one: string, two: string): EnvFileSource[] {
  return [source(one, mv('magic0')), source(two, mv('magic1'))];
};

/** Asserts that a failed env-file run left no spawn marker behind. */
export const expectNoMarker = async (outcome: EnvFailure): Promise<void> => {
  expect(await pathExists(outcome.marker)).toBe(false);
};

/** Runs a command with an env file expected to reject with one code. */
export const rejectEnvFile = async (spec: Readonly<EnvRejectSpec>): Promise<string> => {
  const entry = envFileRun(spec);
  await expect(entry.run).rejects.toMatchObject({ code: spec.code });
  return entry.marker;
};
