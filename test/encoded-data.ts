import type { DeepReadonly } from '../src/core/readonly.js';

/** Checks whether a value is a non-array object. */
export const isRecord = function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
};

/** Decodes embedded base64 JSON data used by compact test tables. */
export const decodeBase64Json = function decodeBase64Json(text: string): unknown {
  const decoded: string = Buffer.from(text, 'base64').toString('utf8');
  return JSON.parse(decoded);
};

/** Decodes a base64 JSON object whose property values are strings. */
const decodeStringMap = (text: string): ReadonlyMap<string, string> => {
  const raw: unknown = decodeBase64Json(text);
  if (isRecord(raw)) {
    const entries: [string, string][] = Object.entries(raw).map(
      ([key, value]: readonly [string, unknown]): [string, string] => {
        if (typeof value !== 'string') {
          throw new TypeError(`encoded value for ${key} must be a string`);
        }
        return [key, value];
      },
    );
    return new Map<string, string>(entries);
  }
  throw new TypeError('encoded data must be an object');
};

/** Decodes a string map whose values are decimal numbers. */
export const decodeNumberMap = function decodeNumberMap(text: string): ReadonlyMap<string, number> {
  const entries: [string, number][] = [...decodeStringMap(text)].map(
    ([key, value]: readonly [string, string]): [string, number] => [key, Number(value)],
  );
  return new Map<string, number>(entries);
};

/** Looks up a required entry in an encoded constant map. */
export const requiredValue = function requiredValue<T extends string | number>(
  values: DeepReadonly<ReadonlyMap<string, T>>,
  name: string,
): T {
  const value: T | undefined = values.get(name);
  if (typeof value === 'undefined') {
    throw new RangeError(`unknown test constant: ${name}`);
  }
  return value;
};
