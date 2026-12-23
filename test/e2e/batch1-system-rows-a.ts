import * as os from 'node:os';
import { type Probe, probe } from './batch1-system-support.js';
import { dateTool } from '../../src/tools/date.js';
import { expect } from 'vitest';
import { idTool } from '../../src/tools/id.js';
import { magic0 } from '../magic-numbers.js';
import { unameTool } from '../../src/tools/uname.js';
import { uptimeTool } from '../../src/tools/uptime.js';

/** Probe rows for identity, system and date. */
export const ROWS_A: readonly Probe[] = [
  probe(
    'identity',
    idTool,
    {},
    (renamed1): void => expect(renamed1.result.stdout.toString()).toContain(`uid=${process.getuid?.() ?? magic0}`),
  ),
  probe(
    'identity',
    idTool,
    { only: 'user' },
    (renamed2): void => expect(renamed2.result.stdout.toString().trim()).toBe(String(process.getuid?.() ?? magic0)),
  ),
  probe(
    'identity',
    idTool,
    { only: 'group' },
    (renamed3): void => expect(renamed3.result.stdout.toString().trim()).toBe(String(process.getgid?.() ?? magic0)),
  ),
  probe('identity', idTool, { only: 'groups' }, (renamed4): void => expect(renamed4.result.stdout.toString().trim()
    .split(' ').length).toBeGreaterThan(magic0)),
  probe(
    'system',
    unameTool,
    {},
    (renamed5): void => expect(renamed5.result.stdout.toString()).toContain(os.hostname()),
  ),
  probe(
    'system',
    unameTool,
    { kernel: true },
    (renamed6): void => expect(renamed6.result.stdout.toString().trim()).toBe(os.type()),
  ),
  probe(
    'system',
    unameTool,
    { machine: true },
    (renamed7): void => expect(renamed7.result.stdout.toString().trim()).toBe(os.machine()),
  ),
  probe(
    'system',
    uptimeTool,
    {},
    (renamed8): void => expect(renamed8.result.stdout.toString()).toMatch(/^\d+\.\d{2} seconds/u),
  ),
  probe(
    'system',
    uptimeTool,
    { loadAverage: true, pretty: true },
    (renamed9): void => expect(renamed9.result.stdout.toString()).toMatch(/^up .*load average: /u),
  ),
  probe(
    'date',
    dateTool,
    { utc: true, value: '@0' },
    (renamed10): void => expect(renamed10.result.stdout.toString()).toBe('1970-01-01T00:00:00.000Z\n'),
  ),
  probe(
    'date',
    dateTool,
    { format: 'unix', value: '@0' },
    (renamed11): void => expect(renamed11.result.stdout.toString()).toBe('0\n'),
  ),
  probe(
    'date',
    dateTool,
    { format: 'rfc', value: '@0' },
    (renamed12): void => expect(renamed12.result.stdout.toString()).toContain('Thu, 01 Jan 1970'),
  ),
  probe(
    'date',
    dateTool,
    { format: 'date', value: '@0' },
    (renamed13): void => expect(renamed13.result.stdout.toString().length).toBeGreaterThan(magic0),
  ),
  probe(
    'date',
    dateTool,
    { value: '2020-01-02T03:04:05Z' },
    (renamed14): void => expect(renamed14.result.stdout.toString()).toMatch(/^2020-01-0[12]T/u),
  ),
  probe(
    'date',
    dateTool,
    { value: 'not-a-date' },
    'invalid',
  ),
];
