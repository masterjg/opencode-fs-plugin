import type { CommandViolation } from './command-violation.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { ViolationListFilter } from './violation-list-filter.js';

const ABSOLUTE_PREFIX = '/';
const NETWORK_OPERATION = 'network-outbound';
const INET_TARGET: RegExp = /AF_INET|AF_INET6/u;

/** Keeps path and network violations relevant to command reporting. */
export class FilterViolations implements ViolationListFilter {
  private readonly absolutePrefix: string = ABSOLUTE_PREFIX;

  private readonly inetTarget: RegExp = INET_TARGET;

  private readonly networkOperation: string = NETWORK_OPERATION;

  public filter(violations: Ro<readonly CommandViolation[]>): CommandViolation[] {
    return violations.filter((violation: Ro<CommandViolation>): boolean => this.keeps(violation));
  }

  private keeps(violation: Ro<CommandViolation>): boolean {
    if (violation.operation === this.networkOperation) {
      return true;
    }
    if (violation.target !== null && violation.target.startsWith(this.absolutePrefix)) {
      return true;
    }
    return this.inetTarget.test(violation.target ?? '');
  }
}
