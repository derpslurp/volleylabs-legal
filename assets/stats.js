const date = (v) => (v ? new Date(v).toLocaleDateString() : '-');
// A bare YYYY-MM-DD parses as UTC and would show as the day before in the US.
const day = (v) => new Date(`${v}T12:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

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
    ['Test purchase or free trial', count((u) => u.plan === 'test or trial')],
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

// The keys are the app's (SOURCES in mobile/lib/profileOptions.ts).
const SOURCES = {
  tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube', app_store: 'App Store search',
  friend: 'Friend, teammate or coach', other: 'Somewhere else',
};

// Each step is part of the one before it, so they share one scale.
const SOURCE_STEPS = [
  ['joined', 'Joined', () => true],
  ['analyzed', 'Ran an analysis', (u) => u.analyses > 0],
  ['paid', 'On a paid plan', (u) => u.plan === 'paid'],
];

function renderSources(users) {
  const answered = users.filter((u) => u.heard_from);
  const keys = [...new Set([...Object.keys(SOURCES), ...answered.map((u) => u.heard_from)])];
  const groups = keys.map((key) => {
    const people = answered.filter((u) => u.heard_from === key);
    return { name: SOURCES[key] || key, counts: SOURCE_STEPS.map(([, , test]) => people.filter(test).length) };
  }).sort((a, b) => b.counts[0] - a.counts[0]);
  const max = Math.max(1, groups[0].counts[0]);

  $('sources-legend').replaceChildren();
  SOURCE_STEPS.forEach(([step, label]) => { add($('sources-legend'), 'span', label).className = step; });
  $('sources').replaceChildren();
  groups.forEach(({ name, counts }) => {
    const group = add($('sources'), 'div');
    group.className = 'source';
    add(group, 'h4', name);
    const bars = add(group, 'div');
    SOURCE_STEPS.forEach(([step, label], i) => {
      const line = add(bars, 'div');
      line.className = `source-bar ${step}`;
      add(line, 'i').style.width = `${(counts[i] / max) * 100}%`;
      add(line, 'span', `${label}: `).className = 'sr';
      // The first bar's share is of everyone who answered; the others, of that source.
      const whole = i ? counts[0] : answered.length;
      add(line, 'b', whole ? `${counts[i]} (${Math.round((counts[i] / whole) * 100)}%)` : '0');
    });
  });
  $('sources-note').textContent = `${answered.length ? `${answered.length} answered. “Joined” shows each source’s share of them; the other two show the share of that source’s people.` : 'No answers yet. New players are asked during setup.'} ${users.length - answered.length} have no answer: they joined before we asked, or stopped before the question.`;
}

function render({ days, users, skills, test_accounts: testAccounts }) {
  renderSummary(days, users);
  renderSkills(skills || []);
  renderSources(users);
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
    ['Heard from', (u) => SOURCES[u.heard_from] || u.heard_from || '-'],
    ['Last seen', (u) => date(u.last_seen)], ['Signed up', (u) => date(u.signed_up)],
    ['Analyses', (u) => u.analyses], ['Last 30 days', (u) => u.analyses_30d],
    ['Failed', (u) => u.failed_attempts], ['Coach messages', (u) => u.coach_messages],
  ], users);
  $('stats').hidden = false;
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
const after = (time, mark) => new Date(time) > new Date(localStorage.getItem(mark) || 0);
const isNew = (r) => after(r.reported_at, 'reports-seen');
const isNewFeedback = (f) => after(f.created_at, 'feedback-seen');

// Reports and feedback load on their own; the tab counts both.
const unseen = {};
function countNew(section, n) {
  unseen[section] = n;
  const total = Object.values(unseen).reduce((a, b) => a + b, 0);
  document.title = `${total ? `(${total}) ` : ''}VolleyLabs stats`;
}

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

function messageLine(list, m) {
  add(list, 'p', `You: ${m.message}`).className = 'said';
  add(list, 'p', `Sent ${new Date(m.created_at).toLocaleString()}. ${m.read_at ? `Read ${new Date(m.read_at).toLocaleString()}` : 'Not read yet'}`).className = 'meta';
}

// The player sees it the next time they open the app.
function messageBox(card, r, token) {
  r.messages ||= [];
  const list = add(card, 'div');
  r.messages.forEach((m) => messageLine(list, m));
  const text = add(card, 'textarea');
  text.maxLength = 1000;
  text.rows = 3;
  text.placeholder = 'Write to them. It shows the next time they open the app.';
  text.setAttribute('aria-label', `Message to ${r.email || 'this guest'}`);
  // Kept on the report, because "Mark all as seen" redraws the cards.
  text.value = r.draft || '';
  text.oninput = () => { r.draft = text.value; };
  const send = add(card, 'button', 'Send message');
  send.className = 'ghost';
  const status = add(card, 'p');
  status.className = 'meta';
  status.setAttribute('role', 'status');
  send.onclick = async () => {
    const message = text.value.trim();
    if (!message) { status.textContent = 'Write a message first.'; return; }
    send.disabled = text.disabled = true;
    status.textContent = 'Sending...';
    try {
      const res = await call(token, '/rest/v1/rpc/admin_send_message', { p_analysis_id: r.analysis_id, p_message: message });
      if (res.status === 401) throw new Error('your sign-in expired: copy your message, then reload');
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || res.status);
      const sent = await res.json();
      r.messages.push(sent);
      messageLine(list, sent);
      text.value = r.draft = '';
      status.textContent = 'Sent.';
    } catch (e) {
      status.textContent = `Couldn’t send (${e.message}).`;
    }
    send.disabled = text.disabled = false;
  };
}

function reportCard(r, stills, clips, token) {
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
  messageBox(card, r, token);
}

function renderReports(reports, stills, clips, token) {
  const fresh = reports.filter(isNew).length;
  $('report-list').replaceChildren();
  reports.forEach((r) => reportCard(r, stills, clips, token));
  $('reports-status').textContent = fresh ? `${fresh} new ${fresh === 1 ? 'report' : 'reports'}`
    : reports.length ? 'Nothing new' : 'No one has reported an analysis yet';
  $('reports-status').className = fresh ? 'new' : '';
  $('reports-seen').hidden = !fresh;
  // The newest report's own time, not this computer's clock.
  $('reports-seen').onclick = () => {
    localStorage.setItem('reports-seen', reports[0].reported_at);
    renderReports(reports, stills, clips, token);
  };
  countNew('reports', fresh);
}

// On its own, so a problem here never hides the stats.
async function loadReports(token) {
  $('hide-seen-row').hidden = false;
  $('hide-seen').checked = localStorage.getItem('hide-seen') === 'yes';
  $('hide-seen').onchange = () => {
    localStorage.setItem('hide-seen', $('hide-seen').checked ? 'yes' : 'no');
    document.body.classList.toggle('hide-seen', $('hide-seen').checked);
  };
  $('hide-seen').onchange();
  $('reports').hidden = false;
  try {
    const res = await call(token, '/rest/v1/rpc/admin_reports');
    if (!res.ok) throw new Error(res.status);
    const reports = await res.json();
    const [stills, clips] = await Promise.all([
      links(token, 'thumbnails', reports.flatMap((r) => (r.keyframes || []).map(stillPath)).filter(Boolean)),
      links(token, 'clip-uploads', reports.map((r) => r.clip_key).filter(Boolean)),
    ]);
    renderReports(reports, stills, clips, token);
  } catch (e) {
    $('reports-status').textContent = `Couldn’t load reports (${e.message}). Reload to try again.`;
  }
}

function renderFeedback(items) {
  const fresh = items.filter(isNewFeedback).length;
  $('feedback-list').replaceChildren();
  items.forEach((f) => {
    const card = add($('feedback-list'), 'article');
    card.className = `panel report${isNewFeedback(f) ? ' new' : ''}`;
    add(card, 'h3', `${isNewFeedback(f) ? 'New: ' : ''}${f.email || `Guest ${f.user_id.slice(0, 8)}`}`);
    add(card, 'p', f.message).className = 'said';
    add(card, 'p', `Sent ${new Date(f.created_at).toLocaleString()}. ${appLine(f.app_info)}`).className = 'meta';
  });
  $('feedback-status').textContent = fresh ? `${fresh} new ${fresh === 1 ? 'message' : 'messages'}`
    : items.length ? 'Nothing new' : 'No one has sent feedback yet';
  $('feedback-status').className = fresh ? 'new' : '';
  $('feedback-seen').hidden = !fresh;
  $('feedback-seen').onclick = () => {
    localStorage.setItem('feedback-seen', items[0].created_at);
    renderFeedback(items);
  };
  countNew('feedback', fresh);
}

async function loadFeedback(token) {
  $('feedback').hidden = false;
  try {
    const res = await call(token, '/rest/v1/rpc/admin_feedback');
    if (!res.ok) throw new Error(res.status);
    renderFeedback(await res.json());
  } catch (e) {
    $('feedback-status').textContent = `Couldn’t load feedback (${e.message}). Reload to try again.`;
  }
}

start('admin_stats', render, (token) => { loadReports(token); loadFeedback(token); });
