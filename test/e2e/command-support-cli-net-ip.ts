import * as os from 'node:os';
import {
  FOUR,
  NUMBER_31,
  ONE,
  SIXTEEN,
  TEN,
  ZERO,
} from '../../src/core/numbers.js';
import { NUMBER_168, NUMBER_172 } from '../numbers.js';
import { HEX_C0 } from '../../src/core/numbers-base.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { numberOf } from '../values.js';

/** Reports whether two leading octets form an RFC 1918 address. */
const isPrivatePair = (first: number, second: number): boolean => {
  const classA: boolean = first === TEN;
  const classB: boolean = first === HEX_C0 && second === NUMBER_168;
  const classC: boolean = first === NUMBER_172 && second >= SIXTEEN && second <= NUMBER_31;
  return classA || classB || classC;
};

/** Reports whether an address is RFC 1918 only. */
export const isPrivateIPv4 = (address: string): boolean => {
  const octets: number[] = address.split('.').map((part: string): number => Number(part));
  if (octets.length !== FOUR || octets.some((octet: number): boolean => !Number.isInteger(octet))) {
    return false;
  }
  return isPrivatePair(numberOf(octets[ZERO], 'octet'), numberOf(octets[ONE], 'octet'));
};

/** Finds the first non-internal RFC 1918 address. */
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
