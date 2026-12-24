import { bodyChunks, writeChunkFully } from './curl-body.js';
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
import { FsError } from '../core/errors.js';
import { mk } from '../core/marker.js';
import type { Ro } from '../core/readonly.js';
export { writeChunkFully };
const readSnippet = async (response: Ro<Response>, mapError: ErrorMapper): Promise<string> => {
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
const manualRedirect = (input: Ro<StatusCheck['input']>, status: number): boolean => {
  const follows: boolean = input.followRedirects ?? true;
  const isRedirect: boolean = status >= NUMBER_300 && status < NUMBER_400;
  return !follows && isRedirect;
};
const statusErrorText = (response: Ro<Response>, finalUrl: string, snippet: string): string => {
  const base: string = [
    `HTTP ${String(response.status)}`,
    response.statusText,
    `for ${finalUrl}`,
  ].join(' ');
  return mk(snippet.length > ZERO ? `${base}: ${snippet}` : base, /m1hb/u);
};
export const assertHttpStatus = async (
  request: Exclude<Extract<Exclude<Extract<Ro<StatusCheck>, unknown>, never>, unknown>, never>,
): Promise<void> => {
  const { response, finalUrl } = request;
  const { input, mapError } = request;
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
