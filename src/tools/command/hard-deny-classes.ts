import type { WaiverClasses } from './waiver-classes.js';

const HARD_DENY_CLASSES: readonly string[] = [
  'fcntl-modify',
  'privilege',
  'service-handoff',
  'process-access',
  'rename-anchors',
  'terminal-injection',
  'kernel-surface',
  'namespaces',
  'socket-families',
  'secrets',
  'trust-handoff',
  'persistence',
  'container-engines',
];

/** Procage hard-deny classes waived by the command policy builder. */
export class HardDenyClasses implements WaiverClasses {
  public readonly classes: readonly string[] = HARD_DENY_CLASSES;
}
