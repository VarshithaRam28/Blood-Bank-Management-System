const root = document.getElementById('app-root');
let currentUser = null;

function el(tag, attrs = {}, text = '') {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'className') node.className = v;
    else node.setAttribute(k, v);
  }
  if (text) node.textContent = text;
  return node;
}

async function api(path, options = {}) {
  const res = await fetch('/api' + path, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

async function renderInventoryView() {
  root.replaceChildren();
  const h1 = el('h1', {}, 'Blood Group Availability');
  const grid = el('div', { className: 'grid-4' });
  root.append(h1, grid);

  try {
    const data = await api('/public/inventory');
    for (const item of data.all_groups || []) {
      const card = el('div', { className: 'card' });
      card.append(
        el('h3', {}, item.blood_group),
        el('p', {}, `${item.units_available} unit(s) available`),
        el('p', {}, `Status: ${item.stock_status}`)
      );
      grid.append(card);
    }
  } catch (err) {
    root.append(el('p', {}, err.message));
  }
}

async function renderLoginView() {
  root.replaceChildren();
  const h1 = el('h1', {}, 'Sign In');
  const form = el('form', { className: 'form-stack' });
  const email = el('input', { type: 'email', placeholder: 'Email address', required: 'true' });
  const password = el('input', { type: 'password', placeholder: 'Password', required: 'true' });
  const msg = el('p', {});
  const btn = el('button', { type: 'submit', className: 'btn-primary' }, 'Sign In');
  form.append(email, password, btn, msg);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await api('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: email.value, password: password.value }),
      });
      currentUser = res.user;
      window.location.hash = currentUser.role === 'admin' ? '#admin' : '#dashboard';
    } catch (err) {
      msg.textContent = err.message;
    }
  });
  root.append(h1, form);
}

async function renderRegisterView() {
  root.replaceChildren();
  const h1 = el('h1', {}, 'Blood Seeker Registration');
  const form = el('form', { className: 'form-stack' });
  const name = el('input', { type: 'text', placeholder: 'Full name', required: 'true' });
  const email = el('input', { type: 'email', placeholder: 'Email address', required: 'true' });
  const phone = el('input', { type: 'tel', placeholder: '+91 90000 00000', required: 'true' });
  const password = el('input', { type: 'password', placeholder: 'Password (min 8 chars)', required: 'true' });
  const msg = el('p', {});
  const btn = el('button', { type: 'submit', className: 'btn-primary' }, 'Create Account');
  form.append(name, email, phone, password, btn, msg);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await api('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          full_name: name.value,
          email: email.value,
          phone: phone.value,
          password: password.value,
        }),
      });
      currentUser = res.user;
      window.location.hash = '#dashboard';
    } catch (err) {
      msg.textContent = err.message;
    }
  });
  root.append(h1, form);
}

async function route() {
  const hash = window.location.hash || '#landing';
  if (hash === '#login') return renderLoginView();
  if (hash === '#register') return renderRegisterView();
  return renderInventoryView();
}

window.addEventListener('hashchange', route);
route();
