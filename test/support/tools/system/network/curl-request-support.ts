import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

interface FetchInitView {
  readonly body?: unknown;
  readonly headers?: unknown;
  readonly method?: string;
  readonly signal?: { readonly aborted: boolean } | null;
}

interface FetchRecord {
  readonly body: unknown;
  readonly headers: Readonly<Record<string, string>>;
  readonly method: string | undefined;
  readonly url: string;
}

interface ScriptedFetch {
  readonly fetch: Runtime['fetch'];
  readonly requests: FetchRecord[];
}

/**
 * Handles the header record operation.
 *
 * @param raw The raw input.
 * @returns The resulting value.
 */
const headerRecord = (raw: unknown): Record<string, string> => {
  const record: Record<string, string> = {};
  if (typeof raw !== 'object' || raw === null) {
    return record;
  }
  for (const key of Object.keys(raw)) {
    const value: unknown = Reflect.get(raw, key);
    if (typeof value === 'string') {
      record[key] = value;
    }
  }
  return record;
};

/**
 * Handles the url of operation.
 *
 * @param input The input argument.
 * @returns The resulting value.
 */
const urlOf = (input: unknown): string => {
  if (typeof input === 'string') {
    return input;
  }
  if (input instanceof URL) {
    return input.toString();
  }
  if (typeof input === 'object' && input !== null) {
    const url: unknown = Reflect.get(input, 'url');
    if (typeof url === 'string') {
      return url;
    }
  }
  return '';
};

/**
 * Handles the scripted operation.
 *
 * @param responses The responses input.
 * @returns The resulting value.
 */
const scripted = (responses: readonly Ro<Response>[]): ScriptedFetch => {
  const requests: FetchRecord[] = [];
  let index: number = SequenceIndexes.first;

  /**
   * Handles the fetch operation.
   *
   * @param input The input argument.
   * @param init The init input.
   * @returns The resulting value.
   */
  const fetch: Runtime['fetch'] = async (
    input: unknown,
    init?: Ro<FetchInitView>,
  ): Promise<Response> => {
    await Promise.resolve();
    requests.push({
      body: init?.body ?? null,
      headers: headerRecord(init?.headers),
      method: init?.method,
      url: urlOf(input),
    });
    const response: Response | undefined = responses[index];
    if (typeof response === 'undefined') {
      throw new Error('no scripted response');
    }
    index += SequenceIndexes.next;
    return response;
  };
  return { fetch, requests };
};

/**
 * Handles the failing operation.
 *
 * @param message The message input.
 * @returns The resulting value.
 */
const failing = (message: string): Runtime['fetch'] => async (): Promise<Response> => {
  await Promise.resolve();
  throw new Error(message);
};

/**
 * Handles the rejecting on abort operation.
 *
 * @param response The response input.
 * @returns The resulting value.
 */
const rejectingOnAbort = (response: Ro<Response>): Runtime['fetch'] => async (
  input: unknown,
  init?: Ro<FetchInitView>,
): Promise<Response> => {
  await Promise.resolve();
  const signal: Ro<{ readonly aborted: boolean }> | null | undefined = init?.signal;
  if (typeof signal !== 'undefined' && signal !== null && signal.aborted) {
    throw new Error(`aborted ${urlOf(input)}`);
  }
  return response;
};

/**
 * Shared scripted fetch request fixtures for curl tests.
 */
export const curlRequestSupport = {
  failing,
  rejectingOnAbort,
  scripted,
};
