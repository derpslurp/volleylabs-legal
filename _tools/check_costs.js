// Checks the arithmetic behind costs.html. Run: node _tools/check_costs.js
// The prices here are made up: this repo is public.
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const code = fs.readFileSync(path.join(__dirname, '../assets/costs.js'), 'utf8');
const { bill, total, maxUse, nextMonth } = new Function('start', `${code}; return { bill, total, maxUse, nextMonth };`)(() => {});

const rate = {
  supabase_month: 10, apple_year: 120, railway_month: 10, server_month: 9, server_run: 1,
  flash_in: 1, flash_out: 2, flash_2027: 2, find_in: 1e6, find_out: 0, write_in: 0, write_out: 1e6,
  coach_message: 0.5, gpu_hour: 3600, gpu_run: 10, gpu_cold: 5, gpu_restart: 2, gpu_idle: 1,
};
const amounts = (use, month) => bill(use, rate, month).map((line) => line[2]);
const none = { analyses: 0, failed: 0, sessions: 0, coach: 0 };

assert.strictEqual(total(bill(none, rate, '2026-12')), 30);
// 2 analyses and 1 failure in one session: 3 GPU runs, one cold start, two restarts.
const use = { analyses: 2, failed: 1, sessions: 1, coach: 4 };
assert.deepStrictEqual(amounts(use, '2026-12'), [10, 10, 10, 2, 30, 12, 3, 4, 2]);
// 2027 doubles the two Flash lines and leaves coach chat alone.
assert.deepStrictEqual(amounts(use, '2027-01'), [10, 10, 10, 2, 30, 12, 6, 8, 2]);

const plans = [
  { accounts: 2, analyses_per_month: 50, coach_per_day: 30, unused_free: 0 },
  { accounts: 5, analyses_per_month: 0, coach_per_day: 3, unused_free: 4 },
];
assert.deepStrictEqual(maxUse(plans, '2027-02'), { analyses: 104, failed: 0, sessions: 60, coach: 2100 });
assert.strictEqual(nextMonth('2026-12'), '2027-01');
assert.strictEqual(nextMonth('2027-01'), '2027-02');
console.log('costs: all checks passed');
