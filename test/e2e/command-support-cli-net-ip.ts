import * as os from 'node:os';
import {
  magic0,
  magic1,
  magic10,
  magic16,
  magic168,
  magic172,
  magic192,
  magic31,
  magic4,
} from '../magic-numbers.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { numberOf } from '../values.js';

/**
 * Reports whether two leading octets form an RFC 1918 address.
 *
 * @param first - First octet.
 * @param second - Second octet.
 * @returns Whether the pair is private.
 */
const isPrivatePair = (first: number, second: number): boolean => {
  const classA: boolean = first === magic10;
  const classB: boolean = first === magic192 && second === magic168;
  const classC: boolean = first === magic172 && second >= magic16 && second <= magic31;
  return classA || classB || classC;
};

/**
 * Reports whether an address is RFC 1918 only.
 *
 * @param address - Dotted IPv4 address.
 * @returns Whether the address is private.
 */
export const isPrivateIPv4 = (address: string): boolean => {
  const octets: number[] = address.split('.').map((part: string): number => Number(part));
  if (octets.length !== magic4 || octets.some((octet: number): boolean => !Number.isInteger(octet))) {
    return false;
  }
  return isPrivatePair(numberOf(octets[magic0], 'octet'), numberOf(octets[magic1], 'octet'));
};

/**
 * Finds the first non-internal RFC 1918 address.
 *
 * @returns The address, or undefined when the host has none.
 */
const privateIPv4 = (): string | undefined => {
  const infos: os.NetworkInterfaceInfo[] = [];
  for (const list of Object.values(os.networkInterfaces())) {
    if (list !== NO_VALUE) {
      infos.push(...list);
    }
  }
  for (const info of infos) {
    if (info.family === 'IPv4' && !info.internal && isPrivateIPv4(info.address)) {
      return info.address;
    }
  }
  return NO_VALUE;
};

/** First private IPv4 address of the host, when one exists. */
export const PRIVATE_IPV4: string | undefined = privateIPv4();
