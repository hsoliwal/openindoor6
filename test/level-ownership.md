# Changing levels during a button click

Run `node --test test/level-ownership.mjs` from the repository root. The test runs the
actual LevelControl class with a minimal document fixture. It needs no map credentials.

On the parent draft at `f53bad357bab562f53299b1006b735d818799d6d`, set the levels
to [-2, 0, 4], select 0 and let the before callback replace the list with [0].
Clicking Up used to assign undefined and call after. Another failure occurs when
a retained click handler is invoked after a control is mounted again.

The proposed rule is that the active button starts a step and the same mount,
action, list and adjacent pair must still own the move after before returns.
Replacing the entire list counts as a handoff even with equal values. A changed
selection wins. An abandoned step has no second notification. Effects already
performed by before belong to that callback. Errors still propagate.
A normal step calls before on the origin, updates the buttons and calls after
on the destination. The extra search costs at most one linear scan, with
constant auxiliary space.

Scope is synchronous button transitions with ordinary dense level arrays.
Use setLevels for list updates so the button presentation refreshes. The guard
cannot detect changes restored to identical state inside one callback. The
separate map-feature selection path, asynchronous effects, malformed arrays
and complete map integration require separate checks. No new runtime dependency.
