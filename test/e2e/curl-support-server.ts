import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http';
import { errorOf, withProperty } from '../values.js';
import {
  NUMBER_200,
  NUMBER_404,
  NUMBER_5000,
} from '../numbers.js';
import {
  NUMBER_302,
  NUMBER_303,
  NUMBER_400,
  TEN,
  TWENTY,
  ZERO,
} from '../../src/core/numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { NO_VALUE } from '../../src/core/absent.js';

const bodies: Map<string, string> = new Map<string, string>();

type Handler = (request: DeepReadonly<IncomingMessage>, response: DeepReadonly<ServerResponse>) => void;
type CustomHandler = (response: DeepReadonly<ServerResponse>, request: DeepReadonly<IncomingMessage>) => void;

interface Reply {
  readonly body?: string | Buffer;
  readonly headers?: Record<string, string>;
  readonly status: number;
}

const redirect = function redirect(location: string, status: number = NUMBER_302): Reply {
  return { headers: { location }, status };
};

const textReply = function textReply(body: string, status: number = NUMBER_200): Reply {
  return { ...{ body, headers: { ...withProperty('content-type', 'text/plain') } }, ...{ status } };
};

const BINARY_BODY: Buffer = Buffer.from('0001fffe', 'hex');

const binaryReply = function binaryReply(): Reply {
  return {
    ...{ body: BINARY_BODY, headers: { ...withProperty('content-type', 'application/octet-stream') } },
    ...{ status: NUMBER_200 },
  };
};

const REPLIES: Readonly<Record<string, Reply>> = {
  ...withProperty('/bad-location', redirect('http://[bad')),
  ...withProperty('/bad-scheme', redirect('ftp://example.com/file')),
  ...withProperty('/big', textReply('0123456789'.repeat(TEN))),
  ...withProperty('/binary', binaryReply()),
  ...withProperty('/json', {
    ...{ body: JSON.stringify({ ok: true }), headers: { ...withProperty('content-type', 'application/json') } },
    ...{ status: NUMBER_200 },
  }),
  ...withProperty('/loop', redirect('/loop')),
  ...withProperty('/notfound', textReply('nope\n', NUMBER_404)),
  ...withProperty('/notfound-big', textReply('x'.repeat(NUMBER_5000), NUMBER_404)),
  ...withProperty('/notfound-empty', { status: NUMBER_404 }),
  ...withProperty('/redirect', redirect('/text')),
  ...withProperty('/redirect-303', redirect('/text', NUMBER_303)),
  ...withProperty('/text', {
    ...{
      body: 'hello world\n',
      headers: { ...withProperty('content-type', 'text/plain'), ...withProperty('x-test', 'yes') },
    },
    ...{ status: NUMBER_200 },
  }),
};

const CUSTOM: Readonly<Record<string, CustomHandler>> = {
  ...withProperty('/broken', (response: DeepReadonly<ServerResponse>): void => {
    response.writeHead(NUMBER_200, {
      ...withProperty('content-length', '100'),
      ...withProperty('content-type', 'text/plain'),
    });
    response.flushHeaders();
    response.write('partial');
    setTimeout((): void => {
      response.destroy();
    }, TWENTY);
  }),
  ...withProperty('/echo', (response: DeepReadonly<ServerResponse>, request: DeepReadonly<IncomingMessage>): void => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: DeepReadonly<Buffer>): void => {
      chunks.push(chunk);
    });
    request.on('end', (): void => {
      bodies.set('echo', Buffer.concat(chunks).toString('utf8'));
      response.writeHead(NUMBER_200, { ...withProperty('content-type', 'application/json') });
      response.end(
        JSON.stringify({
          ...{ body: bodies.get('echo'), contentType: request.headers['content-type'] ?? null },
          ...{ method: request.method },
        }),
      );
    });
  }),
  ...withProperty('/slow', (response: DeepReadonly<ServerResponse>): void => {
    setTimeout((): void => {
      response.writeHead(NUMBER_200, { ...withProperty('content-type', 'text/plain') });
      response.end('slow\n');
    }, NUMBER_400);
  }),
};

/** Dispatches a request to its fixed or custom route handler. */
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
  response.writeHead(NUMBER_200, { ...withProperty('content-type', 'text/plain') });
  response.end('head\n');
};

/** Starts the fixture HTTP server on an ephemeral loopback port. */
export const startCurlServer = async (): Promise<{ base: string; server: Server }> => {
  const server: Server = createServer(
    (request: DeepReadonly<IncomingMessage>, response: DeepReadonly<ServerResponse>): void => {
      route(request, response);
    },
  );
  await new Promise<void>((resolve: () => void): void => {
    server.listen(
      ZERO,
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

/** Closes the fixture HTTP server. */
export const stopCurlServer = async (server: DeepReadonly<Server>): Promise<void> => {
  const closed: Promise<void> = new Promise((
    resolve: () => void,
    reject: (reason?: unknown) => void,
  ): void => {
    server.close((error: DeepReadonly<Error | undefined>): void => {
      if (error === NO_VALUE) {
        resolve();
      } else {
        reject(errorOf(error));
      }
    });
  });
  await closed;
};
