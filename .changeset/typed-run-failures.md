---
"silk-update-action": patch
---

## Bug Fixes

* A run that exceeds `timeout` now fails with a typed `ActionTimeoutError`, and a run whose `run` commands fail fails with a typed `CustomCommandsFailedError` naming each failed command. Both keep the failure message the run log showed before.
* A config dependency whose extracted tarball cannot be read or imported still logs a warning naming the underlying failure, now carried through a typed error rather than an untyped value.
