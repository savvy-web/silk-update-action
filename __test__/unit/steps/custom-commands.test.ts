import type { ScriptResult } from "@effected/commands";
import { ActionEnvironment } from "@effected/github-actions";
import { Effect, Option, References } from "effect";
import { describe, expect, it } from "vitest";
import { runCommands } from "../../../src/steps/custom-commands.js";
import { fromMap } from "../../utils/spawner.js";

/**
 * The action environment the spawned commands are built from: an inherited
 * `PATH`, an ordinary variable, and one of each kind the action keeps to itself
 * — an input, saved state and a runner service token.
 */
const TEST_ENV = ActionEnvironment.layerTest({
	PATH: "/usr/bin:/bin",
	HOME: "/home/runner",
	"INPUT_APP-PRIVATE-KEY": "-----BEGIN PRIVATE KEY-----",
	STATE_token: "ghs_installation",
	ACTIONS_RUNTIME_TOKEN: "runtime-token",
});

// ══════════════════════════════════════════════════════════════════════════════
// Test Helpers
// ══════════════════════════════════════════════════════════════════════════════

/**
 * runCommands shells out as `sh -c "<command>"`, so the scripted key is the
 * whole line. A non-zero exit is a RESULT for Run.collect, not a failure, which
 * is why the failure cases below script an exit code rather than a spawn error.
 */
const shLine = (command: string) => `sh -c ${command}`;

const failing = (stderr: string): ScriptResult => ({ exit: 1, stdout: "", stderr });

// ══════════════════════════════════════════════════════════════════════════════
// Tests
// ══════════════════════════════════════════════════════════════════════════════

describe("runCommands", () => {
	it("returns empty result for empty commands", async () => {
		const spawner = fromMap();
		const result = await Effect.runPromise(
			runCommands([], "/tmp/ws").pipe(
				Effect.provide(spawner.layer),
				Effect.provide(TEST_ENV),
				Effect.provideService(References.MinimumLogLevel, "None"),
			),
		);
		expect(result.successful).toEqual([]);
		expect(result.failed).toEqual([]);
	});

	it("runs every command with the activated manager's bin dir ahead on PATH", async () => {
		const spawner = fromMap();

		await Effect.runPromise(
			runCommands(["pnpm lint:fix", "pnpm test"], "/tmp/ws", Option.some("/toolcache/pnpm/12.4.2/x64/.bin")).pipe(
				Effect.provide(spawner.layer),
				Effect.provide(TEST_ENV),
				Effect.provideService(References.MinimumLogLevel, "None"),
			),
		);

		expect(spawner.spawns).toHaveLength(2);
		for (const call of spawner.spawns) {
			const path = call.env?.PATH ?? call.env?.Path;
			expect(typeof path === "string" && path.startsWith("/toolcache/pnpm/12.4.2/x64/.bin")).toBe(true);
			expect(call.extendEnv).toBe(false);
		}
	});

	it("withholds the action's inputs, state and runner tokens from each command", async () => {
		// A `run` line checks the result; it does not speak for the action, so it
		// gets neither the App credentials nor the runner's service tokens.
		const spawner = fromMap();

		await Effect.runPromise(
			runCommands(["pnpm test"], "/tmp/ws").pipe(
				Effect.provide(spawner.layer),
				Effect.provide(TEST_ENV),
				Effect.provideService(References.MinimumLogLevel, "None"),
			),
		);

		expect(spawner.spawns).toHaveLength(1);
		const [call] = spawner.spawns;
		expect(call?.extendEnv).toBe(false);
		const names = Object.keys(call?.env ?? {});
		expect(names).toContain("HOME");
		expect(names).not.toContain("INPUT_APP-PRIVATE-KEY");
		expect(names).not.toContain("STATE_token");
		expect(names).not.toContain("ACTIONS_RUNTIME_TOKEN");
	});

	it("runs each command sequentially", async () => {
		const spawner = fromMap();

		const result = await Effect.runPromise(
			runCommands(["pnpm lint:fix", "pnpm test"], "/tmp/ws").pipe(
				Effect.provide(spawner.layer),
				Effect.provide(TEST_ENV),
				Effect.provideService(References.MinimumLogLevel, "None"),
			),
		);

		// args[1] of `sh -c` is the actual command.
		expect(spawner.spawns.map((call) => call.args[1])).toEqual(["pnpm lint:fix", "pnpm test"]);
		expect(result.successful).toEqual(["pnpm lint:fix", "pnpm test"]);
		expect(result.failed).toEqual([]);
	});

	it("runs every command at the workspace root, not the process cwd", async () => {
		// Regression: the spawn carried no cwd at all, so every custom command
		// inherited the process directory. When the action is invoked from a
		// subdirectory those are different trees — the command would lint, test or
		// build something other than what the run just edited and pass anyway,
		// which is worse than failing: it is a green signal about the wrong tree.
		//
		// This discriminates because `ScriptedSpawner` records `cwd` per spawn: an
		// absent cwd is `undefined`, never the root, whatever the process cwd is.
		const spawner = fromMap();

		await Effect.runPromise(
			runCommands(["pnpm lint", "pnpm test"], "/tmp/ws").pipe(
				Effect.provide(spawner.layer),
				Effect.provide(TEST_ENV),
				Effect.provideService(References.MinimumLogLevel, "None"),
			),
		);

		expect(spawner.spawns.map((call) => call.cwd)).toEqual(["/tmp/ws", "/tmp/ws"]);
	});

	it("collects failed commands with error details", async () => {
		const spawner = fromMap(new Map([[shLine("pnpm lint:fix"), failing("lint errors")]]));

		const result = await Effect.runPromise(
			runCommands(["pnpm lint:fix"], "/tmp/ws").pipe(
				Effect.provide(spawner.layer),
				Effect.provide(TEST_ENV),
				Effect.provideService(References.MinimumLogLevel, "None"),
			),
		);

		expect(result.successful).toEqual([]);
		expect(result.failed).toHaveLength(1);
		expect(result.failed[0].command).toBe("pnpm lint:fix");
		expect(result.failed[0].error).toContain("lint errors");
	});

	it("continues after failure (all commands run)", async () => {
		const spawner = fromMap(new Map([[shLine("pnpm test"), failing("test fail")]]));

		const result = await Effect.runPromise(
			runCommands(["pnpm lint", "pnpm test", "pnpm build"], "/tmp/ws").pipe(
				Effect.provide(spawner.layer),
				Effect.provide(TEST_ENV),
				Effect.provideService(References.MinimumLogLevel, "None"),
			),
		);

		expect(result.successful).toEqual(["pnpm lint", "pnpm build"]);
		expect(result.failed).toHaveLength(1);
		expect(result.failed[0].command).toBe("pnpm test");
	});
});
