import * as os from 'node:os';
import {
  type Probe,
  probeFor,
  probeText,
} from './batch1-system-support.js';
import { dateTool } from '../../src/tools/date.js';
import { expect } from 'vitest';
import { idTool } from '../../src/tools/id.js';
import { mv } from '../magic-numbers.js';
import { unameTool } from '../../src/tools/uname.js';
import { uptimeTool } from '../../src/tools/uptime.js';

const uid: string = String(process.getuid?.() ?? mv('magic0'));
const gid: string = String(process.getgid?.() ?? mv('magic0'));
const idProbe: ReturnType<typeof probeFor> = probeFor('identity', idTool);
const unameProbe = probeFor('system', unameTool);
const uptimeProbe: ReturnType<typeof probeFor> = probeFor('system', uptimeTool);
const dateProbe = probeFor('date', dateTool);
const LOAD_REGEX: RegExp = /^up .*load average: /u;

/** Probe rows for identity, system and date. */
export const ROWS_A: readonly Probe[] = [
  idProbe({}, (row): void => expect(probeText(row)).toContain(`uid=${uid}`)),
  idProbe({ only: 'user' }, (row): void => expect(probeText(row).trim()).toBe(uid)),
  idProbe({ only: 'group' }, (row): void => expect(probeText(row).trim()).toBe(gid)),
  idProbe({ only: 'groups' }, (row): void => expect(probeText(row).trim()
    .split(' ').length).toBeGreaterThan(mv('magic0'))),
  unameProbe({}, (row): void => expect(probeText(row)).toContain(os.hostname())),
  unameProbe({ kernel: true }, (row): void => expect(probeText(row).trim()).toBe(os.type())),
  unameProbe({ machine: true }, (row): void => expect(probeText(row).trim()).toBe(os.machine())),
  uptimeProbe({}, (row): void => expect(probeText(row)).toMatch(/^\d+\.\d{2} seconds/u)),
  uptimeProbe({ loadAverage: true, pretty: true }, (row): void => expect(probeText(row)).toMatch(LOAD_REGEX)),
  dateProbe({ utc: true, value: '@0' }, (row): void => expect(probeText(row)).toBe('1970-01-01T00:00:00.000Z\n')),
  dateProbe({ format: 'unix', value: '@0' }, (row): void => expect(probeText(row)).toBe('0\n')),
  dateProbe({ format: 'rfc', value: '@0' }, (row): void => expect(probeText(row)).toContain('Thu, 01 Jan 1970')),
  dateProbe({ format: 'date', value: '@0' }, (row): void => {
    expect(probeText(row).length).toBeGreaterThan(mv('magic0'));
  }),
  dateProbe({ value: '2020-01-02T03:04:05Z' }, (row): void => expect(probeText(row)).toMatch(/^2020-01-0[12]T/u)),
  dateProbe({ value: 'not-a-date' }, 'invalid'),
];
