import { MANIFESTS } from "./manifests/index.js";
import { defineConformance } from "./runner.js";

for (const manifest of MANIFESTS) defineConformance(manifest);
