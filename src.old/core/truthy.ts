import { BIGINT_ZERO, ZERO } from './numbers.js';

const isPrimitive = function isPrimitive(value: unknown): value is string | number | bigint | boolean {
  return (
    typeof value === 'string' || typeof value === 'number' || typeof value === 'bigint' || typeof value === 'boolean'
  );
};
const primitiveTruthy = function primitiveTruthy(value: string | number | bigint | boolean): boolean {
  if (typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'string') {
    return value.length > ZERO;
  }
  if (typeof value === 'number') {
    return value !== ZERO && !Number.isNaN(value);
  }
  return value !== BIGINT_ZERO;
};
export const isTruthy = function isTruthy(value: unknown): boolean {
  if (typeof value === 'undefined' || value === null) {
    return false;
  }
  if (!isPrimitive(value)) {
    return true;
  }
  return primitiveTruthy(value);
};
