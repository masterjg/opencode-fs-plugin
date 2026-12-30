import type { Ro } from '@/core/readonly/ro.js';

interface ResponseOptions {
  readonly headers?: Readonly<Record<string, string>>;
  readonly status?: number;
  readonly statusText?: string;
}

type StreamController = Ro<ReadableStreamDefaultController<Uint8Array>>;

const HTTP_FOUND = 302;

/**
 * Handles the headers operation.
 *
 * @param entries The entries input.
 * @returns The resulting value.
 */
const headers = (
  entries: readonly (readonly [string, string])[],
): Record<string, string> => Object.fromEntries(entries);

/**
 * Handles the response for operation.
 *
 * @param body The body input.
 * @param options The options input.
 * @returns The resulting value.
 */
const responseFor = (
  body: string | Ro<ReadableStream<Uint8Array>> | null,
  options: Ro<ResponseOptions>,
): Response => new Response(body, {
  ...typeof options.headers === 'undefined' ? {} : { headers: options.headers },
  ...typeof options.status === 'undefined' ? {} : { status: options.status },
  ...typeof options.statusText === 'undefined' ? {} : { statusText: options.statusText },
});

/**
 * Handles the text operation.
 *
 * @param body The body input.
 * @param options The options input.
 * @returns The resulting value.
 */
const text = (body: string, options: Ro<ResponseOptions> = {}): Response => responseFor(
  body,
  options,
);

/**
 * Handles the redirect operation.
 *
 * @param location The location input.
 * @param status The status input.
 * @param body The body input.
 * @returns The resulting value.
 */
const redirect = (
  location: string,
  status: number = HTTP_FOUND,
  body: string | null = null,
): Response => responseFor(body, {
  headers: { location },
  status,
});

/**
 * Builds a response from a stream starter callback.
 *
 * @param start The stream starter input.
 * @param options The options input.
 * @returns The resulting value.
 */
const responseWithBody = (
  start: (controller: StreamController) => void,
  options: Ro<ResponseOptions>,
): Response => responseFor(new ReadableStream<Uint8Array>({ start }), options);

/**
 * Handles the stream operation.
 *
 * @param chunks The chunks input.
 * @param options The options input.
 * @returns The resulting value.
 */
const stream = (
  chunks: readonly Ro<Uint8Array>[],
  options: Ro<ResponseOptions> = {},
): Response => responseWithBody(
  (controller: StreamController): void => {
    for (const chunk of chunks) {
      controller.enqueue(Buffer.from(chunk));
    }
    controller.close();
  },
  options,
);

/**
 * Handles the failing stream operation.
 *
 * @param error The error input.
 * @param options The options input.
 * @returns The resulting value.
 */
const failingStream = (
  error: Ro<Error>,
  options: Ro<ResponseOptions> = {},
): Response => responseWithBody(
  (controller: StreamController): void => {
    controller.error(error);
  },
  options,
);

/**
 * Handles the cancel failing redirect operation.
 *
 * @param location The location input.
 * @param status The status input.
 * @returns The resulting value.
 */
const cancelFailingRedirect = (location: string, status: number): Response => {
  const body: ReadableStream<Uint8Array> = new ReadableStream({
    /**
     * Handles the cancel operation.
     */
    cancel(): never {
      throw new Error('cancel failed');
    },
  });
  return responseFor(body, {
    headers: { location },
    status,
  });
};

/**
 * Shared fake HTTP response fixtures for curl tests.
 */
export const curlResponseSupport = {
  cancelFailingRedirect,
  failingStream,
  headers,
  redirect,
  stream,
  text,
};
