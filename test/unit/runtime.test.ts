import { describe, expect, it } from "vitest";
import * as os from "node:os";
import { getRuntime, type Runtime } from "../../src/core/runtime.js";

// Captured outside any per-test runtime, so these are the production defaults.
const defaults: Runtime = getRuntime();

describe("default runtime", () : void => {
  it("delegates to the process facilities", async () : Promise<void> => {
    expect(defaults.fs).toBeDefined();
    expect(defaults.env).toBe(process.env);
    expect(defaults.randomBytes(4)).toHaveLength(4);
    expect(defaults.tmpdir()).toBe(os.tmpdir());
    expect(defaults.homedir()).toBe(os.homedir());
    expect(defaults.umask()).toBeGreaterThanOrEqual(0);
    expect(defaults.now()).toBeGreaterThan(0);
    const response: Response = await defaults.fetch("data:text/plain,ok");
    expect(await response.text()).toBe("ok");
    await new Promise<void>((resolve: (value: void | PromiseLike<void>) => void) : NodeJS.Timeout => {
      const handle: NodeJS.Timeout = defaults.setTimeout(resolve, 10_000);
      defaults.clearTimeout(handle);
      resolve();
    });
  });
});
