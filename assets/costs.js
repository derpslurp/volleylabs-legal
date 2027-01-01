const money = (n) => `${n <= -0.005 ? '-' : ''}$${Math.abs(n).toFixed(2)}`;
const monthName = (m) => new Date(`${m}-15T12:00`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
const nextMonth = (m) => {
  const [year, month] = m.split('-').map(Number);
  return month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, '0')}`;
};
const daysIn = (m) => new Date(...m.split('-').map(Number), 0).getDate();

// Every line of one month's bill, as [company, what it pays for, dollars].
// shortcut: Supabase is its flat plan price; price its data transfer once a
// month nears 40,000 analyses, where the plan's included amount runs out.
function bill(use, rate, month) {
  const flash = month >= '2027-01' ? rate.flash_2027 : 1;
  const tokens = (input, output) => ((input * rate.flash_in + output * rate.flash_out) / 1e6) * flash;
  const gpu = (seconds) => (seconds / 3600) * rate.gpu_hour;
  // A failed attempt still used the GPU, and is counted as reaching the first Gemini call.
  const runs = use.analyses + use.failed;
  const starts = use.sessions * rate.gpu_cold + (runs - use.sessions) * rate.gpu_restart;
  const serverUse = rate.server_month + runs * rate.server_run;
  return [
    ['Supabase', 'Accounts, history, pictures', rate.supabase_month],
    ['Apple', 'Developer account', rate.apple_year / 12],
    ['Railway', 'Web server plan', rate.railway_month],
    ['Railway', 'Use over the plan', Math.max(0, serverUse - rate.railway_month)],
    ['RunPod', 'Tracking the player', gpu(runs * rate.gpu_run)],
    ['RunPod', 'Starting up and waiting', gpu(starts + runs * rate.gpu_idle)],
    ['Google', 'Finding the moments', runs * tokens(rate.find_in, rate.find_out)],
    ['Google', 'Scores and feedback', use.analyses * tokens(rate.write_in, rate.write_out)],
    ['Google', 'Coach chat', use.coach * rate.coach_message],
  ];
}

const total = (lines) => lines.reduce((n, line) => n + line[2], 0);

// Everyone uses their whole plan, spread over as many days as it lasts.
function maxUse(plans, month) {
  const days = daysIn(month);
  const all = (value) => plans.reduce((n, p) => n + value(p), 0);
  return {
    analyses: all((p) => p.accounts * p.analyses_per_month + p.unused_free),
    failed: 0,
    sessions: all((p) => p.accounts * Math.min(p.analyses_per_month, days) + p.unused_free),
    coach: all((p) => p.accounts * p.coach_per_day * days),
  };
}

// The month's use if the rest of its days go like the ones so far.
// shortcut: today counts as a full day, so the first days of a month swing a lot.
function atThisPace(use, today) {
  const scale = daysIn(today.slice(0, 7)) / Number(today.slice(8));
  return Object.fromEntries(['analyses', 'failed', 'sessions', 'coach'].map((key) => [key, use[key] * scale]));
}

function render({ today, months, plans, rates }) {
  const rate = Object.fromEntries(rates.map((r) => [r.key, r.value]));
  const month = today.slice(0, 7);
  const next = nextMonth(month);
  const none = { analyses: 0, failed: 0, sessions: 0, coach: 0 };
  const column = (title, use, m) => ({ title, use, lines: bill(use, rate, m) });
  const columns = [
    column(`Max, ${monthName(month)}`, maxUse(plans, month), month),
    column(`Max, ${monthName(next)}`, maxUse(plans, next), next),
    column(`${monthName(month)} so far`, months[0], month),
    ...(months[1] ? [column(monthName(months[1].month), months[1], months[1].month)] : []),
  ];
  const [max, maxNext, now] = columns;
  const fixed = total(bill(none, rate, month));

  $('tiles').replaceChildren();
  [
    ['Max this month', total(max.lines), `${max.use.analyses} analyses, ${max.use.coach} coach messages`],
    ['Max next month', total(maxNext.lines), next === '2027-01' ? 'Gemini Flash prices double on Jan 1' : monthName(next)],
    ['This month so far', total(now.lines), `${now.use.analyses} analyses. Fixed bills counted in full`],
    ['Fixed every month', fixed, 'Owed even if nobody opens the app'],
  ].forEach(([label, value, note]) => {
    const tile = add($('tiles'), 'div');
    tile.className = 'tile';
    add(tile, 'span', label);
    add(tile, 'b', money(value));
    add(tile, 'small', note);
  });

  const paid = plans.filter((p) => p.price_per_month > 0);
  // What one user on a plan leaves after Apple's cut and their own use of it all.
  const kept = (p) => p.price_per_month * (1 - rate.apple_cut / 100);
  const costs = (p, m) => total(bill(maxUse([{ ...p, accounts: 1, unused_free: 0 }], m), rate, m)) - fixed;
  table('profit', [
    ['Plan', (p) => p.plan],
    ['They pay', (p) => money(p.price_per_month)],
    ['After Apple’s cut', (p) => money(kept(p))],
    ['Most they can cost you', (p) => money(costs(p, month))],
    [`Lowest profit, ${monthName(month)}`, (p) => money(kept(p) - costs(p, month))],
    [`Lowest profit, ${monthName(next)}`, (p) => money(kept(p) - costs(p, next))],
    ['Paying now', (p) => p.subscribers],
  ], paid);
  const all = (value) => paid.reduce((n, p) => n + p.subscribers * value(p), 0);
  const [sales, spent] = [all(kept), all((p) => costs(p, month))];
  $('profit-total').textContent = `Paying users now: ${sum(paid, 'subscribers')}. Together they bring in ${money(sales)} after Apple’s cut and can cost ${money(spent)}, so you keep at least ${money(sales - spent)} a month before the ${money(fixed)} of fixed bills.`;

  const predicted = [total(bill(atThisPace(months[0], today), rate, month)), total(max.lines)];
  $('predicted-title').textContent = `Predicted profit, ${monthName(month)}`;
  table('predicted', [['', (r) => r[0]], ['At this month’s pace', (r) => money(r[1])], ['If everyone uses their whole plan', (r) => money(r[2])]], [
    ['Sales after Apple’s cut', sales, sales],
    ['All costs, fixed bills included', ...predicted],
    ['Profit', ...predicted.map((n) => sales - n)],
  ]);
  $('predicted').tBodies[0].rows[2].className = 'total';

  const usage = (label, key) => ['', label, ...columns.map((c) => c.use[key])];
  table('lines', [['Company', (r) => r[0]], ['Pays for', (r) => r[1]], ...columns.map((c, i) => [c.title, (r) => r[i + 2]])], [
    ...max.lines.map(([company, label], i) => [company, label, ...columns.map((c) => money(c.lines[i][2]))]),
    ['Total', '', ...columns.map((c) => money(total(c.lines)))],
    usage('Analyses', 'analyses'), usage('Failed attempts', 'failed'), usage('Coach messages', 'coach'),
  ]);
  $('lines').tBodies[0].rows[max.lines.length].className = 'total';

  $('companies').replaceChildren();
  [...new Set(max.lines.map(([company]) => company))]
    .map((company) => [company, total(max.lines.filter((line) => line[0] === company))])
    .sort((a, b) => b[1] - a[1])
    .forEach(([company, n]) => {
      const share = Math.round((n / total(max.lines)) * 100);
      meter($('companies'), company, `${money(n)} (${share}%)`, share);
    });

  // One upload on its own day, so it pays the cold start.
  const empty = bill(none, rate, month);
  const one = bill({ ...none, analyses: 1, sessions: 1 }, rate, month)
    .map(([company, label, n], i) => [`${company}: ${label.toLowerCase()}`, n - empty[i][2]])
    .filter(([, n]) => n > 0);
  const each = one.reduce((n, line) => n + line[1], 0);
  $('each').replaceChildren();
  one.forEach(([label, n]) => meter($('each'), label, `$${n.toFixed(4)}`, (n / each) * 100));
  row($('each'), 'Total', `$${each.toFixed(4)}`);

  table('plans-table', [
    ['Plan', (p) => p.plan], ['Accounts', (p) => p.accounts],
    ['Analyses each', (p) => (p.plan === 'Free' ? '1 ever' : `${p.analyses_per_month} a month`)],
    ['Coach messages each', (p) => `${p.coach_per_day} a day`],
    ['Most analyses this month', (p) => p.accounts * p.analyses_per_month + p.unused_free],
  ], plans);

  const company = (m, name) => money(total(bill(m, rate, m.month).filter((line) => line[0] === name)));
  table('months', [
    ['Month', (m) => (m.month === month ? `${monthName(m.month)} so far` : monthName(m.month))],
    ['Analyses', (m) => m.analyses], ['Failed', (m) => m.failed], ['Coach messages', (m) => m.coach],
    ...['Supabase', 'Apple', 'Railway', 'RunPod', 'Google'].map((name) => [name, (m) => company(m, name)]),
    ['Total', (m) => money(total(bill(m, rate, m.month)))],
  ], months);

  table('rates', [
    ['What', (r) => r.label], ['Value', (r) => r.value], ['Unit', (r) => r.unit], ['Where it’s from', (r) => r.source],
  ], rates);
  $('costs').hidden = false;
}

start('admin_costs', render);
