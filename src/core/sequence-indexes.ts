const FIRST = 0;

const NEXT = 1;

const NOT_FOUND = -1;

const PREVIOUS = -1;

/**
 * Reusable positions and offsets for sequence algorithms.
 */
export class SequenceIndexes {
  /**
   * First zero-based index.
   */
  public static readonly first = FIRST;

  /**
   * Offset to the next item.
   */
  public static readonly next = NEXT;

  /**
   * Sentinel returned when a search finds nothing.
   */
  public static readonly notFound = NOT_FOUND;

  /**
   * Offset to the previous item or last position.
   */
  public static readonly previous = PREVIOUS;
}
