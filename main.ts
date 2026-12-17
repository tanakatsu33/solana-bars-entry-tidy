import { runBars, type OrderInput } from './vendor/makefun-bars.ts';

interface Indicators {
  fast: number;
  slow: number;
  closes: number[];
  confirmed: number;
  below: number;
  high: number;
  exiting: boolean;
  exitBar: number;
  lastTime: number;
}
const indicators = new Map<string, Indicators>();
const min = (...values: bigint[]) => values.reduce((a, b) => a < b ? a : b);
const compareSymbols = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

await runBars({
  onHello(state) {
    for (const { symbol } of state.hello.symbols) {
      indicators.set(symbol, { fast: 0, slow: 0, closes: [], confirmed: 0,
        below: 0, high: 0, exiting: false, exitBar: -100, lastTime: -1 });
    }
  },
  onBatch(state, batch) {
    // Only actual fills start the high-water mark or the post-exit cooldown.
    for (const fill of batch.fills) {
      const x = indicators.get(fill.symbol);
      if (!x || fill.status !== 'filled') continue;
      if (fill.side === 'buy') {
        x.high = 0;
        x.below = 0;
        x.exiting = false;
      } else if (!state.positions.has(fill.symbol)) {
        x.high = 0;
        x.exiting = false;
        x.exitBar = fill.fill_bar;
        x.confirmed = 0;
        x.below = 0;
      }
    }

    const current = new Map(batch.bars.map(bar => [bar.symbol, bar]));
    const ranked: { symbol: string; momentum: number }[] = [];
    for (const [symbol, x] of indicators) {
      const bar = current.get(symbol);
      const close = bar ? Number(bar.c) : NaN;
      const interval = state.hello.bar_interval === '1h' ? 3600000
        : state.hello.bar_interval === '1d' ? 86400000 : 60000;
      if (!Number.isFinite(close) || close <= 0 || bar?.t !== batch.t || bar.t <= x.lastTime) {
        x.confirmed = 0;
        x.below = 0;
        x.closes = [];
        continue;
      }
      if (x.lastTime >= 0 && bar.t - x.lastTime !== interval) {
        // Keep the slow trend estimate, but never call gapped observations consecutive.
        x.confirmed = 0;
        x.below = 0;
        x.closes = [];
      }
      x.lastTime = bar.t;
      x.fast = x.fast === 0 ? close : x.fast + (close - x.fast) * 2 / 13;
      x.slow = x.slow === 0 ? close : x.slow + (close - x.slow) * 2 / 27;
      x.closes.push(close);
      if (x.closes.length > 7) x.closes.shift();
      const momentum = x.closes.length === 7 ? close / x.closes[0] - 1 : 0;
      x.below = close < x.fast ? x.below + 1 : 0;
      const cooling = batch.seq <= x.exitBar + 3;
      x.confirmed = !cooling && close > x.fast && x.fast > x.slow && momentum > 0.004
        ? x.confirmed + 1 : 0;
      if (state.positions.has(symbol)) {
        x.high = Math.max(x.high, close);
        if (close <= x.high * 0.93 || x.below >= 2) x.exiting = true;
      } else if (x.confirmed >= 2) ranked.push({ symbol, momentum });
    }
    if (state.warmingUp) return [];

    const { caps, fees } = state.hello;
    const orders: OrderInput[] = [];
    // An exit is latched until flat, even when a sell is rejected or a bar is missing.
    for (const [symbol, position] of [...state.positions].sort(([a], [b]) => compareSymbols(a, b))) {
      if (position.qty > 0n && indicators.get(symbol)?.exiting && orders.length < caps.max_orders_per_bar) {
        orders.push({ side: 'sell', symbol, qty: position.qty, max_slippage_bps: 300 });
      }
    }
    const slots = Math.min(4, caps.max_open_positions);
    let room = slots - state.positions.size;
    const heldValue = [...state.positions].reduce((sum, [symbol, p]) => sum + state.value(symbol, p.qty), 0n);
    const exposureRoom = state.equity * 9000n / 10000n - heldValue;
    // Do not count pending sell proceeds or assume an exit will fill.
    let cash = min(state.cash, exposureRoom > 0n ? exposureRoom : 0n);
    const target = state.equity * 9000n / (10000n * BigInt(slots));
    const minimum = BigInt(fees.min_notional_quote_units);
    ranked.sort((a, b) => b.momentum - a.momentum || compareSymbols(a.symbol, b.symbol));
    for (const { symbol } of ranked) {
      if (room <= 0 || orders.length >= caps.max_orders_per_bar) break;
      const depth = state.depthAt(symbol);
      if (depth?.some(d => d <= 0n)) continue;
      let amount = min(target, cash, state.weightRoom(symbol) * 97n / 100n);
      if (depth && depth.length > 0) {
        // Exact reciprocal-depth formula, converted from USDC raw to quote units.
        const product = depth.reduce((p, d) => p * d, 1n);
        const sum = depth.reduce((s, d) => s + product / d, 0n);
        const impactLimit = 50n * product * 10n ** BigInt(state.hello.capital.quote_scale)
          / (10000n * 1000000n * sum);
        amount = min(amount, impactLimit);
      }
      if (amount <= 0n || amount < minimum) continue;
      orders.push({ side: 'buy', symbol, notional_quote_units: amount, max_slippage_bps: 300 });
      cash -= amount;
      room--;
    }
    return orders;
  },
});
