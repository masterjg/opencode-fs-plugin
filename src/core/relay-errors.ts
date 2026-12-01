/** A malformed or unsupported frame; the connection is closed. */
export class RelayProtocolError extends Error {
  /**
   * @param {string} message
   */
  constructor(message: string) {
    super(message);
    this.name = "RelayProtocolError";
  }
}
