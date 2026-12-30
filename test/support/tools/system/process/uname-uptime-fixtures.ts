import { TimeUnits } from '@/core/time-units.js';
import type { Info as UnameInfo } from '@/tools/system/uname/info.js';
import type { Reader as UnameReader } from '@/tools/system/uname/reader.js';

const FIRST_LOAD_AVERAGE = 1;

const SECOND_LOAD_AVERAGE = 2;

const THIRD_LOAD_AVERAGE = 3;

const LOAD_AVERAGE_COUNT = 3;

const PLURAL_UNIT_COUNT = 2;

const MINUTE = TimeUnits.secondsPerMinute;

const HOUR = TimeUnits.secondsPerHour;

const DAY = TimeUnits.secondsPerDay;

const TWO_DAYS = PLURAL_UNIT_COUNT * DAY;

const TWO_HOURS = PLURAL_UNIT_COUNT * HOUR;

const TWO_MINUTES = PLURAL_UNIT_COUNT * MINUTE;

const UNAME: UnameInfo = {
  kernel: 'Linux',
  machine: 'x86_64',
  nodename: 'host',
  release: '6.0',
  version: '#1',
};

const LOAD: readonly number[] = [
  FIRST_LOAD_AVERAGE,
  SECOND_LOAD_AVERAGE,
  THIRD_LOAD_AVERAGE,
];

const UNAME_READER: UnameReader = {
  /**
   * Implements the configured callback.
   *
   * @returns The resulting value.
   */
  read: (): UnameInfo => UNAME,
};

const PRETTY_CASES: readonly (readonly [number, string])[] = [
  [MINUTE, 'up 1 minute'],
  [HOUR + MINUTE, 'up 1 hour, 1 minute'],
  [DAY + HOUR + MINUTE, 'up 1 day, 1 hour, 1 minute'],
  [TWO_DAYS + TWO_HOURS + TWO_MINUTES, 'up 2 days, 2 hours, 2 minutes'],
];

/**
 * Shared uname and uptime reader test fixtures.
 */
export const unameUptimeFixtures = {
  hour: HOUR,
  load: LOAD,
  loadAverageCount: LOAD_AVERAGE_COUNT,
  minute: MINUTE,
  prettyCases: PRETTY_CASES,
  uname: UNAME,
  unameReader: UNAME_READER,
};
