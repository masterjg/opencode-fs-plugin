const PRETTY_JSON_INDENT = 2;

/**
 * JSON serialization formatting shared by tool output builders.
 */
export class JsonFormatting {
  /**
   * Spaces per nesting level for pretty-printed JSON output.
   */
  public static readonly prettyIndent = PRETTY_JSON_INDENT;
}
