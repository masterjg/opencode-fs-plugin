import type {
  Algorithm,
  ErrorMapper,
  Input,
  Method,
} from './curl-types.js';
import type { Buf } from '../core/readonly.js';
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
  update: (chunk: Buf) => void;
}
export type Metadata = { headers: Record<string, string>; method: Method }
  & { output: string | null; status: number }
  & { statusText: string; url: string };
export type PreparedRequest = { body: string | undefined; headers: Record<string, string> }
  & { method: Method };
export interface Collected extends Digests {
  body: Buffer;
}
export interface Downloaded extends Collected {
  bytes: number;
}
export interface WriteHandle {
  write: (
    buffer: Buf,
    offset: number,
    length: Extract<Exclude<Extract<number, unknown>, never>, unknown>,
  ) => Promise<{ bytesWritten: number }>;
}
export type RequestOptions = { body?: string; followRedirects: boolean }
  & { headers: Record<string, string>; mapError: ErrorMapper }
  & { maxRedirects: number; method: string }
  & { signal: AbortSignal };
export interface RequestResult {
  finalUrl: string;
  response: Response;
}
export type RedirectState = { body: string | undefined; headers: Record<string, string> }
  & { method: string; next: URL };
export type RequestCursor = { readonly body: string | undefined; readonly current: URL }
  & { readonly headers: Record<string, string>; readonly method: string }
  & { readonly redirects: number };
export type StatusCheck = { readonly finalUrl: string; readonly input: Input }
  & { readonly mapError: ErrorMapper; readonly response: Response };
export type Delivery = { readonly ctx: RunContext; readonly finalUrl: string }
  & { readonly input: Input; readonly mapError: ErrorMapper }
  & { readonly method: Method; readonly response: Response };
export type DownloadPlan = { readonly checksum: Checksum | undefined; readonly full: string }
  & { readonly reader: BodyReader };
export type BodyReader = { readonly mapError: ErrorMapper; readonly maxBytes: number | undefined }
  & { readonly response: Response };
