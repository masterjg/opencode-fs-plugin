import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { type Fault, faultRuntime } from './fault-proxy.js';
import {
  magic0,
  magic1,
} from '../magic-numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { makeRoot } from '../helpers.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { Sandbox } from '../../src/core/sandbox.js';

type Content = DeepReadonly<string | Buffer>;
type Entry = DeepReadonly<[string, string | Buffer]>;

/** Builds a response body stream from fixed chunks. */
export const streamFor = function streamFor(
  chunks: DeepReadonly<readonly Buffer[]>,
  failCancel: boolean,
): ReadableStream<Uint8Array> {
  let index: number = magic0;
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
      index += magic1;
      controller.enqueue(chunk);
    },
  });
};

/** Removes tracked temporary roots. */
export const cleanRoots = async (roots: readonly string[]): Promise<void> => {
  await Promise.all(
    roots.map(async (root: string): Promise<void> => await fs.rm(root, { force: true, recursive: true })),
  );
};

/** Writes one file under a root. */
export const putFile = async (root: string, name: string, content: Content = 'x'): Promise<string> => {
  const target: string = path.join(root, name);
  await fs.writeFile(target, content);
  return target;
};

/** Writes several files under a root. */
export const writeFiles = async (
  root: string,
  entries: DeepReadonly<Readonly<Record<string, string | Buffer>>>,
): Promise<void> => {
  await Promise.all(
    Object.entries(entries).map(
      async ([name, content]: Entry): Promise<string> => await putFile(
        root,
        name,
        content,
      ),
    ),
  );
};

/** Creates the fixture root and sandbox for one test. */
export const setupSandbox = async (): Promise<{ root: string; sb: Sandbox }> => {
  const root: string = await makeRoot('fs-tool-fault-');
  const sb: Sandbox = await Sandbox.create(root);
  faultRuntime().roots.push(root);
  return { root, sb };
};

/** Builds empty mutable fault state. */
export const emptyState = (): {
  faults: Fault[];
  fetchResponses: Response[];
  roots: string[];
} => ({
  faults: [],
  fetchResponses: [],
  roots: [],
});
