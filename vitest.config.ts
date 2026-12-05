import { AgentPlugin } from "@vitest-agent/plugin";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
	plugins: [
		AgentPlugin({
			console: {
				human: "stream",
				agent: "agent",
			},
			coverageTargets: { lines: 90, functions: 90, statements: 90, branches: 85 },
		}),
	],
	test: {
		projects: [
			{
				extends: true,
				test: {
					name: "silk-update-action",
					environment: "node",
					include: ["__test__/**/*.{test,spec}.{ts,tsx,js,jsx}"],
					exclude: [...configDefaults.exclude, "__test__/{fixtures,snapshots,utils}/**", "{src,__test__}/**/dist/**"],
					// The only registration that works: a `globalSetup` entry runs in a
					// separate process from the test workers, so the runner env vars this
					// file strips would still be present in the processes that import `src/`.
					setupFiles: ["vitest.setup.ts"],
				},
			},
		],
		tags: [...AgentPlugin.TAGS],
		pool: "forks",
		coverage: {
			provider: "v8",
			// A hard gate: plugin 7 reports a missed `coverageTargets` as a separate
			// verdict and never fails the run, so the failing floor lives here.
			thresholds: { lines: 80, functions: 80, statements: 80, branches: 75 },
			exclude: [],
		},
	},
});
