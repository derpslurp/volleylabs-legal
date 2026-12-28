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

function render({ days, users }) {
  const recent = days.slice(0, 30).reverse();
  const total = recent.reduce((sum, d) => sum + d.analyses, 0);
  $('tiles').replaceChildren();
  [
    ['Accounts', users.length],
    ['Active, last 30 days', users.filter((u) => u.analyses_30d || u.coach_messages_30d).length],
    ['Analyses, last 30 days', total],
    ['Paying', users.filter((u) => u.plan === 'paid').length],
  ].forEach(([label, value]) => {
    const tile = add($('tiles'), 'div');
    tile.className = 'tile';
    add(tile, 'span', label);
    add(tile, 'b', value);
  });

  const max = Math.max(1, ...recent.map((d) => d.analyses));
  const summary = `${total} in total, ${max} on the busiest day`;
  $('readout').textContent = total ? summary : 'None yet';
  $('bars').replaceChildren();
  recent.forEach((d) => {
    const bar = add($('bars'), 'div');
    bar.className = 'bar';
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

async function load() {
  // Google sends the sign-in back in the address; move it out of there at once.
  const back = new URLSearchParams(location.hash.slice(1));
  if (location.hash) history.replaceState(null, '', location.pathname);
  if (back.get('access_token')) sessionStorage.setItem('token', back.get('access_token'));

  const token = sessionStorage.getItem('token');
  if (!token) return show(back.get('error_description') || 'Private page. Sign in to continue.', false);
  show('Loading...', true);
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/admin_stats`, {
      method: 'POST',
      headers: { apikey: PUBLIC_KEY, Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) {
      sessionStorage.removeItem('token');
      return show('Your sign-in expired. Sign in again.', false);
    }
    if (res.status === 403) return show('This account can’t see stats. Sign out and use the owner account.', true);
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
