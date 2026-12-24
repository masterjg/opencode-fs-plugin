import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type FaultRuntime,
  faultRuntime,
} from './fault-proxy.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { makeRoot } from '../helpers.js';
import { mv } from '../magic-numbers.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { Sandbox } from '../../src/core/sandbox.js';

type Content = DeepReadonly<string | Buffer>;
type Entry = DeepReadonly<[string, string | Buffer]>;
type EntryMap = DeepReadonly<Readonly<Record<string, string | Buffer>>>;

export interface SetupResult {
  readonly root: string;
  readonly sb: Sandbox;
}

/** Builds a response body stream from fixed chunks. */
export const streamFor = function streamFor(
  chunks: DeepReadonly<readonly Buffer[]>,
  failCancel: boolean,
): ReadableStream<Uint8Array> {
  let index: number = mv('magic0');
  return new ReadableStream<Uint8Array>({
    cancel(): void {
      if (failCancel) {
        throw new Error('cancel failed');
      }
    },
    pull(controller: DeepReadonly<ReadableStreamDefaultController<Uint8Array>>): void {
      const chunk: DeepReadonly<Buffer> | undefined = chunks[index];
      if (chunk === NO_VALUE) {
        controller.close();
        return;
      }
      index += mv('magic1');
      controller.enqueue(chunk);
    },
  });
};

/** Writes one file under a root. */
export const putFile = async (root: string, name: string, content: Content = 'x'): Promise<string> => {
  const full: string = path.join(root, name);
  await fs.writeFile(full, content);
  return full.slice();
};

/** Writes several files under a root. */
export const writeFiles = async (root: string, entryMap: EntryMap): Promise<void> => {
  const pairs: readonly Entry[] = Object.entries(entryMap);
  const writeOne = async ([name, content]: Entry): Promise<string> => await putFile(
    root,
    name,
    content,
  );
  await Promise.all(pairs.map(writeOne));
};

/** Builds empty mutable fault state. */
export const emptyState = (): Pick<FaultRuntime, 'faults' | 'fetchResponses' | 'roots'> => ({
  faults: [],
  fetchResponses: [],
  roots: [],
});

/** Creates the fixture root and sandbox for one test. */
export const setupSandbox = async function setupSandbox(): Promise<SetupResult> {
  const created: string = await makeRoot('fs-tool-fault-');
  const root: string = created;
  const sb: Sandbox = await Sandbox.create(root);
  faultRuntime().roots.push(root);
  const result: SetupResult = { root, sb };
  return result;
};
