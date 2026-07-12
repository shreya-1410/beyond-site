const API = '/api/content';

const editables = Array.from(document.querySelectorAll('.editable'));
const defaults = {};
editables.forEach(el => { defaults[el.dataset.key] = el.innerHTML; });

let editPassword = null; // held in memory only, never persisted, cleared on "Done editing"
let apiAvailable = true; // false when there's no live backend (e.g. opened as a local file)
const LOCAL_KEY = 'beyond-local-preview-content';

async function loadContent() {
  try {
    const res = await fetch(API);
    if (!res.ok) throw new Error('api unreachable');
    const data = await res.json();
    editables.forEach(el => {
      const key = el.dataset.key;
      if (data[key] !== undefined) el.innerHTML = data[key];
    });
  } catch (e) {
    apiAvailable = false;
    const saved = JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}');
    editables.forEach(el => {
      const key = el.dataset.key;
      if (saved[key] !== undefined) el.innerHTML = saved[key];
    });
  }
}

async function saveContent() {
  const content = {};
  editables.forEach(el => { content[el.dataset.key] = el.innerHTML; });

  if (!apiAvailable) {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(content));
    return;
  }
  try {
    await fetch(API, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password: editPassword, action: 'save', content })
    });
  } catch (e) {
    // ignore network errors on autosave
  }
}

async function verifyPassword(pw) {
  try {
    const res = await fetch(API, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password: pw, action: 'verify' })
    });
    return res.ok;
  } catch (e) {
    return false;
  }
}

loadContent();

// --- Password modal ---
const lockBtn = document.getElementById('edit-lock-btn');
const modal = document.getElementById('password-modal');
const passwordInput = document.getElementById('password-input');
const passwordError = document.getElementById('password-error');
const passwordSubmit = document.getElementById('password-submit');
const passwordCancel = document.getElementById('password-cancel');

function openModal() {
  modal.classList.remove('hidden');
  passwordError.classList.add('hidden');
  passwordInput.value = '';
  passwordInput.focus();
}
function closeModal() { modal.classList.add('hidden'); }

lockBtn.addEventListener('click', () => {
  if (!apiAvailable) {
    setEditing(true); // local preview — no backend to check a password against
    return;
  }
  openModal();
});
passwordCancel.addEventListener('click', closeModal);
modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });

async function attemptUnlock() {
  const pw = passwordInput.value;
  const ok = await verifyPassword(pw);
  if (ok) {
    editPassword = pw;
    closeModal();
    setEditing(true);
  } else {
    passwordError.classList.remove('hidden');
  }
}
passwordSubmit.addEventListener('click', attemptUnlock);
passwordInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') attemptUnlock(); });

// --- Edit mode ---
const editBar = document.getElementById('edit-bar');
const resetBtn = document.getElementById('reset-content');
const doneBtn = document.getElementById('edit-done');

function setEditing(on) {
  document.body.classList.toggle('editing', on);
  editBar.classList.toggle('hidden', !on);
  editables.forEach(el => { el.contentEditable = on; });
  if (!on) editPassword = null;
}

doneBtn.addEventListener('click', () => setEditing(false));

resetBtn.addEventListener('click', async () => {
  if (!confirm('Reset all edited text back to the original site copy for everyone?')) return;
  editables.forEach(el => { el.innerHTML = defaults[el.dataset.key]; });
  await saveContent();
});

editables.forEach(el => {
  el.addEventListener('blur', saveContent);
  el.addEventListener('input', () => { clearTimeout(el._t); el._t = setTimeout(saveContent, 600); });
});

// --- Tabs (Volunteer / Get Help / Partner / Donate / General) ---
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    document.querySelector(`.tab-panel[data-panel="${btn.dataset.tab}"]`).classList.add('active');
  });
});

// --- Netlify forms (Volunteer / Partner / Donate) ---
document.querySelectorAll('.mini-form').forEach(form => {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const statusEl = form.querySelector('.form-status');
    const submitBtn = form.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    try {
      await fetch('/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(new FormData(form)).toString()
      });
      form.querySelectorAll('input, select, textarea').forEach(el => { if (el.name !== 'form-name') el.value = ''; });
      statusEl.textContent = "Thanks — we'll be in touch!";
      statusEl.className = 'form-status success';
    } catch (err) {
      statusEl.textContent = 'Something went wrong — please try again.';
      statusEl.className = 'form-status error';
    }
    submitBtn.disabled = false;
  });
});

// --- Fade-in on scroll ---
const observer = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      entry.target.style.opacity = 1;
      entry.target.style.transform = 'translateY(0)';
      observer.unobserve(entry.target);
    }
  });
}, { threshold: 0.1 });

document.querySelectorAll('.program-feature, .ripple-card').forEach(el => {
  el.style.opacity = 0;
  el.style.transform = 'translateY(24px)';
  el.style.transition = 'opacity 0.6s ease, transform 0.6s ease';
  observer.observe(el);
});
