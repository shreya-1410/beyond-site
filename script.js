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
  document.getElementById('publish-experience')?.classList.toggle('hidden', !on);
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

// --- Tabs (Volunteer / Get Help / Partner / Donate / General), each with its own URL ---
const TAB_ROUTES = {
  volunteer: '/volunteer',
  request: '/seekhelp',
  partner: '/partner',
  donate: '/donate',
  general: '/general',
  experience: '/myexperience'
};

function activateTab(tabKey, updateUrl) {
  document.querySelectorAll('.tab-btn, .tab-link').forEach(b => b.classList.toggle('active', b.dataset.tab === tabKey));
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.dataset.panel === tabKey));
  if (updateUrl) {
    const path = TAB_ROUTES[tabKey] || '/';
    if (location.pathname !== path) history.pushState({ tab: tabKey }, '', path);
  }
}

document.querySelectorAll('.tab-btn, .tab-link').forEach(btn => {
  btn.addEventListener('click', () => activateTab(btn.dataset.tab, true));
});

window.addEventListener('popstate', () => {
  const key = Object.keys(TAB_ROUTES).find(k => TAB_ROUTES[k] === location.pathname);
  activateTab(key || 'volunteer', false);
});

(function initTabFromUrl() {
  const key = Object.keys(TAB_ROUTES).find(k => TAB_ROUTES[k] === location.pathname);
  if (key) {
    activateTab(key, false);
    window.addEventListener('load', () => {
      document.querySelector('#involved')?.scrollIntoView();
    });
  }
})();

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

// --- Experiences wall ---
function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

async function loadExperiences() {
  try {
    const res = await fetch('/api/experiences');
    if (!res.ok) return;
    const list = await res.json();
    const wall = document.getElementById('experiences-wall');
    const listEl = document.getElementById('experiences-list');
    if (!Array.isArray(list) || list.length === 0) {
      wall.classList.add('hidden');
      return;
    }
    listEl.innerHTML = list.map(item => `
      <div class="experience-card">
        <p class="experience-story">"${escapeHtml(item.story)}"</p>
        <p class="experience-meta">— ${escapeHtml(item.seniorName)}, on being helped by <strong>${escapeHtml(item.volunteerName)}</strong></p>
      </div>
    `).join('');
    wall.classList.remove('hidden');
  } catch (e) {
    // experiences API not reachable (e.g. local preview) — leave wall hidden
  }
}
loadExperiences();

// --- Publish an experience (staff only) ---
const pubSubmit = document.getElementById('pub-submit');
if (pubSubmit) {
  pubSubmit.addEventListener('click', async () => {
    const seniorName = document.getElementById('pub-senior-name').value.trim();
    const volunteerName = document.getElementById('pub-volunteer-name').value.trim();
    const volunteerEmail = document.getElementById('pub-volunteer-email').value.trim();
    const story = document.getElementById('pub-story').value.trim();
    const statusEl = document.getElementById('pub-status');

    if (!seniorName || !volunteerName || !story) {
      statusEl.textContent = 'Fill in at least the senior name, volunteer name, and story.';
      statusEl.className = 'form-status error';
      return;
    }

    pubSubmit.disabled = true;
    try {
      const res = await fetch('/api/experiences', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ password: editPassword, action: 'publish', seniorName, volunteerName, volunteerEmail, story })
      });
      const data = await res.json();
      if (!res.ok) {
        statusEl.textContent = data.error || 'Could not publish.';
        statusEl.className = 'form-status error';
      } else {
        statusEl.textContent = data.emailSent ? 'Published and emailed the volunteer!' : `Published, but no email was sent (${data.emailReason || 'no email provided'}).`;
        statusEl.className = 'form-status success';
        document.getElementById('pub-senior-name').value = '';
        document.getElementById('pub-volunteer-name').value = '';
        document.getElementById('pub-volunteer-email').value = '';
        document.getElementById('pub-story').value = '';
        loadExperiences();
      }
    } catch (e) {
      statusEl.textContent = 'Something went wrong — please try again.';
      statusEl.className = 'form-status error';
    }
    statusEl.classList.remove('hidden');
    pubSubmit.disabled = false;
  });
}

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
