import { defineConfig } from "vitest/config";

export default defineConfig({
    test: {
        include: ["src/**/*.test.ts"],
        // Two at most: playouts are heavy, and more has run a laptop out of memory.
        maxWorkers: 2,
        minWorkers: 1,
        // Playouts take a few seconds, and longer on a busy computer.
        testTimeout: 30_000,
    },
});
