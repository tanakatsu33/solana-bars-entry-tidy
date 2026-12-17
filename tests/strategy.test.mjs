import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';

function fixture(count = 45) {
  const hello = { type: 'hello', protocol: 'agent-fun/bars-replay/v1', seed: '1',
    symbols: [{ symbol: 'SOL', mint: '11111111111111111111111111111111', price_scale: 6, qty_scale: 0 }],
    capital: { quote: 'USDC', quote_scale: 6, quote_units: '10000000000' },
    bar_interval: '1h', first_close_ms: 3600000, warmup_bars: 40, latency_bars: 1,
    caps: { max_open_positions: 4, max_orders_per_bar: 2, max_weight_bps: 2500, shorts: false, leverage: false },
    fees: { fee_bps: 10, slippage_bps: 10, min_notional_quote_units: '1000000' } };
  const account = () => ({ cash_quote_units: '10000000000', positions: [], equity_quote_units: '10000000000' });
  const batches = Array.from({ length: count }, (_, seq) => ({ type: 'batch', seq, t: (seq + 1) * 3600000,
    bars: [{ symbol: 'SOL', t: (seq + 1) * 3600000, o: String(100000000 + seq * 1000000),
      h: String(100000000 + seq * 1000000), l: String(100000000 + seq * 1000000),
      c: String(100000000 + seq * 1000000), v: null, o_depth: ['1000000000000'], c_depth: ['1000000000000'] }],
    fills: [], account: account() }));
  return { hello, batches };
}
function replay({ hello, batches }) {
  const done = { type: 'done', seq: batches.length, reason: 'end_of_data', account: batches.at(-1).account };
  const child = spawnSync(process.execPath, ['main.ts'], {
    cwd: new URL('../', import.meta.url), encoding: 'utf8',
    input: [...[hello], ...batches, done].map(x => JSON.stringify(x)).join('\n') + '\n',
  });
  assert.equal(child.status, 0, child.stderr);
  const replies = child.stdout.trim().split('\n').map(x => JSON.parse(x));
  assert.equal(replies.length, batches.length);
  return replies;
}

test('warm-up, sizing, slippage, determinism and minimum notional', () => {
  const f = fixture();
  const replies = replay(f);
  assert.ok(replies.slice(0, 40).every(r => r.orders.length === 0));
  const buy = replies[40].orders[0];
  assert.equal(buy.side, 'buy');
  assert.equal(buy.max_slippage_bps, 300);
  assert.equal(buy.notional_quote_units, '2250000000');
  assert.deepEqual(replay(f), replies);
  f.hello.fees.min_notional_quote_units = '3000000000';
  assert.ok(replay(f).every(r => r.orders.length === 0));
});

test('missing, invalid, stale and timestamp-gapped closes reset confirmation history', () => {
  for (const kind of ['missing', 'zero', 'stale', 'gap']) {
    const f = fixture();
    if (kind === 'missing') f.batches[39].bars = [];
    if (kind === 'zero') f.batches[39].bars[0].c = '0';
    if (kind === 'stale') f.batches[39].bars[0].t -= 3600000;
    if (kind === 'gap') {
      for (const b of f.batches.slice(39)) { b.t += 3600000; b.bars[0].t = b.t; }
    }
    assert.ok(replay(f).every(r => r.orders.length === 0), kind);
  }
});

test('zero-depth skip and exact multi-hop 50bps impact sizing', () => {
  const f = fixture();
  for (const b of f.batches) b.bars[0].c_depth = ['0'];
  assert.ok(replay(f).every(r => r.orders.length === 0));
  for (const b of f.batches) b.bars[0].c_depth = ['10000000000', '10000000000'];
  assert.equal(replay(f)[40].orders[0].notional_quote_units, '25000000');
});

test('latched exit retries after rejection and cooldown requires fresh confirmations', () => {
  const f = fixture(48);
  const position = { symbol: 'SOL', qty: '10', cost_quote_units: '1400000000' };
  for (const b of f.batches.slice(41, 44)) b.account.positions = [position];
  const fill = { client_id: 'o1', symbol: 'SOL', side: 'buy', status: 'filled', reason: null,
    decided_bar: 40, fill_bar: 41, price: '141000000', qty: '10',
    notional_quote_units: '1400000000', fee_quote_units: '1400000' };
  f.batches[41].fills = [fill];
  f.batches[42].bars[0].c = '120000000';
  f.batches[43].fills = [{ ...fill, side: 'sell', status: 'rejected', reason: 'max_slippage', decided_bar: 42, fill_bar: 43 }];
  f.batches[44].fills = [{ ...fill, side: 'sell', decided_bar: 43, fill_bar: 44 }];
  const replies = replay(f);
  assert.equal(replies[42].orders[0].side, 'sell');
  assert.equal(replies[43].orders[0].side, 'sell');
  assert.ok(replies.slice(44, 48).every(r => r.orders.length === 0));
});

test('portfolio-wide exposure room and position/order caps', () => {
  const f = fixture();
  f.hello.symbols.push({ ...f.hello.symbols[0], symbol: 'OTHER' });
  for (const b of f.batches) {
    b.bars.push({ ...b.bars[0], symbol: 'OTHER' });
    b.account.positions = [{ symbol: 'OTHER', qty: '64', cost_quote_units: '9000000000' }];
  }
  const replies = replay(f);
  assert.equal(replies[40].orders[0].notional_quote_units, '40000000');
  f.hello.caps.max_open_positions = 1;
  assert.ok(replay(f).every(r => r.orders.length === 0));
});
