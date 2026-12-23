import {
  bodyChunks,
  collectBody,
  writeChunkFully,
} from './curl-body.js';
import {
  type ErrorMapper,
  SNIPPET_BYTES,
  type StatusCheck,
} from './curl-types.js';
import {
  NUMBER_300,
  NUMBER_400,
  ZERO,
} from '../core/numbers.js';
import type { DeepReadonly } from '../core/readonly.js';
import { download } from './curl-download.js';
import { FsError } from '../core/errors.js';

export {
  collectBody,
  download,
  writeChunkFully,
};

/**
 * Reads a short body snippet from a failed response.
 *
 * @param response - Failed response.
 * @param mapError - Request error mapper.
 * @returns Trimmed body text.
 */
const readSnippet = async (response: DeepReadonly<Response>, mapError: ErrorMapper): Promise<string> => {
  const chunks: Buffer[] = [];
  let total: number = 0;
  for await (const chunk of bodyChunks(response, mapError)) {
    chunks.push(chunk);
    total += chunk.length;
    if (total >= SNIPPET_BYTES) {
      break;
    }
  }
  return Buffer.concat(chunks).subarray(ZERO, SNIPPET_BYTES)
    .toString('utf8')
    .trim();
};

/** @param check - @returns */
const manualRedirect = (input: DeepReadonly<StatusCheck['input']>, status: number): boolean => {
  const follows: boolean = input.followRedirects ?? true;
  const isRedirect: boolean = status >= NUMBER_300 && status < NUMBER_400;
  return !follows && isRedirect;
};

const statusErrorText = (response: DeepReadonly<Response>, finalUrl: string, snippet: string): string => {
  const base: string = [
    `HTTP ${String(response.status)}`,
    response.statusText,
    `for ${finalUrl}`,
  ].join(' ');
  return snippet.length > ZERO ? `${base}: ${snippet}` : base;
};

/**
 * Rejects unsuccessful HTTP responses.
 *
 * @param check - Status check fields.
 * @returns Resolves once the status is accepted.
 */
export const assertHttpStatus = async ({
  response,
  finalUrl,
  input,
  mapError,
}: DeepReadonly<StatusCheck>): Promise<void> => {
  if (response.ok || manualRedirect(input, response.status) || !(input.failOnError ?? true)) {
    return;
  }
  const snippet: string = await readSnippet(response, mapError);
  throw new FsError(statusErrorText(
    response,
    finalUrl,
    snippet,
  ), 'io');
};
