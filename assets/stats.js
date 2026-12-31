const SUPABASE_URL = 'https://wbelwbilzxdzvbaozflf.supabase.co';
// The app's public (anon / publishable) key. NEVER the service_role or secret key.
const PUBLIC_KEY = 'sb_publishable_7Z7al51NmXLDzpbdqColxw_1PyUEpI0';

const $ = (id) => document.getElementById(id);
const date = (v) => (v ? new Date(v).toLocaleDateString() : '-');
// A bare YYYY-MM-DD parses as UTC and would show as the day before in the US.
const day = (v) => new Date(`${v}T12:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

function show(message, signedIn) {
  $('message').textContent = message;
  $('sign-in').hidden = signedIn;
  $('sign-out').hidden = !signedIn;
}

// Names and emails are typed by users, so everything goes in as text, never HTML.
function add(parent, tag, text = '') {
  const node = parent.appendChild(document.createElement(tag));
  node.textContent = text;
  return node;
}

function table(id, columns, rows) {
  $(id).replaceChildren();
  const head = add(add($(id), 'thead'), 'tr');
  columns.forEach(([title]) => { add(head, 'th', title).scope = 'col'; });
  const body = add($(id), 'tbody');
  rows.forEach((row) => {
    const tr = add(body, 'tr');
    columns.forEach(([, value]) => add(tr, 'td', value(row)));
  });
}

function row(parent, label, value) {
  const line = add(parent, 'div');
  line.className = 'row';
  add(line, 'span', label);
  add(line, 'b', value);
}

function meter(parent, label, value, percent) {
  row(parent, label, value);
  const track = add(parent, 'div');
  track.className = 'meter';
  add(track, 'i').style.width = `${percent}%`;
}

const sum = (rows, key) => rows.reduce((n, r) => n + r[key], 0);

function change(now, before) {
  if (now === before) return 'Same as the 30 days before';
  return `${now > before ? '▲ Up' : '▼ Down'} from ${before} the 30 days before`;
}

function renderSummary(days, users) {
  const now = days.slice(0, 30);
  const before = days.slice(30, 60);
  const count = (test) => users.filter(test).length;
  const active = count((u) => u.analyses_30d || u.coach_messages_30d);
  const analyses = sum(now, 'analyses');
  const analysts = count((u) => u.analyses_30d);
  const seen = count((u) => u.last_seen && Date.now() - new Date(u.last_seen) < 7 * 864e5);

  $('tiles').replaceChildren();
  [
    ['Active users', active, 'Ran an analysis or used the coach', `${seen} opened the app in the last 7 days`],
    ['Analyses', analyses, change(analyses, sum(before, 'analyses')),
      analysts ? `${(analyses / analysts).toFixed(1)} per person who ran one` : ''],
    ['New accounts', sum(now, 'signups'), change(sum(now, 'signups'), sum(before, 'signups')), ''],
    // No comparison: earlier history was never kept.
    ['Coach messages', sum(now, 'coach_messages'), '', 'Fully counted since Dec 28, 2026'],
  ].forEach(([label, value, delta, note]) => {
    const tile = add($('tiles'), 'div');
    tile.className = 'tile';
    add(tile, 'span', label);
    add(tile, 'b', value);
    if (delta) add(tile, 'small', delta).className = 'change';
    if (note) add(tile, 'small', note);
  });

  $('funnel').replaceChildren();
  [
    ['Opened an account', users.length],
    ['Ran an analysis', count((u) => u.analyses >= 1)],
    ['Ran a second one', count((u) => u.analyses >= 2)],
    ['Ran five or more', count((u) => u.analyses >= 5)],
  ].forEach(([label, n]) => {
    const share = users.length ? Math.round((n / users.length) * 100) : 0;
    meter($('funnel'), label, `${n} (${share}%)`, share);
  });

  $('plans').replaceChildren();
  [
    ['Paid plan', count((u) => u.plan === 'paid')],
    ['Free Pro from you', count((u) => u.plan === 'granted')],
    ['Free plan', count((u) => u.plan === 'free')],
    ['Signed up with email', count((u) => u.email)],
    ['Guests, no email', count((u) => !u.email)],
  ].forEach(([label, n]) => row($('plans'), label, n));
}

function renderSkills(skills) {
  const total = sum(skills, 'analyses');
  $('skills').replaceChildren();
  skills.forEach((s) => {
    const share = Math.round((s.analyses / total) * 100);
    const name = s.skill[0].toUpperCase() + s.skill.slice(1);
    meter($('skills'), `${name}: average score ${s.average_score}, ${s.analyses_30d} in the last 30 days`, `${s.analyses} (${share}%)`, share);
  });
  $('skills-panel').hidden = !skills.length;
}

function render({ days, users, skills, test_accounts: testAccounts }) {
  renderSummary(days, users);
  renderSkills(skills || []);
  $('left-out').textContent = testAccounts ? `${testAccounts} test accounts are left out of everything on this page.` : '';
  const recent = days.slice(0, 30).reverse();
  const total = sum(recent, 'analyses');

  const max = Math.max(1, ...recent.map((d) => d.analyses));
  const summary = `${total} in total, ${max} on the busiest day`;
  $('readout').textContent = total ? summary : 'None yet';
  $('bars').replaceChildren();
  recent.forEach((d) => {
    const bar = add($('bars'), 'div');
    bar.className = 'day-bar';
    add(bar, 'i').style.height = `${(d.analyses / max) * 100}%`;
    bar.onpointerenter = () => {
      $('readout').textContent = `${day(d.day)}: ${d.analyses} analyses, ${d.active_users} active users, ${d.coach_messages} coach messages`;
    };
  });
  $('axis').replaceChildren();
  add($('axis'), 'span', day(recent[0].day));
  add($('axis'), 'span', day(recent.at(-1).day));

  table('days', [
    ['Day', (d) => day(d.day)], ['Active users', (d) => d.active_users], ['Signups', (d) => d.signups],
    ['Analyses', (d) => d.analyses], ['Failed', (d) => d.failed_attempts], ['Coach messages', (d) => d.coach_messages],
  ], days);
  table('users', [
    ['User', (u) => u.email || `Guest ${u.user_id.slice(0, 8)}`], ['Name', (u) => u.first_name || '-'], ['Plan', (u) => u.plan],
    ['Last seen', (u) => date(u.last_seen)], ['Signed up', (u) => date(u.signed_up)],
    ['Analyses', (u) => u.analyses], ['Last 30 days', (u) => u.analyses_30d],
    ['Failed', (u) => u.failed_attempts], ['Coach messages', (u) => u.coach_messages],
  ], users);
  $('stats').hidden = false;
}

function call(token, path, body = {}) {
  return fetch(`${SUPABASE_URL}${path}`, {
    method: 'POST',
    headers: { apikey: PUBLIC_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

// Private files open only through short-lived links. Returns { path: link };
// a file that is gone is simply missing from it.
async function links(token, bucket, paths) {
  if (!paths.length) return {};
  const res = await call(token, `/storage/v1/object/sign/${bucket}`, { expiresIn: 3600, paths });
  if (!res.ok) return {};
  return Object.fromEntries((await res.json()).filter((f) => f.signedURL)
    .map((f) => [f.path, `${SUPABASE_URL}/storage/v1${f.signedURL}`]));
}

const stillPath = (k) => (k.thumbnail_url || '').split('/thumbnails/')[1]?.split('?')[0];
const isNew = (r) => new Date(r.reported_at) > new Date(localStorage.getItem('reports-seen') || 0);

function appLine(text) {
  try {
    const a = JSON.parse(text);
    return `App ${a.version} (${a.build || '-'}), ${a.updateId ? `update ${a.updateId.slice(0, 7)}` : 'no update'}, ${a.os}`;
  } catch {
    return text || 'App version unknown';
  }
}

function tapLine(debug) {
  const seed = debug?.seed;
  if (!seed) return 'Where they marked themselves: not saved';
  const { x, y, w, h } = seed.bbox;
  const at = [x + w / 2, y + h / 2].map((n) => `${Math.round(n * 100)}%`);
  return `Marked themselves at ${seed.time_sec.toFixed(2)}s, ${at[0]} across and ${at[1]} down`;
}

function reportCard(r, stills, clips) {
  const card = add($('report-list'), 'article');
  card.className = `panel report${isNew(r) ? ' new' : ''}`;
  add(card, 'h3', `${isNew(r) ? 'New: ' : ''}${r.skill[0].toUpperCase() + r.skill.slice(1)}, scored ${r.overall_score}`);
  add(card, 'p', `${r.email || `Guest ${r.user_id.slice(0, 8)}`} reported it ${new Date(r.reported_at).toLocaleString()}`).className = 'meta';
  if (r.note) add(card, 'p', `They said: ${r.note}`);
  if (r.top_fix) add(card, 'p', `Top fix: ${r.top_fix.issue} ${r.top_fix.cue}`);
  if (r.what_happened) add(card, 'p', `What happened: ${r.what_happened}`);

  const clip = clips[r.clip_key];
  if (clip) {
    const video = add(card, 'video');
    video.controls = true;
    video.preload = 'metadata';
    video.src = clip;
    // Some browsers can't play iPhone video, so the file is always reachable.
    const link = add(add(card, 'p'), 'a', 'Open the clip file');
    link.href = clip;
    link.target = '_blank';
    link.rel = 'noopener';
  } else {
    add(card, 'p', 'No clip: their phone no longer had it, or its 30 days are up.').className = 'meta';
  }

  const strip = add(card, 'div');
  strip.className = 'stills';
  (r.keyframes || []).forEach((k) => {
    const figure = add(strip, 'figure');
    const name = k.type.replaceAll('_', ' ');
    if (stills[stillPath(k)]) {
      const img = add(figure, 'img');
      img.alt = name;
      img.src = stills[stillPath(k)];
    }
    add(figure, 'b', `${name}, ${k.timestamp_sec.toFixed(2)}s`);
    add(figure, 'span', k.feedback || '');
  });

  const more = add(card, 'details');
  add(more, 'summary', 'Scores and debug details');
  Object.entries(r.sub_scores || {}).forEach(([name, score]) => row(more, name.replaceAll('_', ' '), score ?? '-'));
  [
    r.user_context && `Note before the analysis: ${r.user_context}`,
    tapLine(r.debug),
    `Model ${r.debug?.model || 'unknown'}, backend ${r.debug?.web_commit?.slice(0, 7) || 'unknown'}`,
    appLine(r.app_info),
    `Analyzed ${new Date(r.analyzed_at).toLocaleString()}`,
    `Analysis ${r.analysis_id}`,
    r.clip_key && `Clip ${r.clip_key}`,
  ].filter(Boolean).forEach((line) => { add(more, 'p', line).className = 'meta'; });
}

function renderReports(reports, stills, clips) {
  const fresh = reports.filter(isNew).length;
  $('report-list').replaceChildren();
  reports.forEach((r) => reportCard(r, stills, clips));
  $('reports-status').textContent = fresh ? `${fresh} new ${fresh === 1 ? 'report' : 'reports'}`
    : reports.length ? 'Nothing new' : 'No one has reported an analysis yet';
  $('reports-status').className = fresh ? 'new' : '';
  $('reports-seen').hidden = !fresh;
  // The newest report's own time, not this computer's clock.
  $('reports-seen').onclick = () => {
    localStorage.setItem('reports-seen', reports[0].reported_at);
    renderReports(reports, stills, clips);
  };
  document.title = `${fresh ? `(${fresh}) ` : ''}VolleyLabs stats`;
}

// On its own, so a problem here never hides the stats.
async function loadReports(token) {
  $('reports').hidden = false;
  try {
    const res = await call(token, '/rest/v1/rpc/admin_reports');
    if (!res.ok) throw new Error(res.status);
    const reports = await res.json();
    const [stills, clips] = await Promise.all([
      links(token, 'thumbnails', reports.flatMap((r) => (r.keyframes || []).map(stillPath)).filter(Boolean)),
      links(token, 'clip-uploads', reports.map((r) => r.clip_key).filter(Boolean)),
    ]);
    renderReports(reports, stills, clips);
  } catch (e) {
    $('reports-status').textContent = `Couldn’t load reports (${e.message}). Reload to try again.`;
  }
}

async function load() {
  // Google sends the sign-in back in the address; move it out of there at once.
  const back = new URLSearchParams(location.hash.slice(1));
  if (location.hash) history.replaceState(null, '', location.pathname);
  if (back.get('access_token')) sessionStorage.setItem('token', back.get('access_token'));

  const token = sessionStorage.getItem('token');
  if (!token) return show(back.get('error_description') || 'Private page. Sign in to continue.', false);
  show('Loading...', true);
  try {
    const res = await call(token, '/rest/v1/rpc/admin_stats');
    if (res.status === 401) {
      sessionStorage.removeItem('token');
      return show('Your sign-in expired. Sign in again.', false);
    }
    if (res.status === 403) return show('This account can’t see stats. Sign out and use the owner account.', true);
    loadReports(token);
    if (!res.ok) throw new Error(res.status);
    render(await res.json());
    show('', true);
  } catch (e) {
    show(`Couldn’t load stats (${e.message}). Reload to try again.`, true);
  }
}

$('sign-in').onclick = () => {
  location.href = `${SUPABASE_URL}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(`${location.origin}/stats.html`)}`;
};
$('sign-out').onclick = () => {
  sessionStorage.removeItem('token');
  location.reload();
};
load();
