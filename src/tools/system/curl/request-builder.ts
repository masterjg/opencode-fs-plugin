import type { Input as CurlInput } from '@/tools/system/curl/input.js';
import type { Method as CurlMethod } from '@/tools/system/curl/method.js';
import type { Request as CurlRequest } from '@/tools/system/curl/request.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { Ro } from '@/core/readonly/ro.js';

const BODY_FIELD = 'body';

const CONTENT_TYPE = 'content-type';

const GET_METHOD = 'GET';

const HEAD_METHOD = 'HEAD';

const JSON_FIELD = 'json';

/**
 * Validates curl input and builds the outgoing request description.
 */
export class RequestBuilder {
  private readonly bodyField: typeof BODY_FIELD = BODY_FIELD;

  private readonly contentType: string = CONTENT_TYPE;

  private readonly getMethod: CurlMethod = GET_METHOD;

  private readonly headMethod: CurlMethod = HEAD_METHOD;

  private readonly jsonField: typeof JSON_FIELD = JSON_FIELD;

  /**
   * Prepares the configured value.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
  public prepare(input: Ro<CurlInput>): CurlRequest {
    const method: CurlMethod = this.methodFor(input);
    const headers: Record<string, string> = { ...input.headers };
    if (typeof input.json === 'undefined') {
      return {
        body: input.body,
        headers,
        method,
      };
    }
    const body: string = JSON.stringify(input.json);
    if (!this.hasContentType(headers)) {
      headers[this.contentType] = 'application/json';
    }
    return {
      body,
      headers,
      method,
    };
  }

  /**
   * Checks the body condition.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
  private hasBody(input: Ro<CurlInput>): boolean {
    return typeof input[this.bodyField] !== 'undefined'
      || typeof input[this.jsonField] !== 'undefined';
  }

  /**
   * Checks the content type condition.
   *
   * @param headers The headers input.
   * @returns The resulting value.
   */
  private hasContentType(headers: Ro<Record<string, string>>): boolean {
    return Object.keys(headers).some(
      (key: string): boolean => key.toLowerCase() === this.contentType,
    );
  }

  /**
   * Handles the method for operation.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
  private methodFor(input: Ro<CurlInput>): CurlMethod {
    if (typeof input.body !== 'undefined' && typeof input.json !== 'undefined') {
      throw new FsError('body and json are mutually exclusive.', 'invalid');
    }
    const method: CurlMethod = input.method ?? this.getMethod;
    if (this.hasBody(input) && (method === this.getMethod || method === this.headMethod)) {
      throw new FsError(`${method} does not accept a request body.`, 'invalid');
    }
    return method;
  }
}
