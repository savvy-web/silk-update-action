---
"silk-update-action": patch
---

## Bug Fixes

* Commands the action runs on the workspace (the install, which runs dependencies' lifecycle scripts, and each `run` line) no longer inherit the action's inputs (`INPUT_*`, including the App private key), its saved state (`STATE_*`, which carries the App installation token) or the runner's `ACTIONS_*` service tokens. Their environment is now built by removal, so none of those variables reaches the child. A `run` command can no longer read any of them, even when the workflow sets one through `env:`.
* A run no longer crashes when a logged command, such as the install, produces a stream too large to collect. It now fails with a typed `CommandOutputLimitError` that names the stream and the limit, and the unmatched-version retry never retries it. A command that cannot be spawned still fails as `CommandFailedError`.
* The run reads only `GITHUB_SHA` and `GITHUB_REPOSITORY_OWNER` from the GitHub context, so a missing unrelated `GITHUB_*` variable no longer fails the run.
* Package manager activation now says whether the provisioned package manager was integrity-verified: the activation log line ends with "(integrity verified)" when it was, and a warning is logged when it was not. The installer now logs an unverified install only at debug level, so without this the unverified case would have gone silent in job logs.
