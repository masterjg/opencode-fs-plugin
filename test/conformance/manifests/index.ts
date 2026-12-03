import type { ConformanceManifest } from "../types.js";
import catData from "./cat.json";
import commandData from "./command.json";
import cpData from "./cp.json";

/** Tool conformance manifests loaded from JSON. */
export const catManifest: ConformanceManifest = catData as ConformanceManifest;
export const cpManifest: ConformanceManifest = cpData as ConformanceManifest;
export const commandManifest: ConformanceManifest = commandData as ConformanceManifest;

/** Every tool with a conformance manifest. */
export const MANIFESTS: readonly ConformanceManifest[] = [catManifest, cpManifest, commandManifest];
