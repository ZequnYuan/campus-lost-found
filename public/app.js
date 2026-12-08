const authPanel = document.querySelector('#auth-panel');
const registerPanel = document.querySelector('#register-panel');
const appContent = document.querySelector('#app-content');
const authStatus = document.querySelector('#auth-status');
let token = sessionStorage.getItem('campusLfToken');

async function api(url, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.body) headers['Content-Type'] = 'application/json';
  if (token) headers['X-Session-Token'] = token;
  const response = await fetch(url, { ...options, headers });
  const data = response.status === 204 ? null : await response.json();
  if (!response.ok) throw new Error(data.error || 'Request failed');
  return data;
}

function setSignedIn(user) {
  authPanel.hidden = true;
  registerPanel.hidden = true;
  appContent.hidden = false;
  adminReviewView.mount(user);
  authStatus.innerHTML = `<span>${escapeHtml(user.username)}</span> <button id="logout" type="button">Sign out</button>`;
  document.querySelector('#logout').addEventListener('click', async () => {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
    sessionStorage.removeItem('campusLfToken');
    token = null;
    location.reload();
  });
  searchReports();
}

function escapeHtml(value) {
  const span = document.createElement('span');
  span.textContent = value == null ? '' : String(value);
  return span.innerHTML;
}

const claimSubmissionView = new ClaimSubmissionView(api);
const adminReviewView = new AdminReviewView(api);

async function restoreSession() {
  if (!token) return;
  try {
    const data = await api('/api/auth/me');
    setSignedIn(data.user);
  } catch {
    sessionStorage.removeItem('campusLfToken');
    token = null;
  }
}

document.querySelector('#show-register').addEventListener('click', () => {
  authPanel.hidden = true;
  registerPanel.hidden = false;
});

document.querySelector('#login-form').addEventListener('submit', async (event) => {
  event.preventEventDefault?.();
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const message = document.querySelector('#login-message');
  message.textContent = '';
  try {
    const data = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(Object.fromEntries(form))
    });
    token = data.token;
    sessionStorage.setItem('campusLfToken', token);
    setSignedIn(data.user);
  } catch (error) {
    message.textContent = error.message;
  }
});

document.querySelector('#register-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const message = document.querySelector('#register-message');
  message.textContent = '';
  try {
    await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(Object.fromEntries(form))
    });
    message.style.color = '#237a57';
    message.textContent = 'Account created. Sign in to continue.';
  } catch (error) {
    message.style.color = '#a83b32';
    message.textContent = error.message;
  }
});

document.querySelector('#report-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const reportForm = event.currentTarget;
  const form = new FormData(reportForm);
  const message = document.querySelector('#report-message');
  message.style.color = '#a83b32';
  message.textContent = '';

  try {
    await api('/api/reports', {
      method: 'POST',
      body: JSON.stringify(Object.fromEntries(form))
    });
    message.style.color = '#237a57';
    message.textContent = 'Report saved.';
    reportForm.reset();
    searchReports();
  } catch (error) {
    message.textContent = error.message;
  }
});

async function searchReports(params = {}) {
  if (!token) return;
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value) query.set(key, value);
  });
  try {
    const reports = await api(`/api/reports/search?${query}`);
    renderReports(reports);
  } catch (error) {
    document.querySelector('#search-results').textContent = error.message;
  }
}

document.querySelector('#search-form').addEventListener('submit', (event) => {
  event.preventEventDefault?.();
  event.preventDefault();
  searchReports(Object.fromEntries(new FormData(event.currentTarget)));
});

function renderReports(reports) {
  const container = document.querySelector('#search-results');
  if (!reports.length) {
    container.textContent = 'No items found.';
    return;
  }

  container.innerHTML = reports.map((report) => `
    <article class="report-card">
      <h3>${escapeHtml(report.itemName)}</h3>
      <p><strong>${escapeHtml(report.type)}</strong> · ${escapeHtml(report.category)}</p>
      <p>${escapeHtml(report.location)}</p>
      <button type="button" data-report-id="${escapeHtml(report.id)}">View details</button>
    </article>
  `).join('');

  container.querySelectorAll('[data-report-id]').forEach((button) => {
    button.addEventListener('click', () => showDetail(button.dataset.reportId));
  });
}

async function showDetail(id) {
  try {
    const report = await api(`/api/reports/${encodeURIComponent(id)}`);
    document.querySelector('#detail-content').innerHTML = `
      <h2>${escapeHtml(report.itemName)}</h2>
      <p><strong>Type:</strong> ${escapeHtml(report.type)}</p>
      <p><strong>Category:</strong> ${escapeHtml(report.category)}</p>
      <p><strong>Description:</strong> ${escapeHtml(report.description)}</p>
      <p><strong>Date:</strong> ${escapeHtml(report.date)}</p>
      <p><strong>Location:</strong> ${escapeHtml(report.location)}</p>
      <p><strong>Status:</strong> ${escapeHtml(report.status)}</p>
      <div id="claim-submission-view"></div>
    `;
    claimSubmissionView.mount(report, document.querySelector('#claim-submission-view'));
    document.querySelector('#detail-dialog').showModal();
  } catch (error) {
    alert(error.message);
  }
}

document.querySelector('#close-detail').addEventListener('click', () => {
  document.querySelector('#detail-dialog').close();
});

restoreSession();
