/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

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
