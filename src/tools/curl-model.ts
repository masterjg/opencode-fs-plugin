import type {
  Algorithm,
  ErrorMapper,
  Input,
  Method,
} from './curl-types.js';
import type { DeepReadonly } from '../core/readonly.js';
import type { RunContext } from '../core/types.js';

export interface Checksum {
  algorithm: Algorithm;
  digest: string;
}
export interface Digests {
  checksum: string | undefined;
  sha256: string;
}
export interface Hashers {
  digests: () => Digests;
  update: (chunk: DeepReadonly<Buffer>) => void;
}
export interface Metadata {
  headers: Record<string, string>;
  method: Method;
  output: string | null;
  status: number;
  statusText: string;
  url: string;
}
export interface PreparedRequest {
  body: string | undefined;
  headers: Record<string, string>;
  method: Method;
}
export interface Collected extends Digests {
  body: Buffer;
}
export interface Downloaded extends Collected {
  bytes: number;
}
export interface WriteHandle {
  write: (
    buffer: DeepReadonly<Buffer>,
    offset: number,
    length: number,
  ) => Promise<{ bytesWritten: number }>;
}
export interface RequestOptions {
  body?: string;
  followRedirects: boolean;
  headers: Record<string, string>;
  mapError: ErrorMapper;
  maxRedirects: number;
  method: string;
  signal: AbortSignal;
}
export interface RequestResult {
  finalUrl: string;
  response: Response;
}
export interface RedirectState {
  body: string | undefined;
  headers: Record<string, string>;
  method: string;
  next: URL;
}
export interface RequestCursor {
  readonly body: string | undefined;
  readonly current: URL;
  readonly headers: Record<string, string>;
  readonly method: string;
  readonly redirects: number;
}
export interface StatusCheck {
  readonly finalUrl: string;
  readonly input: Input;
  readonly mapError: ErrorMapper;
  readonly response: Response;
}
export interface Delivery {
  readonly ctx: RunContext;
  readonly finalUrl: string;
  readonly input: Input;
  readonly mapError: ErrorMapper;
  readonly method: Method;
  readonly response: Response;
}
export interface DownloadPlan {
  readonly checksum: Checksum | undefined;
  readonly full: string;
  readonly reader: BodyReader;
}

/** A response body read with its error mapper and optional byte cap. */
export interface BodyReader {
  readonly mapError: ErrorMapper;
  readonly maxBytes: number | undefined;
  readonly response: Response;
}
