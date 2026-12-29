import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { SequenceIndexes } from '@/core/support/sequence-indexes.js';

interface ResponseOptions {
  readonly headers?: Readonly<Record<string, string>>;
  readonly status?: number;
  readonly statusText?: string;
}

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

const HTTP_FOUND = 302;

const headers = (
  entries: readonly (readonly [string, string])[],
): Record<string, string> => Object.fromEntries(entries);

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

const responseFor = (
  body: string | Ro<ReadableStream<Uint8Array>> | null,
  options: Ro<ResponseOptions>,
): Response => new Response(body, {
  ...typeof options.headers === 'undefined' ? {} : { headers: options.headers },
  ...typeof options.status === 'undefined' ? {} : { status: options.status },
  ...typeof options.statusText === 'undefined' ? {} : { statusText: options.statusText },
});

const text = (body: string, options: Ro<ResponseOptions> = {}): Response => responseFor(
  body,
  options,
);

const redirect = (
  location: string,
  status: number = HTTP_FOUND,
  body: string | null = null,
): Response => responseFor(body, {
  headers: { location },
  status,
});

const stream = (
  chunks: readonly Ro<Uint8Array>[],
  options: Ro<ResponseOptions> = {},
): Response => {
  const body: ReadableStream<Uint8Array> = new ReadableStream({
    start(controller: Ro<ReadableStreamDefaultController<Uint8Array>>): void {
      for (const chunk of chunks) {
        controller.enqueue(Buffer.from(chunk));
      }
      controller.close();
    },
  });
  return responseFor(body, options);
};

const failingStream = (error: Ro<Error>, options: Ro<ResponseOptions> = {}): Response => {
  const body: ReadableStream<Uint8Array> = new ReadableStream({
    start(controller: Ro<ReadableStreamDefaultController<Uint8Array>>): void {
      controller.error(error);
    },
  });
  return responseFor(body, options);
};

const cancelFailingRedirect = (location: string, status: number): Response => {
  const body: ReadableStream<Uint8Array> = new ReadableStream({
    cancel(): never {
      throw new Error('cancel failed');
    },
  });
  return responseFor(body, {
    headers: { location },
    status,
  });
};

const scripted = (responses: readonly Ro<Response>[]): ScriptedFetch => {
  const requests: FetchRecord[] = [];
  let index: number = SequenceIndexes.first;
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

const failing = (message: string): Runtime['fetch'] => async (): Promise<Response> => {
  await Promise.resolve();
  throw new Error(message);
};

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

/** Shared fake HTTP response and fetch script fixtures for curl tests. */
export const curlFetchSupport = {
  cancelFailingRedirect,
  failing,
  failingStream,
  headers,
  redirect,
  rejectingOnAbort,
  scripted,
  stream,
  text,
};
