import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http';
import {
  magic0,
  magic0x00,
  magic0x01,
  magic0xfe,
  magic0xff,
  magic10,
  magic20,
  magic200,
  magic302,
  magic303,
  magic400,
  magic404,
  magic5000,
} from '../magic-numbers.js';
import {
  namedKey1,
  namedKey10,
  namedKey11,
  namedKey12,
  namedKey13,
  namedKey14,
  namedKey15,
  namedKey170,
  namedKey2,
  namedKey3,
  namedKey4,
  namedKey5,
  namedKey6,
  namedKey7,
  namedKey8,
  namedKey85,
  namedKey86,
  namedKey9,
} from '../named-keys.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { errorOf } from '../values.js';
import { NO_VALUE } from '../../src/core/absent.js';

const bodies: Map<string, string> = new Map<string, string>();

type Handler = (request: DeepReadonly<IncomingMessage>, response: DeepReadonly<ServerResponse>) => void;
type CustomHandler = (response: DeepReadonly<ServerResponse>, request: DeepReadonly<IncomingMessage>) => void;

interface Reply {
  readonly body?: string | Buffer;
  readonly headers?: Record<string, string>;
  readonly status: number;
}

const REPLIES: Readonly<Record<string, Reply>> = {
  [namedKey1]: { headers: { location: 'http://[bad' }, status: magic302 },
  [namedKey2]: { headers: { location: 'ftp://example.com/file' }, status: magic302 },
  [namedKey3]: {
    body: '0123456789'.repeat(magic10),
    headers: { [namedKey86]: 'text/plain' },
    status: magic200,
  },
  [namedKey4]: {
    body: Buffer.from([
      magic0x00,
      magic0x01,
      magic0xff,
      magic0xfe,
    ]),
    headers: { [namedKey86]: 'application/octet-stream' },
    status: magic200,
  },
  [namedKey7]: {
    body: JSON.stringify({ ok: true }),
    headers: { [namedKey86]: 'application/json' },
    status: magic200,
  },
  [namedKey8]: { headers: { location: '/loop' }, status: magic302 },
  [namedKey9]: {
    body: 'nope\n',
    headers: { [namedKey86]: 'text/plain' },
    status: magic404,
  },
  [namedKey10]: {
    body: 'x'.repeat(magic5000),
    headers: { [namedKey86]: 'text/plain' },
    status: magic404,
  },
  [namedKey11]: { status: magic404 },
  [namedKey12]: { headers: { location: '/text' }, status: magic302 },
  [namedKey13]: { headers: { location: '/text' }, status: magic303 },
  [namedKey15]: {
    body: 'hello world\n',
    headers: { [namedKey86]: 'text/plain', [namedKey170]: 'yes' },
    status: magic200,
  },
};

const CUSTOM: Readonly<Record<string, CustomHandler>> = {
  [namedKey5]: (response: DeepReadonly<ServerResponse>): void => {
    response.writeHead(magic200, { [namedKey85]: '100', [namedKey86]: 'text/plain' });
    response.flushHeaders();
    response.write('partial');
    setTimeout((): void => {
      response.destroy();
    }, magic20);
  },
  [namedKey6]: (response: DeepReadonly<ServerResponse>, request: DeepReadonly<IncomingMessage>): void => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: DeepReadonly<Buffer>): void => {
      chunks.push(chunk);
    });
    request.on('end', (): void => {
      bodies.set('echo', Buffer.concat(chunks).toString('utf8'));
      response.writeHead(magic200, { [namedKey86]: 'application/json' });
      response.end(
        JSON.stringify({
          body: bodies.get('echo'),
          contentType: request.headers['content-type'] ?? null,
          method: request.method,
        }),
      );
    });
  },
  [namedKey14]: (response: DeepReadonly<ServerResponse>): void => {
    setTimeout((): void => {
      response.writeHead(magic200, { [namedKey86]: 'text/plain' });
      response.end('slow\n');
    }, magic400);
  },
};

/**
 * Dispatches a request to its fixed or custom route handler.
 *
 * @param request - Incoming request.
 * @param response - Response to complete.
 */
const route: Handler = (request: DeepReadonly<IncomingMessage>, response: DeepReadonly<ServerResponse>): void => {
  const pathname: string = new URL(request.url ?? '/', 'http://127.0.0.1').pathname;
  const reply: Reply | undefined = REPLIES[pathname];
  if (reply !== NO_VALUE) {
    response.writeHead(reply.status, reply.headers);
    response.end(reply.body);
    return;
  }
  const custom: CustomHandler | undefined = CUSTOM[pathname];
  if (custom !== NO_VALUE) {
    custom(response, request);
    return;
  }
  response.writeHead(magic200, { [namedKey86]: 'text/plain' });
  response.end('head\n');
};

/**
 * Starts the fixture HTTP server on an ephemeral loopback port.
 *
 * @returns The base URL and server handle.
 */
export const startCurlServer = async (): Promise<{ base: string; server: Server }> => {
  const server: Server = createServer(
    (request: DeepReadonly<IncomingMessage>, response: DeepReadonly<ServerResponse>): void => {
      route(request, response);
    },
  );
  await new Promise<void>((resolve: () => void): void => {
    server.listen(
      magic0,
      '127.0.0.1',
      resolve,
    );
  });
  const address: ReturnType<Server['address']> = server.address();
  if (address === null || typeof address === 'string') {
    throw new Error('no server address');
  }
  return { base: `http://127.0.0.1:${address.port}`, server };
};

/**
 * Closes the fixture HTTP server.
 *
 * @param server - Server handle.
 * @returns Resolves once the server closes.
 */
export const stopCurlServer = async (server: DeepReadonly<Server>): Promise<void> => {
  await new Promise<void>((resolve: () => void, reject: (reason?: unknown) => void): void => {
    server.close((error: DeepReadonly<Error | undefined>): void => {
      if (error === NO_VALUE) {
        resolve();
      } else {
        reject(errorOf(error));
      }
    });
  });
};
