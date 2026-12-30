import { values as processValues } from '@support/tools/system/process/values.js';

const standardProcConfig = {
  passwd: processValues.passwdMain,
  processes: [
    {
      cmdline: processValues.commandMain,
      comm: 'node',
      pid: processValues.pidMain,
      rssPages: processValues.rssPages,
      startTime: processValues.startTimeMain,
      uid: processValues.uidMain,
    },
    {
      cmdline: processValues.commandSecond,
      comm: 'sleep',
      pid: processValues.pidSecond,
      rssPages: processValues.rssPagesMid,
      startTime: processValues.startTimeEarly,
      uid: processValues.uidSecond,
    },
    {
      comm: processValues.commandThird,
      pid: processValues.pidThird,
      rssPages: processValues.rssPagesLow,
      startTime: processValues.startTimeLate,
      uid: processValues.uidMain,
    },
  ],
};

/**
 * Shared synthetic proc scenarios used across process tool suites.
 */
export const scenarioSupport = {
  standardProcConfig,
};
