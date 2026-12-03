import { commandManifest } from "./manifests/index.js";
import { defineConformance } from "./runner.js";

defineConformance(commandManifest);
