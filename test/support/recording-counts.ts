const INITIAL_RECORDED_EVENT_COUNT = 0;

const EVENTS_PER_RECORDED_CALL = 1;

/**
 * Start and step values for counters that record test double events.
 */
export class RecordingCounts {
  /**
   * Counter value before any recorded event.
   */
  public static readonly initial = INITIAL_RECORDED_EVENT_COUNT;

  /**
   * Counter increase for one recorded event.
   */
  public static readonly perEvent = EVENTS_PER_RECORDED_CALL;
}
