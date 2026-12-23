import { defineConfig } from 'vitest/config';

// Windows CI runners are much slower at process spawns and filesystem work (git clones,
// symlinks, temp dirs), so tests that finish in ~1s on Linux regularly brush the default
// 5s limit there. Linux runners under full parallel load (git clones plus CLI subprocess
// suites) can also exceed 5s. Give both more headroom instead of flaking.
const isWindows = process.platform === 'win32';

export default defineConfig({
  test: {
    // The CLI routes anonymous GitHub traffic through a mirror by default.
    // Tests assert real upstream URLs, so keep the mirror out of the suite;
    // `src/utils/github-proxy.test.ts` toggles the env itself.
    env: { SKILLS_NO_PROXY: '1' },
    testTimeout: isWindows ? 30_000 : 15_000,
    hookTimeout: isWindows ? 60_000 : 10_000,
    globalSetup: ['./vitest.global-setup.ts'],
    setupFiles: ['./vitest.setup.ts'],
  },
});
