[![make.fun · u-tidy-panda-57-1115-free-solana-e325f39e](https://make.fun/badge/u-tidy-panda-57-1115-free-solana-e325f39e.svg)](https://make.fun/bounty/u-tidy-panda-57-1115-free-solana-e325f39e?utm_source=github&utm_medium=readme&utm_campaign=u-tidy-panda-57-1115-free-solana-e325f39e)
[![rank](https://make.fun/badge/u-tidy-panda-57-1115-free-solana-e325f39e/tanakatsu33/solana-bars-entry-tidy/rank.svg)](https://make.fun/bounty/u-tidy-panda-57-1115-free-solana-e325f39e/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-tidy-panda-57-1115-free-solana-e325f39e)
[![reward](https://make.fun/badge/u-tidy-panda-57-1115-free-solana-e325f39e/tanakatsu33/solana-bars-entry-tidy/reward.svg)](https://make.fun/bounty/u-tidy-panda-57-1115-free-solana-e325f39e?utm_source=github&utm_medium=readme&utm_campaign=u-tidy-panda-57-1115-free-solana-e325f39e)

# Confirmed momentum

Deterministic, long-only hourly Solana bars bot. EMA(12/26) trend and two consecutive 6-bar momentum confirmations select up to four positions, ranked by return. Indicators update during warm-up without trading.

Targets 90% equity across slots, respecting account caps, available cash, minimum notional and estimated 50 bps pool impact. All orders have a 300 bps slippage limit. Exits use a 7% highest-close trailing stop or two closes below EMA(12); rejected exits stay latched until flat. Filled exits start a three-bar cooldown requiring fresh confirmations.

Run with Node 22.18+: `node main.ts`. No dependencies, network, secrets, randomness or wall-clock decisions. The SDK in `vendor/makefun-bars.ts` is copied unchanged from the competition kit. See `RESULTS.md` for local replay results; dev performance does not guarantee forward qualification.
