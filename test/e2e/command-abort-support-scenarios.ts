import type { AbortCounters, AbortFlags } from './command-abort-support-state.js';
import {
  magic0,
  magic1,
  magic130,
  magic2,
} from '../magic-numbers.js';

interface RejectedRun {
  counts?: AbortCounters;
  error: string;
  flags: AbortFlags;
  name: string;
  pattern?: RegExp;
}

interface CompletedRun {
  body: Record<string, unknown>;
  counts?: AbortCounters;
  flags: AbortFlags;
  name: string;
}

export type Scenario = RejectedRun | CompletedRun;

export const SCENARIOS: readonly Scenario[] = [
  {
    counts: {
      cages: magic1,
      closed: magic0,
      spawns: magic0,
    },
    error: 'interrupted',
    flags: { startAborts: true },
    name: 'refuses to spawn when the abort arrives during cage construction',
  },
  {
    counts: { cages: magic1, spawns: magic0 },
    error: 'interrupted',
    flags: { startAborts: true, startThrows: true },
    name: 'does not fall back to an offline child when proxy setup aborts and fails',
  },
  {
    body: {
      exitCode: magic0,
      network: false,
      networkMode: 'disabled',
    },
    counts: {
      cages: magic2,
      closed: magic1,
      spawns: magic1,
    },
    flags: { startThrows: true },
    name: 'falls back to networking off when proxy setup fails without an abort',
  },
  {
    body: { aborted: true, exitCode: magic130 },
    counts: { kills: magic1, spawns: magic1 },
    flags: { spawnAborts: true },
    name: 'kills a child when the abort arrives during spawn',
  },
  {
    counts: { kills: magic0 },
    error: 'interrupted',
    flags: { spawnAborts: true, spawnThrows: true },
    name: 'fails as interrupted when spawn rejects after an abort',
  },
  {
    body: {
      aborted: true,
      exitCode: magic130,
      timedOut: false,
    },
    counts: { closed: magic1 },
    flags: { outputAborts: true, outputThrows: true },
    name: 'reports a child output failure after an abort as interrupted',
  },
  {
    error: 'unsupported',
    flags: { outputThrows: true },
    name: 'reports a child output failure without an abort as unsupported',
    pattern: /exec failed/u,
  },
  {
    error: 'unsupported',
    flags: { spawnThrows: true },
    name: 'reports a spawn failure when no abort occurred',
    pattern: /exec spawn failed/u,
  },
  {
    counts: {
      cages: magic0,
      closed: magic0,
      kills: magic0,
      spawns: magic0,
    },
    error: 'unsupported',
    flags: { invalidPolicy: true },
    name: 'rejects an invalid procage policy document',
    pattern: /Invalid procage policy document/u,
  },
];
