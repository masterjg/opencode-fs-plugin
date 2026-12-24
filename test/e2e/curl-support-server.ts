import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http';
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
import { mv } from '../magic-numbers.js';
import { NO_VALUE } from '../../src/core/absent.js';

const bodies: Map<string, string> = new Map<string, string>();

type Handler = (request: DeepReadonly<IncomingMessage>, response: DeepReadonly<ServerResponse>) => void;
type CustomHandler = (response: DeepReadonly<ServerResponse>, request: DeepReadonly<IncomingMessage>) => void;

interface Reply {
  readonly body?: string | Buffer;
  readonly headers?: Record<string, string>;
  readonly status: number;
}

const redirect = function redirect(location: string, status: number = mv('magic302')): Reply {
  return { headers: { location }, status };
};

const textReply = function textReply(body: string, status: number = mv('magic200')): Reply {
  return { ...{ body, headers: { [namedKey86]: 'text/plain' } }, ...{ status } };
};

const BINARY_BODY: Buffer = Buffer.from('0001fffe', 'hex');

const binaryReply = function binaryReply(): Reply {
  return {
    ...{ body: BINARY_BODY, headers: { [namedKey86]: 'application/octet-stream' } },
    ...{ status: mv('magic200') },
  };
};

const REPLIES: Readonly<Record<string, Reply>> = {
  [namedKey1]: redirect('http://[bad'),
  [namedKey2]: redirect('ftp://example.com/file'),
  [namedKey3]: textReply('0123456789'.repeat(mv('magic10'))),
  [namedKey4]: binaryReply(),
  [namedKey7]: {
    ...{ body: JSON.stringify({ ok: true }), headers: { [namedKey86]: 'application/json' } },
    ...{ status: mv('magic200') },
  },
  [namedKey8]: redirect('/loop'),
  [namedKey9]: textReply('nope\n', mv('magic404')),
  [namedKey10]: textReply('x'.repeat(mv('magic5000')), mv('magic404')),
  [namedKey11]: { status: mv('magic404') },
  [namedKey12]: redirect('/text'),
  [namedKey13]: redirect('/text', mv('magic303')),
  [namedKey15]: {
    ...{ body: 'hello world\n', headers: { [namedKey86]: 'text/plain', [namedKey170]: 'yes' } },
    ...{ status: mv('magic200') },
  },
};

const CUSTOM: Readonly<Record<string, CustomHandler>> = {
  [namedKey5]: (response: DeepReadonly<ServerResponse>): void => {
    response.writeHead(mv('magic200'), { [namedKey85]: '100', [namedKey86]: 'text/plain' });
    response.flushHeaders();
    response.write('partial');
    setTimeout((): void => {
      response.destroy();
    }, mv('magic20'));
  },
  [namedKey6]: (response: DeepReadonly<ServerResponse>, request: DeepReadonly<IncomingMessage>): void => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: DeepReadonly<Buffer>): void => {
      chunks.push(chunk);
    });
    request.on('end', (): void => {
      bodies.set('echo', Buffer.concat(chunks).toString('utf8'));
      response.writeHead(mv('magic200'), { [namedKey86]: 'application/json' });
      response.end(
        JSON.stringify({
          ...{ body: bodies.get('echo'), contentType: request.headers['content-type'] ?? null },
          ...{ method: request.method },
        }),
      );
    });
  },
  [namedKey14]: (response: DeepReadonly<ServerResponse>): void => {
    setTimeout((): void => {
      response.writeHead(mv('magic200'), { [namedKey86]: 'text/plain' });
      response.end('slow\n');
    }, mv('magic400'));
  },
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
  response.writeHead(mv('magic200'), { [namedKey86]: 'text/plain' });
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
      mv('magic0'),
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
