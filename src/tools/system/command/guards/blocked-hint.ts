
import type { Mode as NetworkMode } from '@/tools/system/command/network/mode.js';

const DISABLED_HINT: string = [
  'Networking is disabled in this sandbox. Approve the denied external path in',
  "the permission prompt and retry; proxied networking needs procage's egress proxy support on this host.",
].join(' ');

const PROXY_HINT: string = [
  'The sandbox denied a path or refused a network flow. Approve the denied path,',
  'or the refused resource in fs_command_network, and retry.',
].join(' ');

/**
 * Sandbox denial hint text for the active network mode.
 */
export class BlockedHint {
  private readonly disabledHint: string = DISABLED_HINT;

  private readonly proxyHint: string = PROXY_HINT;

  /**
   * Builds the configured value.
   *
   * @param mode The mode input.
   * @returns The resulting value.
   */
  public build(mode: NetworkMode): string {
    return mode === 'proxy' ? this.proxyHint : this.disabledHint;
  }
}
