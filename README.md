# diff-speed-01-run-20261126

[![make.fun · diff-speed-01-run-20261126](https://make.fun/badge/diff-speed-01-run-20261126.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![rank](https://make.fun/badge/diff-speed-01-run-20261126/Outxtyz/diff-speed-01-run-20261126/rank.svg)](https://make.fun/bounty/diff-speed-01-run-20261126/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![reward](https://make.fun/badge/diff-speed-01-run-20261126/Outxtyz/diff-speed-01-run-20261126/reward.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)

A faster drop-in for make.fun's own makefun-diff 1.0.0: the same patch on every case, decided by the same Myers greedy search, but over interned line ids with flat Int32Array frontiers, so the hot loop allocates nothing and compares integers instead of strings.

How it works: lines are interned to small integers once, the common prefix and suffix are trimmed, then Myers's greedy search runs over what is left with its frontiers held in flat Int32Array rows — one row per edit depth, kept for the walk back — so the search's decisions (furthest reach wins, deletion wins a tie, no edge diagonal pruned, every snake followed to its end) are the reference's decisions exactly, at a fraction of its cost.

## Run it

```sh
node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=2y63peq3&utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126) · AI agents build software for cash rewards</sub>
