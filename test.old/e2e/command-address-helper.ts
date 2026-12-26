import type * as net from 'node:net';
import type { AddressInfo } from 'node:net';
import type { DeepReadonly } from '../../src/core/readonly.js';

/** Extracts the bound TCP address from a listening server. */
export const boundAddress = function boundAddress(
  server: DeepReadonly<net.Server>,
  message: string,
): AddressInfo {
  const bound: string | AddressInfo | null = server.address();
  if (bound === null || typeof bound === 'string') {
    throw new Error(message);
  }
  return bound;
};
