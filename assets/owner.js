// Shared by the owner pages, stats.html and costs.html: sign-in, loading and
// building the page. The pages are public and hold no data; the database
// functions they call answer only the owner's account.
const SUPABASE_URL = 'https://wbelwbilzxdzvbaozflf.supabase.co';
// The app's public (anon / publishable) key. NEVER the service_role or secret key.
const PUBLIC_KEY = 'sb_publishable_7Z7al51NmXLDzpbdqColxw_1PyUEpI0';

const $ = (id) => document.getElementById(id);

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

function call(token, path, body = {}) {
  return fetch(`${SUPABASE_URL}${path}`, {
    method: 'POST',
    headers: { apikey: PUBLIC_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

// Signs in, then hands what the database function `rpc` returns to render().
// `also(token)` loads anything that must not depend on it.
async function start(rpc, render, also) {
  $('sign-in').onclick = () => {
    // Supabase only sends sign-ins back to stats.html, which then returns here.
    sessionStorage.setItem('return-to', location.pathname);
    location.href = `${SUPABASE_URL}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(`${location.origin}/stats.html`)}`;
  };
  $('sign-out').onclick = () => {
    sessionStorage.removeItem('token');
    location.reload();
  };

  // Google sends the sign-in back in the address; move it out of there at once.
  const back = new URLSearchParams(location.hash.slice(1));
  if (location.hash) history.replaceState(null, '', location.pathname);
  if (back.get('access_token')) {
    sessionStorage.setItem('token', back.get('access_token'));
    const page = sessionStorage.getItem('return-to');
    sessionStorage.removeItem('return-to');
    if (page && page !== location.pathname) return location.replace(page);
  }

  const token = sessionStorage.getItem('token');
  if (!token) return show(back.get('error_description') || 'Private page. Sign in to continue.', false);
  show('Loading...', true);
  try {
    const res = await call(token, `/rest/v1/rpc/${rpc}`);
    if (res.status === 401) {
      sessionStorage.removeItem('token');
      return show('Your sign-in expired. Sign in again.', false);
    }
    if (res.status === 403) return show('This account can’t see this page. Sign out and use the owner account.', true);
    also?.(token);
    if (!res.ok) throw new Error(res.status);
    render(await res.json());
    show('', true);
  } catch (e) {
    show(`Couldn’t load this page (${e.message}). Reload to try again.`, true);
  }
}
