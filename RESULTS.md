# Local dev replay results

Competition: `u-tidy-panda-57-1115-free-solana-e325f39e`.
Dataset: `solana-bars-1h-01-dev` (7 symbols, 952 bars, re-derived from 333,907 pool-state samples).
Driver: process; Node v22.18.0. Each grade executed twice and reproduced byte-for-byte.

| Entry | Net PnL (USDC) | Trades | Max drawdown | Rejected orders |
| --- | ---: | ---: | ---: | ---: |
| Buy-and-hold | -869.338396 | 7 | 10.9183089% | 0 |
| Initial confirmed momentum | -206.058972 | 10 | 2.0605897% | 0 |
| Revised confirmed momentum | -206.058972 | 10 | 2.0605897% | 0 |

The revised bot finished without runtime/protocol errors, traded 5 symbols, met the minimum 8 trades and maximum 25% drawdown guardrails, and beat buy-and-hold by **663.279424 USDC** on dev data. It still lost money. Revisions improved gap handling and enforced a portfolio-wide entry budget; they did not change this dataset's action log.

## Review and changes

1. Reset six-bar history and both confirmation counters on missing/invalid/stale closes or timestamp gaps. Keep EMA estimates, but require a fresh contiguous return window before entering.
2. Limit total new spending to 90% of equity less existing marked holdings, without assuming sell fills or recycling pending proceeds. Existing appreciated positions are not forcibly resized.

Five synthetic test groups passed: warm-up/sizing/slippage/determinism/minimum notional; missing/zero/stale/gapped closes; zero-depth and multi-hop impact; rejected-sell retry and filled-exit cooldown; portfolio exposure and position caps.

## Reproduce

From the repository root, run tests:

```sh
~/workspace/tools/node22/bin/node --test tests/strategy.test.mjs
```

Run both grades in the kit directory (the subshell leaves the repository working directory unchanged):

```sh
(
  cd ~/workspace/makefun/kitdl-u-tidy-panda-57-1115-free-solana-e325f39e/u-tidy-panda-57-1115-free-solana-e325f39e-kit/
  ~/workspace/tools/node22/bin/node cli/makefun.mjs grade-local --kit . --bot /home/hatch/workspace/makefun/solana-bars-tidy-repo --driver process --worktree
  ~/workspace/tools/node22/bin/node cli/makefun.mjs grade-local --kit . --bot baselines/buy-and-hold --driver process --worktree
)
```

SDK byte-identity check from the repository:

```sh
cmp vendor/makefun-bars.ts ~/workspace/makefun/kitdl-u-tidy-panda-57-1115-free-solana-e325f39e/u-tidy-panda-57-1115-free-solana-e325f39e-kit/sdk/makefun-bars.ts
```

Revised action-log SHA-256: `7cf9f00b8af02180512894fb3260670a3471bfeff03f9ec0afae9505d67b7f0e`.
Baseline action-log SHA-256: `86e82ec84438f72e416b8448ada352b5fab19823acdc0a7574a98f7085ab883f`.

Process-driver results are not sandboxed server results. The local grader reports no prize eligibility without build transcripts; transcript bundling and submission were not performed. Forward-window profitability, baseline margin confidence requirements, and qualification are not guaranteed by this dev replay. The baseline itself misses the eight-trade guardrail.
