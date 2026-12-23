import * as fs from 'node:fs/promises';
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
} from 'vitest';
import { disposePluginSetup, setupPlugin } from './harness-plugin.js';
import { makePluginHarness, makeRoot } from '../helpers.js';
import { manifestProblems, registeredTools } from './gate-audit.js';
import type { ConformanceManifest } from './types.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { MANIFESTS } from './manifests/index.js';
import { NO_VALUE } from '../../src/core/absent.js';
import type { RegisteredTool } from './gate-schema.js';

let toolsByName: ReadonlyMap<string, RegisteredTool> = new Map();
let dispose: unknown = NO_VALUE;
let gateRoot: string = '';

beforeAll(async (): Promise<void> => {
  gateRoot = await makeRoot('fs-conformance-gate-');
  const harness = makePluginHarness(gateRoot);
  dispose = await setupPlugin(harness.context);
  toolsByName = registeredTools(harness.editor);
});

afterAll(async (): Promise<void> => {
  disposePluginSetup(dispose);
  await fs.rm(gateRoot, { force: true, recursive: true });
});

describe('conformance registry gate', (): void => {
  it('accounts for every registered tool', (): void => {
    const manifestNames: readonly string[] = MANIFESTS.map(
      (manifest: DeepReadonly<ConformanceManifest>): string => manifest.tool,
    );
    const registered: readonly string[] = [...toolsByName.keys()];
    expect(new Set(manifestNames).size).toBe(manifestNames.length);
    expect([...manifestNames].sort()).toEqual([...registered].sort());
  });

  it('enforces the manifest schema surface', (): void => {
    expect(manifestProblems(toolsByName)).toEqual([]);
  });
});
