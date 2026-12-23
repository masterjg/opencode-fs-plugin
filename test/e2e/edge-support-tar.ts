import * as tar from 'tar-stream';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { NO_VALUE } from '../../src/core/absent.js';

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
