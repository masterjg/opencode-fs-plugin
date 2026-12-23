import type { ConformanceManifest } from '../types.js';
import { readFile } from 'node:fs/promises';

const NAMES: readonly string[] = [
  'base64',
  'cat',
  'comm',
  'command',
  'cp',
  'cut',
  'fold',
  'grep',
  'nl',
  'paste',
  'rev',
  'sed',
  'shuf',
  'sort',
  'strings',
  'tac',
  'tail',
  'tr',
  'uniq',
  'wc',
  'date',
  'df',
  'du',
  'file',
  'hash',
  'id',
  'ls',
  'readlink',
  'stat',
  'sync',
  'uname',
  'uptime',
  'ln',
  'mkdir',
  'mv',
  'rm',
  'rmdir',
  'tee',
  'diff',
  'head',
  'mktemp',
  'od',
  'truncate',
  'chmod',
  'chown',
  'dd',
  'split',
  'touch',
  'findmnt',
  'kill',
  'mountpoint',
  'pgrep',
  'ps',
  'gzip',
  'gunzip',
  'unzip',
  'zip',
  'ar',
  'cpio',
  'tar',
  'find',
  'job',
  'pipe',
  'curl',
  'trash',
];

/**
 * Checks whether a parsed value has the manifest discriminator fields.
 *
 * @param value - Parsed JSON value.
 * @returns True when the value looks like a conformance manifest.
 */
const isConformanceManifest = function isConformanceManifest(value: unknown): value is ConformanceManifest {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  return 'tool' in value && typeof value.tool === 'string' && 'cases' in value && Array.isArray(value.cases);
};

/**
 * Loads one JSON conformance manifest.
 *
 * @param name - Manifest file stem.
 * @returns Parsed manifest.
 */
const load = async function load(name: string): Promise<ConformanceManifest> {
  const text: string = await readFile(new URL(`./${name}.json`, import.meta.url), 'utf8');
  const parsed: unknown = JSON.parse(text);
  if (!isConformanceManifest(parsed)) {
    throw new TypeError(`invalid conformance manifest: ${name}`);
  }
  return parsed;
};

const DATA: Record<string, ConformanceManifest> = Object.fromEntries(
  await Promise.all(
    NAMES.map(async (name: string): Promise<readonly [string, ConformanceManifest]> => <const>[name, await load(name)]),
  ),
);

/** Every tool with a conformance manifest. */
export const MANIFESTS: readonly ConformanceManifest[] = Object.values(DATA);
