import * as os from 'node:os';
import { mv } from '../magic-numbers.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { numberOf } from '../values.js';

/** Reports whether two leading octets form an RFC 1918 address. */
const isPrivatePair = (first: number, second: number): boolean => {
  const classA: boolean = first === mv('magic10');
  const classB: boolean = first === mv('magic192') && second === mv('magic168');
  const classC: boolean = first === mv('magic172') && second >= mv('magic16') && second <= mv('magic31');
  return classA || classB || classC;
};

/** Reports whether an address is RFC 1918 only. */
export const isPrivateIPv4 = (address: string): boolean => {
  const octets: number[] = address.split('.').map((part: string): number => Number(part));
  if (octets.length !== mv('magic4') || octets.some((octet: number): boolean => !Number.isInteger(octet))) {
    return false;
  }
  return isPrivatePair(numberOf(octets[mv('magic0')], 'octet'), numberOf(octets[mv('magic1')], 'octet'));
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
