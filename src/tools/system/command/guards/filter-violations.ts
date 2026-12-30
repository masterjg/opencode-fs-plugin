import type { Violation as CommandViolation } from '@/tools/system/command/guards/violation.js';
import type { Ro } from '@/core/readonly/ro.js';

const ABSOLUTE_PREFIX = '/';

const NETWORK_OPERATION = 'network-outbound';

const WRITE_KIND = 'write';

const INET_TARGET: RegExp = /AF_INET|AF_INET6/u;

/**
 * Keeps write path and network violations relevant to command reporting.
 */
export class FilterViolations {
  private readonly absolutePrefix: string = ABSOLUTE_PREFIX;

  private readonly inetTarget: RegExp = INET_TARGET;

  private readonly networkOperation: string = NETWORK_OPERATION;

  private readonly writeKind: string = WRITE_KIND;

  /**
   * Filters the configured value.
   *
   * @param violations The violations input.
   * @returns The resulting value.
   */
  public filter(violations: Ro<readonly CommandViolation[]>): CommandViolation[] {
    return violations.filter((violation: Ro<CommandViolation>): boolean => this.keeps(violation));
  }

  /**
   * Handles the keeps operation.
   *
   * @param violation The violation input.
   * @returns The resulting value.
   */
  private keeps(violation: Ro<CommandViolation>): boolean {
    if (violation.operation === this.networkOperation) {
      return true;
    }
    if (this.inetTarget.test(violation.target ?? '')) {
      return true;
    }
    return violation.kind === this.writeKind
      && violation.target !== null
      && violation.target.startsWith(this.absolutePrefix);
  }
}
