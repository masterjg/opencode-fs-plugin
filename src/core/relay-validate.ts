import { HEX_20, HEX_7F } from "./numbers-base.js";
import { NEGATIVE_ONE, NUMBER_65535, ONE, SIX, ZERO } from "./numbers.js";
import { isIP } from "node:net";
import { RELAY_MAX_FRAME } from "./relay-wire.js";
import { RelayProtocolError } from "./relay-errors.js";

const HOST_LABEL: RegExp = /^[A-Za-z0-9_](?:[A-Za-z0-9_-]*[A-Za-z0-9_])?$/u;
const PORT_TEXT: RegExp = /^\d{1,5}$/u;
/**
 * @param value - Decimal port text.
 * @returns True when the text parses to a usable port number.
 */
const isPort = function isPort(value: string): boolean {
  if (!PORT_TEXT.test(value)) {return false;}
  const port: number = Number(value);
  return port >= ONE && port <= NUMBER_65535;
};

/**
 * @param host - Host name that may carry one trailing root dot.
 * @returns True when every dot-separated label is valid.
 */
const isHostName = function isHostName(host: string): boolean {
  const trimmed: string = host.endsWith(".") ? host.slice(ZERO, NEGATIVE_ONE) : host;
  if (trimmed.length === ZERO) {return false;}
  return trimmed.split(".").every((label: string) : boolean => HOST_LABEL.test(label));
};

/**
 * Validates a bracketed IPv6 literal, optionally followed by a port.
 *
 * @param resource - Raw bracketed resource.
 * @returns True for a valid bracketed form.
 */
const isBracketedResource = function isBracketedResource(resource: string): boolean {
  const end: number = resource.indexOf("]");
  if (end < ZERO) {return false;}
  if (isIP(resource.slice(ONE, end)) !== SIX) {return false;}
  const rest: string = resource.slice(end + ONE);
  if (rest.length === ZERO) {return true;}
  if (!rest.startsWith(":")) {return false;}
  return isPort(rest.slice(ONE));
};

/**
 * Validates a bare host name or IP literal, optionally followed by a port.
 *
 * @param resource - Raw host resource.
 * @returns True for a valid bare form.
 */
const isHostResource = function isHostResource(resource: string): boolean {
  const firstColon: number = resource.indexOf(":");
  if (firstColon === NEGATIVE_ONE) {return isHostName(resource);}
  if (firstColon !== resource.lastIndexOf(":")) {return isIP(resource) === SIX;}
  if (!isPort(resource.slice(firstColon + ONE))) {return false;}
  return isHostName(resource.slice(ZERO, firstColon));
};

/**
 * A resource is a DNS name, IP literal, or HTTP Host (optionally host:port).
 * IPv6 literals may be bare or bracketed for the Host form. Wildcards, glob
 * metacharacters, malformed brackets, invalid ports and other URI syntax are
 * rejected before they can reach a wildcard-aware permission layer.
 *
 * @param resource - Resource string from a DECIDE_REQ payload.
 * @returns True when the resource is safe to hand to the permission layer.
 */
export const isRelayResource = function isRelayResource(resource: string): boolean {
  if (resource.startsWith("[")) {return isBracketedResource(resource);}
  if (resource.includes("[") || resource.includes("]")) {return false;}
  return isHostResource(resource);
};

/**
 * Rejects a payload length outside the frame bound.
 *
 * @param length - Payload length in bytes.
 * @returns Nothing; an out-of-range length throws.
 */
export const assertFrameLength = function assertFrameLength(length: number): void {
  if (length === ZERO || length > RELAY_MAX_FRAME) {
    throw new RelayProtocolError(`relay frame length out of range: ${String(length)}`);
  }
};
/**
 * True when a resource contains whitespace or a control character.
 *
 * @param resource - Decoded resource string.
 * @returns True when any character is whitespace or a control code.
 */
export const hasForbiddenResourceChar = function hasForbiddenResourceChar(resource: string): boolean {
  for (let index: number = 0; index < resource.length; index += ONE) {
    const code: number = resource.charCodeAt(index);
    if (code <= HEX_20 || code === HEX_7F) {return true;}
  }
  return false;
};
