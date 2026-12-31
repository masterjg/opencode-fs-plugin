const PID_MAIN = 42;

const PID_SECOND = 43;

const PID_THIRD = 44;

const PID_MISSING = 999;

const UID_MAIN = 1000;

const UID_SECOND = 1001;

const UID_NONE = 4242;

const PAGE_SIZE = 4096;

const RSS_PAGES = 256;

const RSS_PAGES_LOW = 64;

const RSS_PAGES_MID = 128;

const RSS_BYTES = RSS_PAGES * PAGE_SIZE;

const RSS_BYTES_LOW = RSS_PAGES_LOW * PAGE_SIZE;

const RSS_BYTES_MID = RSS_PAGES_MID * PAGE_SIZE;

const START_TIME_MAIN = 12345;

const START_TIME_EARLY = 100;

const START_TIME_LATE = 100200;

const DELAY_MS = 5000;

const WAIT_TIMEOUT = 600000;

const DEFAULT_TIMEOUT = 600000;

const COMMAND_MAIN = 'node app.js';

const COMMAND_SECOND = 'sleep 60';

const COMMAND_THIRD = 'worker';

const PASSWD_MAIN = 'root:x:0:0:root:/root:/bin/bash\ntester:x:1000:1000::/home/tester:/bin/bash\n';

/**
 * Shared numeric and textual process-test constants.
 */
export const values = {
  commandMain: COMMAND_MAIN,
  commandSecond: COMMAND_SECOND,
  commandThird: COMMAND_THIRD,
  defaultTimeout: DEFAULT_TIMEOUT,
  delayMs: DELAY_MS,
  pageSize: PAGE_SIZE,
  passwdMain: PASSWD_MAIN,
  pidMain: PID_MAIN,
  pidMissing: PID_MISSING,
  pidSecond: PID_SECOND,
  pidThird: PID_THIRD,
  rssBytes: RSS_BYTES,
  rssBytesLow: RSS_BYTES_LOW,
  rssBytesMid: RSS_BYTES_MID,
  rssPages: RSS_PAGES,
  rssPagesLow: RSS_PAGES_LOW,
  rssPagesMid: RSS_PAGES_MID,
  startTimeEarly: START_TIME_EARLY,
  startTimeLate: START_TIME_LATE,
  startTimeMain: START_TIME_MAIN,
  uidMain: UID_MAIN,
  uidNone: UID_NONE,
  uidSecond: UID_SECOND,
  waitTimeout: WAIT_TIMEOUT,
};
