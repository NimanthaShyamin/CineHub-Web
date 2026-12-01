/**
 * Cinehub Protected Admin CMS Controller
 * Pure Vanilla ES6+ — Rules 1-6 Compliant
 */

import {
  OFFICIAL_GENRES,
  FORMAT_MEDIUMS,
  FILM_INDUSTRIES,
  AUDIENCE_RATINGS,
  PRODUCTION_SCALES,
  COMMON_MICRO_TAGS,
  VIDEO_RESOLUTIONS,
  VIDEO_SOURCES,
  VIDEO_TECH_TAGS,
  QUICK_FILTER_CATEGORIES,
  QUICK_FILTER_CATEGORY_LABELS,
  collectCatalogFilterPools,
  collectPeoplePools,
  splitLanguageTokens,
  inferMovieTaxonomy,
  matchesTaxonomyFilters,
  mergeCustomTaxonomy,
  normalizeAudienceRatingValue,
  transformVideoSourceForReencode,
  computeStreamQualityInfo
} from './taxonomy.js';
import { inferDownloadPlatform } from './catalog.js';
import { validateMovieStreamSelection } from './validation.js';
import { enhanceAllGlassSelects } from './glass-select.js';
import {
  formatCountryWithFlags,
  attachSearchableCountryPicker,
  openFloatingCountryPicker
} from './countries.js';
import {
  cloneDefaultHomePageConfig,
  normalizeHomePageConfig,
  normalizeHeroSpotlightConfig,
  resolveHeroSpotlightMovies,
  DEFAULT_HERO_SPOTLIGHT,
  QUICK_FILTER_SLOT_LIMIT,
  NAV_LANGUAGE_SLOT_LIMIT,
  PEOPLE_FILTER_SLOT_LIMIT,
  EDITOR_COMMON_LANGUAGES,
  normalizeQuickFilterPill,
  quickFilterPillKey,
  BUILTIN_HOME_ROWS,
  DEFAULT_HERO_ELEMENTS,
  DEFAULT_NAVBAR_ELEMENTS,
  DEFAULT_FOOTER_LINKS,
  SOCIAL_PLATFORMS,
  DEFAULT_SOCIAL_LINKS,
  buildSocialPlatformSvg,
  DEFAULT_WELCOME_POPUP,
  normalizeWelcomePopupConfig,
  formatWelcomeMessageHtml
} from './homepage-defaults.js';
import {
  atomicSwapChildren,
  escapeHtml,
  populateSelectWithOptions
} from './ui-utils.js';
import { enableVerticalEdgeAutoScroll } from './ui-scroll.js';

function isWebpOptimizedUrl(url) {
  const clean = String(url || '').trim();
  if (!clean) return false;
  const withoutQuery = clean.split(/[?#]/)[0].toLowerCase();
  if (withoutQuery.endsWith('.webp')) return true;
  if (clean.startsWith('/uploads/') || withoutQuery.includes('/uploads/')) return true;
  if (withoutQuery.includes('.r2.dev/') || withoutQuery.includes('r2.cloudflarestorage.com/')) return true;
  return false;
}

function syncWebpButtonStatus(
  btn,
  url,
  {
    doneText = '✓ WebP Optimized',
    pendingText = '⚡ Optimize & Re-host',
    doneTitle = 'Image is already optimized as WebP',
    pendingTitle = 'Not yet optimized as WebP — click to optimize',
  } = {}
) {
  if (!btn) return;
  const done = isWebpOptimizedUrl(url);
  btn.classList.toggle('is-webp-done', done);
  btn.classList.toggle('is-webp-pending', !done);
  btn.textContent = done ? doneText : pendingText;
  btn.title = done ? doneTitle : pendingTitle;
  btn.dataset.webpStatus = done ? 'done' : 'pending';
}

let isAdminAuthenticated = false;

// Multi-port / Live Server fallback: if page is loaded outside port 5000, point API calls to localhost:5000
const API_BASE = (window.location.protocol === 'file:' || (window.location.port && window.location.port !== '5000'))
  ? 'http://localhost:5000'
  : '';

let catalogMovies = [];
let adminAllPeoplePool = [];
let editingId = null;
const adminFilters = {
  genre: 'all',
  formatMedium: '',
  filmIndustry: '',
  audienceRating: '',
  productionScale: '',
  subGenre: '',
  language: '',
  releaseYear: '',
  resolution: '',
  videoSource: ''
};

// ─── DOM Helpers ─────────────────────────────────────────────────────────────
const $ = (id) => document.getElementById(id);

function showToast(message, isError = false) {
  const toast = $('admin-toast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.toggle('is-error', isError);
  toast.hidden = false;

  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    toast.hidden = true;
  }, 3600);
}

// ─── D1: Database-Backed HttpOnly Cookie Auth & Security Gate ────────────────
function setInlineStatus(el, msg, tone = 'error') {
  if (!el) return;
  if (!msg) {
    el.textContent = '';
    el.hidden = true;
    el.classList.remove('is-error', 'is-success');
    return;
  }
  el.textContent = msg;
  el.hidden = false;
  el.classList.toggle('is-error', tone === 'error');
  el.classList.toggle('is-success', tone === 'success');
}

function showLoginOverlay(noticeMsg = '', tone = 'error') {
  const overlay = $('admin-login-overlay');
  const backupBtn = $('admin-backup-btn');
  const welcomeBtn = $('admin-welcome-popup-btn');
  const adblockBtn = $('admin-adblock-toggle-btn');
  const secBtn = $('admin-security-btn');
  const lockBtn = $('admin-lock-btn');
  const errorMsg = $('login-error-msg');

  if (overlay) {
    overlay.classList.remove('is-hidden');
    overlay.hidden = false;
  }
  if (backupBtn) backupBtn.hidden = true;
  if (welcomeBtn) welcomeBtn.hidden = true;
  if (adblockBtn) adblockBtn.hidden = true;
  if (secBtn) secBtn.hidden = true;
  if (lockBtn) lockBtn.hidden = true;

  if (errorMsg) {
    if (noticeMsg) {
      errorMsg.textContent = noticeMsg;
      errorMsg.classList.toggle('is-success', tone === 'success');
      errorMsg.hidden = false;
    } else {
      errorMsg.textContent = '';
      errorMsg.classList.remove('is-success');
      errorMsg.hidden = true;
    }
  }

  const pwInput = $('login-password-input');
  if (pwInput) pwInput.focus();
}

function hideLoginOverlay() {
  const overlay = $('admin-login-overlay');
  const backupBtn = $('admin-backup-btn');
  const welcomeBtn = $('admin-welcome-popup-btn');
  const adblockBtn = $('admin-adblock-toggle-btn');
  const secBtn = $('admin-security-btn');
  const lockBtn = $('admin-lock-btn');
  const errorMsg = $('login-error-msg');

  if (overlay) {
    overlay.classList.add('is-hidden');
    overlay.hidden = true;
  }
  if (backupBtn) backupBtn.hidden = false;
  if (welcomeBtn) welcomeBtn.hidden = false;
  if (adblockBtn) adblockBtn.hidden = false;
  if (secBtn) secBtn.hidden = false;
  if (lockBtn) lockBtn.hidden = false;
  if (errorMsg) {
    errorMsg.textContent = '';
    errorMsg.classList.remove('is-success');
    errorMsg.hidden = true;
  }
}

async function loadProtectedAdminData() {
  await loadAnalytics();
  if (!restoreAdminRouteFromUrl._done) {
    restoreAdminRouteFromUrl();
  }
}

function handleUnauthorizedSession(msg = 'Session expired or revoked. Please sign in again.') {
  isAdminAuthenticated = false;
  $('admin-security-modal')?.close();
  showLoginOverlay(msg, 'error');
}

function formatSessionTimestamp(iso) {
  if (!iso) return 'Just now';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Recently';
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

async function initLoginGate() {
  const pwInput = $('login-password-input');
  const pwToggleBtn = $('login-password-toggle');
  const trustCheckbox = $('login-trust-checkbox');
  const submitBtn = $('login-submit-btn');
  const errorMsg = $('login-error-msg');

  // Show/hide password toggle
  pwToggleBtn?.addEventListener('click', () => {
    if (!pwInput) return;
    const isSecret = pwInput.type === 'password';
    pwInput.type = isSecret ? 'text' : 'password';
    pwToggleBtn.textContent = isSecret ? '🙈' : '👁️';
    pwToggleBtn.setAttribute('aria-label', isSecret ? 'Hide password' : 'Show password');
  });

  // Check active cookie session immediately (auto-login on trusted devices)
  showLoginOverlay();
  try {
    const res = await fetch(`${API_BASE}/api/v1/auth/session`, { credentials: 'include' });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json.authenticated) {
      isAdminAuthenticated = true;
      hideLoginOverlay();
      await loadProtectedAdminData();
    }
  } catch {
    // Keep login overlay visible if backend unreachable
  }

  async function attemptLogin() {
    const password = pwInput?.value || '';
    const trustDevice = Boolean(trustCheckbox?.checked);
    if (!password) {
      showLoginOverlay('Please enter your admin password.', 'error');
      return;
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Signing in…';
    }
    if (errorMsg) {
      errorMsg.hidden = true;
      errorMsg.classList.remove('is-success');
    }

    try {
      const res = await fetch(`${API_BASE}/api/v1/auth/login`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password, trustDevice }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.ok) {
        isAdminAuthenticated = true;
        if (pwInput) pwInput.value = '';
        hideLoginOverlay();
        await loadProtectedAdminData();
        showToast(trustDevice ? 'Dashboard unlocked (device trusted 90 days).' : 'Dashboard unlocked (24h session).');
      } else {
        showLoginOverlay(json.error || 'Incorrect admin password.', 'error');
        if (pwInput) {
          pwInput.value = '';
          pwInput.focus();
        }
      }
    } catch (netErr) {
      showLoginOverlay(`Cannot reach backend server (${netErr.message}).`, 'error');
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = '🔓 Sign In';
      }
    }
  }

  submitBtn?.addEventListener('click', attemptLogin);
  pwInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      attemptLogin();
    }
  });

  // Lock / Sign Out button (revokes server session & clears HttpOnly cookie)
  $('admin-lock-btn')?.addEventListener('click', async () => {
    try {
      await fetch(`${API_BASE}/api/v1/auth/logout`, {
        method: 'POST',
        credentials: 'include',
      });
    } catch {}
    isAdminAuthenticated = false;
    $('admin-security-modal')?.close();
    showLoginOverlay('Dashboard locked. Sign in to continue.', 'success');
    if (pwInput) pwInput.value = '';
  });

  initSecurityModal();
  initForgotPasswordModal();
}

function renderSecurityDevices(summary) {
  const listEl = $('sec-devices-list');
  const countEl = $('sec-backup-count');
  const updatedEl = $('sec-pw-updated-at');

  if (countEl) {
    const n = Number(summary?.remainingBackupCodesCount || 0);
    countEl.textContent = `${n} remaining`;
  }
  if (updatedEl && summary?.passwordUpdatedAt) {
    updatedEl.textContent = `Updated ${formatSessionTimestamp(summary.passwordUpdatedAt)}`;
  }

  if (!listEl) return;
  const sessions = Array.isArray(summary?.sessions) ? summary.sessions : [];
  const currentId = summary?.currentSessionId || '';

  if (sessions.length === 0) {
    listEl.innerHTML = '<p class="sec-empty-note">No active sessions recorded.</p>';
    return;
  }

  listEl.innerHTML = '';
  sessions.forEach((sess) => {
    const isCurrent = sess.id === currentId;
    const card = document.createElement('div');
    card.className = 'sec-device-card';

    const info = document.createElement('div');
    info.className = 'sec-device-info';

    const nameRow = document.createElement('div');
    nameRow.className = 'sec-device-name';
    nameRow.textContent = `${sess.browser || 'Browser'} on ${sess.os || 'Device'}`;

    if (isCurrent) {
      const curBadge = document.createElement('span');
      curBadge.className = 'sec-device-badge--current';
      curBadge.textContent = 'Current Device';
      nameRow.appendChild(curBadge);
    }
    if (sess.trusted) {
      const trustBadge = document.createElement('span');
      trustBadge.className = 'sec-device-badge--trust';
      trustBadge.textContent = '90d Trusted';
      nameRow.appendChild(trustBadge);
    }

    const meta = document.createElement('div');
    meta.className = 'sec-device-meta';
    meta.textContent = `IP ${sess.ip || 'unknown'} • Last active ${formatSessionTimestamp(sess.lastUsedAt || sess.createdAt)}`;

    info.append(nameRow, meta);

    const revokeBtn = document.createElement('button');
    revokeBtn.type = 'button';
    revokeBtn.className = 'btn btn--glass btn--xs';
    revokeBtn.textContent = isCurrent ? 'Sign Out' : 'Revoke';
    revokeBtn.addEventListener('click', async () => {
      revokeBtn.disabled = true;
      try {
        const res = await adminFetch(`/api/v1/auth/sessions/${encodeURIComponent(sess.id)}`, { method: 'DELETE' });
        if (res.revokedCurrent) {
          handleUnauthorizedSession('Current session signed out.');
          return;
        }
        showToast('Device session revoked.');
        await refreshSecurityModal();
      } catch (err) {
        showToast(err.message, true);
        revokeBtn.disabled = false;
      }
    });

    card.append(info, revokeBtn);
    listEl.appendChild(card);
  });
}

async function refreshSecurityModal() {
  const listEl = $('sec-devices-list');
  if (listEl) listEl.innerHTML = '<p class="sec-empty-note">Loading active sessions...</p>';
  try {
    const json = await adminFetch('/api/v1/auth/security');
    renderSecurityDevices(json.data || {});
  } catch (err) {
    if (listEl) listEl.innerHTML = `<p class="sec-empty-note" style="color:#fca5a5;">${escapeHtml(err.message)}</p>`;
  }
}

function initSecurityModal() {
  const modal = $('admin-security-modal');
  const openBtn = $('admin-security-btn');
  const closeBtn = $('security-modal-close');
  const pwSubmitBtn = $('sec-pw-submit');
  const pwStatusEl = $('sec-pw-status');
  const revokeOthersBtn = $('sec-revoke-others-btn');
  const genCodesBtn = $('sec-gen-codes-btn');
  const copyCodesBtn = $('sec-copy-codes-btn');
  let lastGeneratedCodes = [];

  openBtn?.addEventListener('click', async () => {
    setInlineStatus(pwStatusEl, '');
    const reveal = $('sec-codes-reveal');
    if (reveal) reveal.hidden = true;
    lastGeneratedCodes = [];
    if (modal && !modal.open) modal.showModal();
    await refreshSecurityModal();
  });

  closeBtn?.addEventListener('click', () => modal?.close());
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) modal.close();
  });

  pwSubmitBtn?.addEventListener('click', async () => {
    const currentPassword = $('sec-current-password')?.value || '';
    const newPassword = $('sec-new-password')?.value || '';
    const confirmPassword = $('sec-confirm-password')?.value || '';
    setInlineStatus(pwStatusEl, '');

    if (!currentPassword || !newPassword) {
      setInlineStatus(pwStatusEl, 'Please fill in current and new password.', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      setInlineStatus(pwStatusEl, 'New password and confirmation do not match.', 'error');
      return;
    }

    pwSubmitBtn.disabled = true;
    pwSubmitBtn.textContent = 'Updating…';
    try {
      const json = await adminFetch('/api/v1/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      if ($('sec-current-password')) $('sec-current-password').value = '';
      if ($('sec-new-password')) $('sec-new-password').value = '';
      if ($('sec-confirm-password')) $('sec-confirm-password').value = '';
      setInlineStatus(pwStatusEl, json.message || 'Password updated.', 'success');
      showToast('Admin password updated.');
      await refreshSecurityModal();
    } catch (err) {
      setInlineStatus(pwStatusEl, err.message, 'error');
    } finally {
      pwSubmitBtn.disabled = false;
      pwSubmitBtn.textContent = 'Update Password';
    }
  });

  revokeOthersBtn?.addEventListener('click', async () => {
    revokeOthersBtn.disabled = true;
    try {
      const json = await adminFetch('/api/v1/auth/sessions/revoke-others', { method: 'POST' });
      showToast(`Signed out ${json.revokedCount || 0} other device(s).`);
      await refreshSecurityModal();
    } catch (err) {
      showToast(err.message, true);
    } finally {
      revokeOthersBtn.disabled = false;
    }
  });

  genCodesBtn?.addEventListener('click', async () => {
    genCodesBtn.disabled = true;
    genCodesBtn.textContent = 'Generating…';
    try {
      const json = await adminFetch('/api/v1/auth/backup-codes/generate', { method: 'POST' });
      const codes = Array.isArray(json.codes) ? json.codes : [];
      lastGeneratedCodes = codes;
      const grid = $('sec-codes-grid');
      const reveal = $('sec-codes-reveal');
      const badge = $('sec-backup-count');
      if (grid) {
        grid.innerHTML = '';
        codes.forEach((code) => {
          const pill = document.createElement('div');
          pill.className = 'sec-code-pill';
          pill.textContent = code;
          grid.appendChild(pill);
        });
      }
      if (reveal) reveal.hidden = false;
      if (badge) badge.textContent = `${json.remainingBackupCodesCount || codes.length} remaining`;
      showToast('Generated 5 new backup recovery codes.');
    } catch (err) {
      showToast(err.message, true);
    } finally {
      genCodesBtn.disabled = false;
      genCodesBtn.textContent = '🔑 Generate 5 New Recovery Codes';
    }
  });

  copyCodesBtn?.addEventListener('click', async () => {
    if (!lastGeneratedCodes.length) return;
    try {
      await navigator.clipboard.writeText(lastGeneratedCodes.join('\n'));
      copyCodesBtn.textContent = '✓ Copied';
      setTimeout(() => { copyCodesBtn.textContent = '📋 Copy All'; }, 1600);
    } catch {
      showToast('Select the codes manually to copy.', true);
    }
  });
}

function initForgotPasswordModal() {
  const modal = $('forgot-password-modal');
  const openBtn = $('login-forgot-btn');
  const closeBtn = $('forgot-modal-close');
  const tabOtp = $('forgot-tab-otp');
  const tabBackup = $('forgot-tab-backup');
  const panelOtp = $('forgot-panel-otp');
  const panelBackup = $('forgot-panel-backup');

  function switchTab(mode) {
    const isOtp = mode === 'otp';
    tabOtp?.classList.toggle('is-active', isOtp);
    tabBackup?.classList.toggle('is-active', !isOtp);
    tabOtp?.setAttribute('aria-selected', String(isOtp));
    tabBackup?.setAttribute('aria-selected', String(!isOtp));
    if (panelOtp) panelOtp.hidden = !isOtp;
    if (panelBackup) panelBackup.hidden = isOtp;
  }

  tabOtp?.addEventListener('click', () => switchTab('otp'));
  tabBackup?.addEventListener('click', () => switchTab('backup'));

  openBtn?.addEventListener('click', () => {
    setInlineStatus($('forgot-otp-status'), '');
    setInlineStatus($('forgot-backup-status'), '');
    switchTab('otp');
    if (modal && !modal.open) modal.showModal();
  });

  closeBtn?.addEventListener('click', () => modal?.close());
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) modal.close();
  });

  // Tab 1: Request OTP
  const reqOtpBtn = $('forgot-request-otp-btn');
  const otpStatusEl = $('forgot-otp-status');
  reqOtpBtn?.addEventListener('click', async () => {
    reqOtpBtn.disabled = true;
    reqOtpBtn.textContent = 'Sending OTP…';
    setInlineStatus(otpStatusEl, '');
    try {
      const res = await fetch(`${API_BASE}/api/v1/auth/forgot/request-otp`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.ok) {
        setInlineStatus(otpStatusEl, json.message || 'OTP dispatched. Check your email or server terminal.', 'success');
      } else {
        setInlineStatus(otpStatusEl, json.error || 'Failed to send OTP.', 'error');
      }
    } catch (err) {
      setInlineStatus(otpStatusEl, `Connection error: ${err.message}`, 'error');
    } finally {
      reqOtpBtn.disabled = false;
      reqOtpBtn.textContent = 'Send 6-Digit OTP';
    }
  });

  // Tab 1: Verify OTP & Reset
  const otpResetBtn = $('forgot-otp-reset-btn');
  otpResetBtn?.addEventListener('click', async () => {
    const otp = ($('forgot-otp-input')?.value || '').trim();
    const newPassword = $('forgot-otp-new-pw')?.value || '';
    const confirmPassword = $('forgot-otp-confirm-pw')?.value || '';
    setInlineStatus(otpStatusEl, '');

    if (!otp || !newPassword) {
      setInlineStatus(otpStatusEl, 'Enter the 6-digit OTP and your new password.', 'error');
      return;
    }

    otpResetBtn.disabled = true;
    otpResetBtn.textContent = 'Resetting…';
    try {
      const res = await fetch(`${API_BASE}/api/v1/auth/forgot/reset-otp`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ otp, newPassword, confirmPassword }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.ok) {
        if ($('forgot-otp-input')) $('forgot-otp-input').value = '';
        if ($('forgot-otp-new-pw')) $('forgot-otp-new-pw').value = '';
        if ($('forgot-otp-confirm-pw')) $('forgot-otp-confirm-pw').value = '';
        modal?.close();
        showLoginOverlay(json.message || 'Password reset complete. Sign in with your new password.', 'success');
      } else {
        setInlineStatus(otpStatusEl, json.error || 'OTP verification failed.', 'error');
      }
    } catch (err) {
      setInlineStatus(otpStatusEl, `Connection error: ${err.message}`, 'error');
    } finally {
      otpResetBtn.disabled = false;
      otpResetBtn.textContent = 'Verify OTP & Reset Password';
    }
  });

  // Tab 2: Backup Recovery Code Reset
  const backupResetBtn = $('forgot-backup-reset-btn');
  const backupStatusEl = $('forgot-backup-status');
  backupResetBtn?.addEventListener('click', async () => {
    const code = ($('forgot-backup-code-input')?.value || '').trim();
    const newPassword = $('forgot-backup-new-pw')?.value || '';
    const confirmPassword = $('forgot-backup-confirm-pw')?.value || '';
    setInlineStatus(backupStatusEl, '');

    if (!code || !newPassword) {
      setInlineStatus(backupStatusEl, 'Enter your recovery code and new password.', 'error');
      return;
    }

    backupResetBtn.disabled = true;
    backupResetBtn.textContent = 'Resetting…';
    try {
      const res = await fetch(`${API_BASE}/api/v1/auth/forgot/reset-backup`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, newPassword, confirmPassword }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.ok) {
        if ($('forgot-backup-code-input')) $('forgot-backup-code-input').value = '';
        if ($('forgot-backup-new-pw')) $('forgot-backup-new-pw').value = '';
        if ($('forgot-backup-confirm-pw')) $('forgot-backup-confirm-pw').value = '';
        modal?.close();
        showLoginOverlay(json.message || 'Password reset using recovery code. Sign in below.', 'success');
      } else {
        setInlineStatus(backupStatusEl, json.error || 'Invalid backup recovery code.', 'error');
      }
    } catch (err) {
      setInlineStatus(backupStatusEl, `Connection error: ${err.message}`, 'error');
    } finally {
      backupResetBtn.disabled = false;
      backupResetBtn.textContent = 'Burn Code & Reset Password';
    }
  });
}

function setStorageStatus(state, label) {
  const dot = $('status-dot');
  const text = $('storage-status-text');
  if (!dot || !text) return;

  dot.className = 'status-dot';
  if (state === 'mongodb') dot.classList.add('is-online');
  else if (state === 'json') dot.classList.add('is-json');
  else dot.classList.add('is-offline');

  text.textContent = label;
}

// ─── Reusable Backdrop Click-Outside-to-Close Helper (Safe against drag-out) ──
function bindDialogBackdropClose(dialog, onDismiss = null) {
  if (!dialog || dialog._backdropCloseBound) return;
  dialog._backdropCloseBound = true;
  let pointerDownOnBackdrop = false;

  dialog.addEventListener('pointerdown', (e) => {
    pointerDownOnBackdrop = e.target === dialog;
  });

  dialog.addEventListener('click', (e) => {
    const shouldClose = pointerDownOnBackdrop && e.target === dialog;
    pointerDownOnBackdrop = false;
    if (shouldClose) {
      if (onDismiss) onDismiss();
      else dialog.close();
    }
  });
}

// ─── Confirm Dialog Modal (no native window.confirm) ─────────────────────────
function confirmAction(title, message) {
  return new Promise((resolve) => {
    const dialog = $('confirm-dialog');
    const proceedBtn = $('confirm-proceed-btn');
    const cancelBtn = $('confirm-cancel-btn');

    if (!dialog || typeof dialog.showModal !== 'function') {
      resolve(window.confirm(message));
      return;
    }

    $('confirm-title').textContent = title;
    $('confirm-message').textContent = message;
    dialog.showModal();

    let pointerDownOnBackdrop = false;

    const cleanup = (result) => {
      if (dialog.open) dialog.close();
      proceedBtn.removeEventListener('click', onConfirm);
      cancelBtn.removeEventListener('click', onCancel);
      dialog.removeEventListener('cancel', onCancel);
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('click', onBackdropClick);
      resolve(result);
    };

    const onConfirm = () => cleanup(true);
    const onCancel = () => cleanup(false);
    const onPointerDown = (e) => {
      pointerDownOnBackdrop = e.target === dialog;
    };
    const onBackdropClick = (e) => {
      const shouldCancel = pointerDownOnBackdrop && e.target === dialog;
      pointerDownOnBackdrop = false;
      if (shouldCancel) cleanup(false);
    };

    proceedBtn.addEventListener('click', onConfirm);
    cancelBtn.addEventListener('click', onCancel);
    dialog.addEventListener('cancel', onCancel);
    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('click', onBackdropClick);
  });
}

// =============================================================================
// PHASE 8: 1:1 VISUAL WYSIWYG SKELETON MOVIE EDITOR CONTROLLER
// =============================================================================

let currentEditingMovie = null;
let editorPushedHistory = false;
let editorTrackedSeasons = new Set();
let expandedEpisodeSet = new WeakSet();

function getDefaultMoviePayload() {
  return {
    _id: null,
    title: '',
    imdbId: '',
    year: null,
    rating: '',
    duration: '',
    quality: '',
    resolution: '',
    videoSource: '',
    effectiveSource: '',
    isReencoded: false,
    techTags: [],
    section: '',
    isFeatured: false,
    genres: [],
    formatMedium: [],
    filmIndustry: '',
    audienceRating: '',
    productionScale: [],
    subGenres: [],
    cast: [],
    posterNormal: '',
    posterLow: '',
    backdropUrl: '',
    backdropPosition: 'center 20%',
    backdropFlip: false,
    hlsUrl: '',
    synopsis: '',
    director: '',
    country: '',
    language: '',
    subtitleAuthor: '',
    trailerUrl: '',
    originalTitle: '',
    releaseDate: '',
    certification: '',
    imdbVotes: '',
    writers: [],
    producers: [],
    keywords: [],
    similarTitles: [],
    servers: [],
    subtitles: [],
    downloads: [],
    contentType: '',
    episodes: [],
  };
}

// ─── Close all open badge dropdown menus ─────────────────────────────────────
function closeAllBadgeDropdowns() {
  ['dropdown-content-type'].forEach((id) => {
    const el = $(id);
    if (el) el.hidden = true;
  });
}

// ─── Open & Close Visual Editor Overlay ──────────────────────────────────────
function openVisualEditor(movie = null, fromPopState = false) {
  const overlay = $('skeleton-editor-overlay');
  if (!overlay) return;

  closeAllBadgeDropdowns();

  if (movie) {
    currentEditingMovie = JSON.parse(JSON.stringify(movie));
    editingId = movie._id || movie.slug || null;
    currentEditingMovie.isFeatured = isMovieHeroActiveForConfig(movie);
    if (!currentEditingMovie.backdropPosition) {
      currentEditingMovie.backdropPosition = 'center 20%';
    }
    currentEditingMovie.backdropFlip = Boolean(currentEditingMovie.backdropFlip);
  } else {
    currentEditingMovie = getDefaultMoviePayload();
    editingId = null;

    // Reset topbar DOM controls to pristine empty state
    if ($('editor-lookup-input')) $('editor-lookup-input').value = '';
    if ($('editor-content-type')) $('editor-content-type').value = '';
    if ($('editor-is-featured')) $('editor-is-featured').checked = false;
  }

  // Ensure arrays
  if (!Array.isArray(currentEditingMovie.genres)) {
    currentEditingMovie.genres = typeof currentEditingMovie.genres === 'string'
      ? currentEditingMovie.genres.split(',').map((g) => g.trim()).filter(Boolean)
      : [];
  }
  if (!Array.isArray(currentEditingMovie.cast)) {
    currentEditingMovie.cast = typeof currentEditingMovie.cast === 'string'
      ? currentEditingMovie.cast.split(',').map((c) => c.trim()).filter(Boolean)
      : [];
  }
  if (!Array.isArray(currentEditingMovie.servers)) currentEditingMovie.servers = [];
  if (!Array.isArray(currentEditingMovie.subtitles)) currentEditingMovie.subtitles = [];
  if (!Array.isArray(currentEditingMovie.downloads)) currentEditingMovie.downloads = [];
  if (!Array.isArray(currentEditingMovie.episodes)) currentEditingMovie.episodes = [];

  currentEditingMovie.downloads = currentEditingMovie.downloads.map((d) => ({
    platform: inferDownloadPlatform(d?.platform, d?.url),
    label: String(d?.label || '').trim(),
    quality: String(d?.quality || '').trim(),
    size: String(d?.size || '').trim(),
    url: String(d?.url || '').trim(),
    _manualPlatform: Boolean(d?.platform),
  }));

  editorTrackedSeasons = new Set();
  expandedEpisodeSet = new WeakSet();
  currentEditingMovie.episodes = currentEditingMovie.episodes.map((ep, idx) => {
    const seasonNum = Math.max(1, parseInt(ep?.season, 10) || 1);
    const epNum = Math.max(1, parseInt(ep?.episode, 10) || idx + 1);
    const primaryUrl = String(ep?.streamUrl || ep?.hlsUrl || '').trim();
    editorTrackedSeasons.add(seasonNum);
    return {
      season: seasonNum,
      episode: epNum,
      title: String(ep?.title || '').trim(),
      streamUrl: primaryUrl,
      hlsUrl: primaryUrl,
      resolution: String(ep?.resolution || '').trim(),
      videoSource: String(ep?.videoSource || '').trim(),
      effectiveSource: String(ep?.effectiveSource || '').trim(),
      isReencoded: Boolean(ep?.isReencoded),
      servers: Array.isArray(ep?.servers)
        ? ep.servers.map((s) => ({
            name: String(s?.name || '').trim(),
            url: String(s?.url || '').trim(),
            type: s?.type === 'embed' ? 'embed' : 'hls',
          }))
        : [],
      subtitles: Array.isArray(ep?.subtitles)
        ? ep.subtitles.map((sub) => ({
            lang: String(sub?.lang || 'en').trim(),
            label: String(sub?.label || 'English').trim(),
            url: String(sub?.url || '').trim(),
          }))
        : [],
      downloads: Array.isArray(ep?.downloads)
        ? ep.downloads.map((d) => ({
            platform: inferDownloadPlatform(d?.platform, d?.url),
            label: String(d?.label || '').trim(),
            quality: String(d?.quality || '').trim(),
            size: String(d?.size || '').trim(),
            url: String(d?.url || '').trim(),
            _manualPlatform: Boolean(d?.platform),
          }))
        : [],
    };
  });
  if (!Array.isArray(currentEditingMovie.formatMedium)) currentEditingMovie.formatMedium = [];
  if (!Array.isArray(currentEditingMovie.productionScale)) currentEditingMovie.productionScale = [];
  if (!Array.isArray(currentEditingMovie.subGenres)) currentEditingMovie.subGenres = [];
  if (!Array.isArray(currentEditingMovie.techTags)) currentEditingMovie.techTags = [];
  currentEditingMovie.isReencoded = Boolean(currentEditingMovie.isReencoded);
  if (currentEditingMovie.audienceRating) {
    currentEditingMovie.audienceRating = normalizeAudienceRatingValue(currentEditingMovie.audienceRating);
  }

  if (movie) {
    const inferred = inferMovieTaxonomy(currentEditingMovie, { preserveManual: true });
    if (!currentEditingMovie.formatMedium.length) currentEditingMovie.formatMedium = inferred.formatMedium;
    if (!currentEditingMovie.filmIndustry) currentEditingMovie.filmIndustry = inferred.filmIndustry;
    if (!currentEditingMovie.audienceRating) currentEditingMovie.audienceRating = inferred.audienceRating;
    if (!currentEditingMovie.productionScale.length) currentEditingMovie.productionScale = inferred.productionScale;
    if (!currentEditingMovie.subGenres.length) currentEditingMovie.subGenres = inferred.subGenres;
  }

  if (!fromPopState) {
    const editParam = editingId || 'new';
    const nextUrl = `admin.html?edit=${encodeURIComponent(editParam)}`;
    const curParams = new URLSearchParams(window.location.search);
    if (!curParams.has('edit')) {
      history.pushState({ adminView: 'editor', editId: editParam }, '', nextUrl);
      editorPushedHistory = true;
    } else {
      history.replaceState({ adminView: 'editor', editId: editParam }, '', nextUrl);
    }
  }

  // Add class to body to completely hide background table and admin header
  document.body.classList.add('editor-open');
  document.body.style.overflow = 'hidden';

  renderVisualEditorCanvas();
  overlay.hidden = false;
  overlay.scrollTop = 0;
}

function closeVisualEditor(syncHistory = true) {
  const overlay = $('skeleton-editor-overlay');
  if (overlay) overlay.hidden = true;

  closeAllBadgeDropdowns();
  document.body.classList.remove('editor-open');
  document.body.style.overflow = '';

  currentEditingMovie = null;
  editingId = null;

  if (syncHistory && new URLSearchParams(window.location.search).has('edit')) {
    if (editorPushedHistory) {
      editorPushedHistory = false;
      history.back();
    } else {
      history.replaceState({ adminView: 'dashboard' }, '', 'admin.html');
    }
  }
}

// ─── Render 1:1 Movie Canvas Elements from State ─────────────────────────────
function getValSpan(el) {
  if (!el) return null;
  let valSpan = el.querySelector('.editable-val');
  if (!valSpan) {
    el.innerHTML = '';
    valSpan = document.createElement('span');
    valSpan.className = 'editable-val';
    el.appendChild(valSpan);
  }
  return valSpan;
}

function renderVisualEditorCanvas() {
  if (!currentEditingMovie) return;

  const m = currentEditingMovie;
  const isEditing = Boolean(editingId);

  // Topbar Mode & Save Button
  const modeBadge = $('editor-mode-badge');
  if (modeBadge) {
    modeBadge.textContent = isEditing
      ? `✏️ EDITING: ${m.title || 'Untitled'}`
      : '✨ NEW TITLE IMPORT';
  }
  const saveBtnText = $('editor-save-btn-text');
  if (saveBtnText) {
    saveBtnText.textContent = isEditing ? 'Save Changes' : 'Publish to Catalog';
  }

  // Sync Topbar Selects
  if ($('editor-content-type')) $('editor-content-type').value = m.contentType || '';
  if ($('editor-is-featured')) $('editor-is-featured').checked = Boolean(m.isFeatured);

  // Breadcrumb
  if ($('editor-bc-category')) {
    $('editor-bc-category').textContent = m.contentType === 'series'
      ? 'TV Series'
      : (m.contentType === 'movie' ? 'Movies' : 'Titles');
  }
  if ($('editor-bc-title')) {
    $('editor-bc-title').textContent = m.title && m.title.trim() ? m.title : 'Untitled Release';
  }

  // Hero Backdrop Zone
  const backdropImg = $('editor-backdrop-img');
  const backdropHint = $('editor-backdrop-hint');

  if (backdropImg) {
    if (m.backdropUrl && m.backdropUrl.trim()) {
      backdropImg.src = m.backdropUrl;
      backdropImg.style.objectPosition = m.backdropPosition || 'center 20%';
      backdropImg.style.transform = m.backdropFlip ? 'scaleX(-1)' : '';
      backdropImg.hidden = false;
      if (backdropHint) {
        backdropHint.hidden = false;
        backdropHint.classList.add('has-backdrop');
        backdropHint.innerHTML = '<span class="backdrop-hint__icon">🖼️</span><span>Click Backdrop to Change Image (16:9)</span>';
      }
    } else {
      backdropImg.removeAttribute('src');
      backdropImg.hidden = true;
      if (backdropHint) {
        backdropHint.hidden = false;
        backdropHint.classList.remove('has-backdrop');
        backdropHint.innerHTML = '<span class="backdrop-hint__icon">🖼️</span><span>Click to Set Hero Backdrop Image URL (16:9)</span><span class="backdrop-hint__sub">High quality landscape backdrop for cinematic header</span>';
      }
    }
  }

  // Poster Zone
  const posterImg = $('editor-poster-img');
  const posterPlaceholder = $('editor-poster-placeholder');
  if (posterImg && posterPlaceholder) {
    if (m.posterNormal && m.posterNormal.trim()) {
      posterImg.src = m.posterNormal;
      posterImg.hidden = false;
      posterPlaceholder.hidden = true;
    } else {
      posterImg.removeAttribute('src');
      posterImg.hidden = true;
      posterPlaceholder.hidden = false;
    }
  }

  // Spotlight Active Badge
  const featBadge = $('editor-badge-featured');
  if (featBadge) {
    featBadge.hidden = !Boolean(m.isFeatured);
  }

  // Badges with Dropdowns
  const contentTypeBadge = $('editor-badge-content-type');
  if (contentTypeBadge) {
    if (m.contentType === 'series') {
      contentTypeBadge.textContent = '📺 TV SERIES ▾';
      contentTypeBadge.classList.remove('skeleton-ghost-badge');
    } else if (m.contentType === 'movie') {
      contentTypeBadge.textContent = '🎬 MOVIE ▾';
      contentTypeBadge.classList.remove('skeleton-ghost-badge');
    } else {
      contentTypeBadge.textContent = 'Select Type ▾';
      contentTypeBadge.classList.add('skeleton-ghost-badge');
    }
  }

  const qualityBadge = $('editor-badge-quality');
  const streamMeta = computeStreamQualityInfo(m);
  if (qualityBadge) {
    if (streamMeta.isConfigured) {
      qualityBadge.textContent = streamMeta.heroBadge;
      qualityBadge.classList.remove('skeleton-ghost-badge', 'badge--quality-unset');
    } else if (m.quality && m.quality.trim()) {
      qualityBadge.textContent = `${streamMeta.heroBadge} • Set Source *`;
      qualityBadge.classList.remove('skeleton-ghost-badge');
      qualityBadge.classList.add('badge--quality-unset');
    } else {
      qualityBadge.textContent = 'Set Resolution & Source *';
      qualityBadge.classList.add('skeleton-ghost-badge', 'badge--quality-unset');
    }
  }

  // Rating Badge
  const ratingEl = $('editor-badge-rating');
  if (ratingEl) {
    const valSpan = getValSpan(ratingEl);
    if (valSpan) {
      if (m.rating && String(m.rating).trim()) {
        valSpan.textContent = `★ ${m.rating}`;
        valSpan.classList.remove('skeleton-ghost-text');
      } else {
        valSpan.textContent = '★ Rating';
        valSpan.classList.add('skeleton-ghost-text');
      }
    }
  }

  // Year Badge
  const yearEl = $('editor-badge-year');
  if (yearEl) {
    const valSpan = getValSpan(yearEl);
    if (valSpan) {
      if (m.year) {
        valSpan.textContent = String(m.year);
        valSpan.classList.remove('skeleton-ghost-text');
      } else {
        valSpan.textContent = 'Year';
        valSpan.classList.add('skeleton-ghost-text');
      }
    }
  }

  // Duration Badge
  const durEl = $('editor-badge-duration');
  if (durEl) {
    const valSpan = getValSpan(durEl);
    if (valSpan) {
      if (m.duration && m.duration.trim()) {
        valSpan.textContent = m.duration;
        valSpan.classList.remove('skeleton-ghost-text');
      } else {
        valSpan.textContent = 'Duration';
        valSpan.classList.add('skeleton-ghost-text');
      }
    }
  }

  // IMDb ID Badge
  const imdbEl = $('editor-badge-imdb');
  if (imdbEl) {
    const valSpan = getValSpan(imdbEl);
    if (valSpan) {
      if (m.imdbId && m.imdbId.trim()) {
        valSpan.textContent = `IMDb: ${m.imdbId}`;
        valSpan.classList.remove('skeleton-ghost-text');
      } else {
        valSpan.textContent = 'IMDb ID';
        valSpan.classList.add('skeleton-ghost-text');
      }
    }
  }

  // Title
  const titleEl = $('editor-title');
  if (titleEl) {
    const valSpan = getValSpan(titleEl);
    if (valSpan) {
      if (m.title && m.title.trim()) {
        valSpan.textContent = m.title;
        valSpan.classList.remove('skeleton-ghost-text');
      } else {
        valSpan.textContent = 'Enter Movie Title Here...';
        valSpan.classList.add('skeleton-ghost-text');
      }
    }
  }

  // Genres Tag List
  renderEditorGenres();

  // Synopsis Teaser
  const teaserEl = $('editor-synopsis-teaser');
  if (teaserEl) {
    const valSpan = getValSpan(teaserEl);
    if (valSpan) {
      if (m.synopsis && m.synopsis.trim()) {
        valSpan.textContent = m.synopsis.length > 180 ? `${m.synopsis.slice(0, 180)}...` : m.synopsis;
        valSpan.classList.remove('skeleton-ghost-text');
      } else {
        valSpan.textContent = 'Click to edit storyline teaser preview...';
        valSpan.classList.add('skeleton-ghost-text');
      }
    }
  }

  // Action Buttons Status
  const streamStatusText = $('editor-stream-status-text');
  if (streamStatusText) {
    const isSeries = m.contentType === 'series';
    const streamReady = Boolean((isSeries || m.hlsUrl?.trim()) && m.resolution?.trim() && m.videoSource?.trim());
    const legacyStreamReady = Boolean(!isSeries && m.hlsUrl?.trim() && !streamReady);
    streamStatusText.textContent = streamReady
      ? `▶ ${computeStreamQualityInfo(m).cardBadge} (Click to edit)`
      : legacyStreamReady
        ? '⚙️ Set Resolution & Source *'
        : isSeries
          ? '⚙️ Set Quality & Source (Required)'
          : '⚙️ Configure Video Stream (Required)';
  }
  const trailerStatusText = $('editor-trailer-status-text');
  if (trailerStatusText) {
    trailerStatusText.textContent = m.trailerUrl && m.trailerUrl.trim()
      ? '🎬 Trailer Configured'
      : '🎬 Set Trailer URL (Optional)';
  }

  // Bento Card 1: Full Synopsis
  const synopsisFullEl = $('editor-synopsis-full');
  if (synopsisFullEl) {
    const valSpan = getValSpan(synopsisFullEl);
    if (valSpan) {
      if (m.synopsis && m.synopsis.trim()) {
        valSpan.textContent = m.synopsis;
        valSpan.classList.remove('skeleton-ghost-text');
      } else {
        valSpan.textContent = 'Click to enter the full storyline synopsis here...';
        valSpan.classList.add('skeleton-ghost-text');
      }
    }
  }

  // Bento Card 2: Production Specs
  const updateSpec = (id, val, placeholder) => {
    const el = $(id);
    if (!el) return;
    const valSpan = getValSpan(el);
    if (!valSpan) return;
    if (val && String(val).trim()) {
      valSpan.textContent = val;
      valSpan.classList.remove('skeleton-ghost-text');
    } else {
      valSpan.textContent = placeholder;
      valSpan.classList.add('skeleton-ghost-text');
    }
  };

  updateSpec('editor-director', m.director, 'Click to set director');
  updateSpec('editor-country', formatCountryWithFlags(m.country) || m.country, 'Click to set country');
  updateSpec('editor-language', m.language, 'Click to set language');
  updateSpec('editor-subtitle-author', m.subtitleAuthor, 'Click to set subtitle author');

  // Bento Card 3: Cast Chips
  renderEditorCast();

  // 6-Category Taxonomy Panel
  renderEditorTaxonomyPanel();

  // TV Episodes Panel
  const episodesPanel = $('editor-episodes-panel');
  if (episodesPanel) {
    episodesPanel.hidden = m.contentType !== 'series';
    renderEditorEpisodes();
  }

  // Downloads Panel
  renderEditorDownloads();
}

// ─── Dynamic Taxonomy Persistence (+ Create New for Genres / Industry / Sub-Genres) ──
const PEOPLE_LEGACY_INDUSTRIES = [
  'Sri Lankan',
  'Korean',
  'Anime / Japanese',
  'European',
  'Asian Cinema',
];

function mergeUniqueStrings(...lists) {
  const seen = new Set();
  const out = [];
  lists.forEach((arr) => {
    (Array.isArray(arr) ? arr : []).forEach((item) => {
      const clean = String(item || '').trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(clean);
      }
    });
  });
  return out;
}

function getCombinedIndustriesList() {
  const dbMovieInds = collectCatalogFilterPools(catalogMovies).filmIndustries;
  const dbPeopleInds = collectPeoplePools(adminAllPeoplePool).industries;
  return mergeUniqueStrings(
    FILM_INDUSTRIES,
    PEOPLE_LEGACY_INDUSTRIES,
    dbMovieInds,
    dbPeopleInds,
    currentEditingMovie?.filmIndustry ? [currentEditingMovie.filmIndustry] : [],
    currentEditingPerson?.industry ? [currentEditingPerson.industry] : []
  );
}

function getCombinedFormatsList() {
  const dbFormats = collectCatalogFilterPools(catalogMovies).formatMediums;
  return mergeUniqueStrings(FORMAT_MEDIUMS, dbFormats, currentEditingMovie?.formatMedium || []);
}

function getCombinedRatingsList() {
  const dbRatings = collectCatalogFilterPools(catalogMovies).audienceRatings.map(normalizeAudienceRatingValue);
  const currentNorm = currentEditingMovie?.audienceRating ? [normalizeAudienceRatingValue(currentEditingMovie.audienceRating)] : [];
  return mergeUniqueStrings(
    AUDIENCE_RATINGS,
    dbRatings,
    currentNorm
  );
}

function getCombinedScalesList() {
  const dbScales = collectCatalogFilterPools(catalogMovies).productionScales;
  return mergeUniqueStrings(PRODUCTION_SCALES, dbScales, currentEditingMovie?.productionScale || []);
}

function attachInlineCustomPillAdder(container, buttonLabel, placeholder, onAdd) {
  if (!container) return;
  const addBtn = document.createElement('button');
  addBtn.type = 'button';
  addBtn.className = 'inline-custom-add-btn';
  addBtn.textContent = buttonLabel;
  addBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const wrap = document.createElement('span');
    wrap.className = 'inline-custom-input-wrap';
    wrap.style.marginTop = '0';

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'admin-input';
    input.placeholder = placeholder;
    input.style.width = '145px';

    const okBtn = document.createElement('button');
    okBtn.type = 'button';
    okBtn.className = 'btn btn--primary btn--xs';
    okBtn.textContent = 'Add';

    let closed = false;
    const close = (commitVal) => {
      if (closed) return;
      closed = true;
      const val = commitVal ? input.value.trim() : '';
      if (val) {
        onAdd(val);
      } else if (wrap.parentNode === container) {
        container.replaceChild(addBtn, wrap);
      }
    };

    okBtn.addEventListener('pointerdown', (ev) => ev.preventDefault());
    okBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      close(true);
    });
    input.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        close(true);
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        close(false);
      }
    });
    input.addEventListener('blur', () => setTimeout(() => close(false), 120));

    wrap.append(input, okBtn);
    container.replaceChild(wrap, addBtn);
    input.focus();
  });
  container.appendChild(addBtn);
}

function toggleInlineCustomWrap(btnEl, wrapEl, placeholder, onCommit) {
  if (!btnEl || !wrapEl) return;
  if (!wrapEl.hidden) {
    wrapEl.hidden = true;
    wrapEl.innerHTML = '';
    return;
  }
  wrapEl.innerHTML = '';
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'admin-input';
  input.placeholder = placeholder;

  const applyBtn = document.createElement('button');
  applyBtn.type = 'button';
  applyBtn.className = 'btn btn--primary btn--xs';
  applyBtn.textContent = 'Apply';

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'btn btn--glass btn--xs';
  cancelBtn.textContent = '✕';

  const commit = () => {
    const val = input.value.trim();
    wrapEl.hidden = true;
    wrapEl.innerHTML = '';
    if (val) onCommit(val);
  };

  applyBtn.addEventListener('click', commit);
  cancelBtn.addEventListener('click', () => {
    wrapEl.hidden = true;
    wrapEl.innerHTML = '';
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); commit(); }
    else if (e.key === 'Escape') { e.preventDefault(); cancelBtn.click(); }
  });

  wrapEl.append(input, applyBtn, cancelBtn);
  wrapEl.hidden = false;
  input.focus();
}

function populateIndustrySelectOptions(selectEl, defaultLabel = 'Auto / Unset', allowCreateNew = false, createLabel = '+ Add Custom...') {
  populateSelectWithOptions(
    selectEl,
    getCombinedIndustriesList(),
    defaultLabel,
    undefined,
    { createLabel: allowCreateNew ? createLabel : '' }
  );
}

function refreshAllTaxonomyDropdowns() {
  populateAdminFilterSelects(catalogMovies);

  // Person Manager filter selects strictly DB-driven
  const peoplePools = collectPeoplePools(adminAllPeoplePool);
  populateSelectWithOptions($('people-role-select'), peoplePools.roles, 'All Roles');
  populateSelectWithOptions($('people-industry-select'), peoplePools.industries, 'All Industries');

  const personEditInd = $('person-edit-industry-select');
  if (personEditInd) {
    const curVal = currentEditingPerson?.industry || personEditInd.value || 'Hollywood';
    personEditInd.innerHTML = '';
    getCombinedIndustriesList().forEach((ind) => {
      const opt = document.createElement('option');
      opt.value = ind;
      opt.textContent = ind;
      personEditInd.appendChild(opt);
    });
    if (Array.from(personEditInd.options).some((o) => o.value === curVal)) {
      personEditInd.value = curVal;
    } else if (curVal) {
      const customOpt = document.createElement('option');
      customOpt.value = curVal;
      customOpt.textContent = curVal;
      personEditInd.appendChild(customOpt);
      personEditInd.value = curVal;
    }
    personEditInd._glassSync?.();
  }

  if (currentEditingMovie) {
    renderEditorTaxonomyPanel();
  }
  renderHpGenrePillsEditor();
}

function promptCreateTaxonomyValue(category) {
  const modal = $('taxonomy-create-modal');
  const titleEl = $('taxonomy-create-title');
  const descEl = $('taxonomy-create-desc');
  const labelEl = $('taxonomy-create-label');
  const input = $('taxonomy-create-input');
  const saveBtn = $('taxonomy-create-save');
  const cancelBtn = $('taxonomy-create-cancel');
  const closeBtn = $('taxonomy-create-close');

  const metaMap = {
    genre: {
      title: 'Create New Official Story Genre',
      desc: 'New genres are saved globally and immediately appear in all Genre dropdowns & Home Page builders.',
      label: 'Genre Name',
      placeholder: 'e.g. Anime',
    },
    industry: {
      title: 'Create New Film Industry & Origin',
      desc: 'New industries are saved globally across Visual Editor, People Manager, and public filters.',
      label: 'Industry Name',
      placeholder: 'e.g. Tollywood Classic',
    },
    subGenre: {
      title: 'Create New Sub-Genre / Micro-Tag',
      desc: 'New sub-genres are saved globally across Visual Editor and public filter popovers.',
      label: 'Sub-Genre / Tag Name',
      placeholder: 'e.g. Mind-Bending',
    },
  };
  const cfg = metaMap[category];
  if (!cfg || !modal) return Promise.resolve(null);

  if (titleEl) titleEl.textContent = cfg.title;
  if (descEl) descEl.textContent = cfg.desc;
  if (labelEl) labelEl.textContent = cfg.label;
  if (input) {
    input.value = '';
    input.placeholder = cfg.placeholder;
  }

  return new Promise((resolve) => {
    let pointerDownOnBackdrop = false;

    const cleanup = (result) => {
      if (modal.open) modal.close();
      saveBtn?.removeEventListener('click', onSave);
      cancelBtn?.removeEventListener('click', onCancel);
      closeBtn?.removeEventListener('click', onCancel);
      modal.removeEventListener('cancel', onCancel);
      modal.removeEventListener('pointerdown', onPointerDown);
      modal.removeEventListener('click', onBackdropClick);
      input?.removeEventListener('keydown', onKeyDown);
      resolve(result);
    };

    const onCancel = () => cleanup(null);
    const onPointerDown = (e) => { pointerDownOnBackdrop = e.target === modal; };
    const onBackdropClick = (e) => {
      const shouldClose = pointerDownOnBackdrop && e.target === modal;
      pointerDownOnBackdrop = false;
      if (shouldClose) cleanup(null);
    };

    const onSave = async () => {
      const val = input?.value.trim() || '';
      if (!val) {
        showToast('Please enter a name.', true);
        input?.focus();
        return;
      }
      if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = 'Saving...';
      }
      try {
        const res = await adminFetch('/api/v1/taxonomy', {
          method: 'POST',
          body: JSON.stringify({ category, value: val }),
        });
        if (res?.data) {
          mergeCustomTaxonomy(res.data);
        } else {
          const singlePayload = category === 'genre'
            ? { customGenres: [val] }
            : category === 'industry'
              ? { customIndustries: [val] }
              : { customSubGenres: [val] };
          mergeCustomTaxonomy(singlePayload);
        }
        refreshAllTaxonomyDropdowns();
        showToast(`Created & saved "${val}"!`);
        cleanup(val);
      } catch (err) {
        showToast(`Failed to create ${category}: ${err.message}`, true);
      } finally {
        if (saveBtn) {
          saveBtn.disabled = false;
          saveBtn.textContent = 'Create & Save';
        }
      }
    };

    const onKeyDown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        onSave();
      }
    };

    saveBtn?.addEventListener('click', onSave);
    cancelBtn?.addEventListener('click', onCancel);
    closeBtn?.addEventListener('click', onCancel);
    modal.addEventListener('cancel', onCancel);
    modal.addEventListener('pointerdown', onPointerDown);
    modal.addEventListener('click', onBackdropClick);
    input?.addEventListener('keydown', onKeyDown);

    modal.showModal();
    requestAnimationFrame(() => input?.focus());
  });
}

async function loadCustomTaxonomyAdmin() {
  try {
    const res = await fetch(`${API_BASE}/api/v1/taxonomy`);
    if (res.ok) {
      const json = await res.json();
      if (json?.data) {
        mergeCustomTaxonomy(json.data);
      }
    }
  } catch {}
  refreshAllTaxonomyDropdowns();
}

// ─── 6-Category Taxonomy Panel Component ────────────────────────────────────
function renderEditorTaxonomyPanel() {
  if (!currentEditingMovie) return;

  const dbPools = collectCatalogFilterPools(catalogMovies);
  const genreOptions = mergeUniqueStrings(OFFICIAL_GENRES, dbPools.genres);

  const genreAddSelect = $('editor-taxonomy-genre-add');
  if (genreAddSelect) {
    const currentGenres = new Set((currentEditingMovie.genres || []).map((g) => g.toLowerCase()));
    genreAddSelect.innerHTML = '';
    const phOpt = document.createElement('option');
    phOpt.value = '';
    phOpt.textContent = '+ Add Story Genre...';
    genreAddSelect.appendChild(phOpt);

    genreOptions.forEach((g) => {
      if (currentGenres.has(g.toLowerCase())) return;
      const opt = document.createElement('option');
      opt.value = g;
      opt.textContent = g;
      genreAddSelect.appendChild(opt);
    });
    genreAddSelect.selectedIndex = 0;
    genreAddSelect.value = '';
    genreAddSelect._glassSync?.();
  }

  const taxGenreChips = $('editor-taxonomy-genres-chips');
  if (taxGenreChips) {
    taxGenreChips.innerHTML = '';
    const genres = Array.isArray(currentEditingMovie.genres) ? currentEditingMovie.genres : [];
    genres.forEach((genre, idx) => {
      const chip = document.createElement('span');
      chip.className = 'editor-tag-chip';
      const labelSpan = document.createElement('span');
      labelSpan.textContent = genre;
      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'editor-tag-remove';
      rmBtn.title = `Remove ${genre}`;
      rmBtn.textContent = '✕';
      rmBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        currentEditingMovie.genres.splice(idx, 1);
        renderEditorGenres();
        renderEditorTaxonomyPanel();
      });
      chip.append(labelSpan, rmBtn);
      taxGenreChips.appendChild(chip);
    });

    attachInlineCustomPillAdder(taxGenreChips, '+ Add Custom', 'Custom genre...', (val) => {
      if (!Array.isArray(currentEditingMovie.genres)) currentEditingMovie.genres = [];
      if (!currentEditingMovie.genres.some((g) => g.toLowerCase() === val.toLowerCase())) {
        currentEditingMovie.genres.push(val);
      }
      renderEditorGenres();
      renderEditorTaxonomyPanel();
      showToast(`Added custom genre "${val}"`);
    });
  }

  const industrySelect = $('editor-film-industry');
  if (industrySelect) {
    industrySelect.innerHTML = '<option value="">Auto / Unset</option>';
    getCombinedIndustriesList().forEach((ind) => {
      const opt = document.createElement('option');
      opt.value = ind;
      opt.textContent = ind;
      industrySelect.appendChild(opt);
    });
    industrySelect.value = currentEditingMovie.filmIndustry || '';
    industrySelect._glassSync?.();
  }

  const ratingSelect = $('editor-audience-rating');
  if (ratingSelect) {
    ratingSelect.innerHTML = '<option value="">Auto / Unset</option>';
    getCombinedRatingsList().forEach((rat) => {
      const opt = document.createElement('option');
      opt.value = rat;
      opt.textContent = rat;
      ratingSelect.appendChild(opt);
    });
    ratingSelect.value = currentEditingMovie.audienceRating
      ? normalizeAudienceRatingValue(currentEditingMovie.audienceRating)
      : '';
    ratingSelect._glassSync?.();
  }

  const renderToggleChips = (containerId, options, field, customLabel, customPlaceholder) => {
    const wrap = $(containerId);
    if (!wrap) return;
    wrap.innerHTML = '';
    const activeList = Array.isArray(currentEditingMovie[field]) ? currentEditingMovie[field] : [];
    const activeLower = new Set(activeList.map((x) => String(x).toLowerCase()));
    options.forEach((label) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isOn = activeLower.has(String(label).toLowerCase());
      btn.className = `taxonomy-chip-btn${isOn ? ' is-active' : ''}`;
      btn.textContent = label;
      btn.setAttribute('aria-pressed', String(isOn));
      btn.addEventListener('click', () => {
        const list = Array.isArray(currentEditingMovie[field]) ? currentEditingMovie[field] : [];
        const idx = list.findIndex((x) => String(x).toLowerCase() === String(label).toLowerCase());
        if (idx >= 0) list.splice(idx, 1);
        else list.push(label);
        currentEditingMovie[field] = list;
        renderEditorTaxonomyPanel();
      });
      wrap.appendChild(btn);
    });

    attachInlineCustomPillAdder(wrap, customLabel, customPlaceholder, (val) => {
      if (!Array.isArray(currentEditingMovie[field])) currentEditingMovie[field] = [];
      if (!currentEditingMovie[field].some((x) => String(x).toLowerCase() === val.toLowerCase())) {
        currentEditingMovie[field].push(val);
      }
      renderEditorTaxonomyPanel();
      showToast(`Added custom option "${val}"`);
    });
  };

  renderToggleChips('editor-format-chips', getCombinedFormatsList(), 'formatMedium', '+ Add Custom', 'Custom format...');
  renderToggleChips('editor-scale-chips', getCombinedScalesList(), 'productionScale', '+ Add Custom', 'Custom scale...');

  const subAddSelect = $('editor-taxonomy-subgenre-add');
  if (subAddSelect) {
    const currentSubs = new Set((currentEditingMovie.subGenres || []).map((s) => s.toLowerCase()));
    const subOpts = mergeUniqueStrings(COMMON_MICRO_TAGS, dbPools.subGenres).sort((a, b) => a.localeCompare(b));
    subAddSelect.innerHTML = '';
    const phOpt = document.createElement('option');
    phOpt.value = '';
    phOpt.textContent = '+ Add Sub-Genre / Tag...';
    subAddSelect.appendChild(phOpt);

    subOpts.forEach((tag) => {
      if (currentSubs.has(tag.toLowerCase())) return;
      const opt = document.createElement('option');
      opt.value = tag;
      opt.textContent = tag;
      subAddSelect.appendChild(opt);
    });
    subAddSelect.selectedIndex = 0;
    subAddSelect.value = '';
    subAddSelect._glassSync?.();
  }

  const subWrap = $('editor-subgenres-list');
  if (subWrap) {
    subWrap.innerHTML = '';
    const tags = Array.isArray(currentEditingMovie.subGenres) ? currentEditingMovie.subGenres : [];
    tags.forEach((tag, idx) => {
      const chip = document.createElement('span');
      chip.className = 'editor-tag-chip';
      const span = document.createElement('span');
      span.textContent = tag;
      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'editor-tag-remove';
      removeBtn.title = `Remove ${tag}`;
      removeBtn.textContent = '✕';
      removeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        currentEditingMovie.subGenres.splice(idx, 1);
        renderEditorTaxonomyPanel();
      });
      chip.append(span, removeBtn);
      subWrap.appendChild(chip);
    });

    attachInlineCustomPillAdder(subWrap, '+ Add Custom', 'Custom tag...', (val) => {
      if (!Array.isArray(currentEditingMovie.subGenres)) currentEditingMovie.subGenres = [];
      if (!currentEditingMovie.subGenres.some((s) => s.toLowerCase() === val.toLowerCase())) {
        currentEditingMovie.subGenres.push(val);
      }
      renderEditorTaxonomyPanel();
      showToast(`Added custom tag "${val}"`);
    });
  }
}

function initAdminTaxonomyControls() {
  $('editor-taxonomy-genre-add')?.addEventListener('change', (e) => {
    const val = (e.target.value || '').trim();
    if (!val || !currentEditingMovie) return;
    if (!Array.isArray(currentEditingMovie.genres)) currentEditingMovie.genres = [];
    if (!currentEditingMovie.genres.some((g) => g.toLowerCase() === val.toLowerCase())) {
      currentEditingMovie.genres.push(val);
    }
    renderEditorGenres();
    renderEditorTaxonomyPanel();
    showToast(`Added genre "${val}"`);
  });

  $('editor-film-industry')?.addEventListener('change', (e) => {
    if (!currentEditingMovie) return;
    currentEditingMovie.filmIndustry = (e.target.value || '').trim();
  });

  $('editor-industry-custom-btn')?.addEventListener('click', () => {
    if (!currentEditingMovie) return;
    toggleInlineCustomWrap($('editor-industry-custom-btn'), $('editor-industry-custom-wrap'), 'e.g. Sinhala Classic', (val) => {
      currentEditingMovie.filmIndustry = val;
      renderEditorTaxonomyPanel();
      showToast(`Set custom industry "${val}"`);
    });
  });

  $('editor-taxonomy-subgenre-add')?.addEventListener('change', (e) => {
    const val = (e.target.value || '').trim();
    if (!val || !currentEditingMovie) return;
    if (!Array.isArray(currentEditingMovie.subGenres)) currentEditingMovie.subGenres = [];
    if (!currentEditingMovie.subGenres.some((s) => s.toLowerCase() === val.toLowerCase())) {
      currentEditingMovie.subGenres.push(val);
    }
    renderEditorTaxonomyPanel();
    showToast(`Added tag "${val}"`);
  });

  $('editor-audience-rating')?.addEventListener('change', (e) => {
    if (currentEditingMovie) {
      currentEditingMovie.audienceRating = normalizeAudienceRatingValue((e.target.value || '').trim());
    }
  });

  $('editor-rating-custom-btn')?.addEventListener('click', () => {
    if (!currentEditingMovie) return;
    toggleInlineCustomWrap($('editor-rating-custom-btn'), $('editor-rating-custom-wrap'), 'e.g. TV-14 / 15+', (val) => {
      currentEditingMovie.audienceRating = val;
      renderEditorTaxonomyPanel();
      showToast(`Set custom age rating "${val}"`);
    });
  });

  $('editor-auto-taxonomy-btn')?.addEventListener('click', () => {
    if (!currentEditingMovie) return;
    const inferred = inferMovieTaxonomy(currentEditingMovie, { preserveManual: false });
    if (inferred.genres.length) {
      currentEditingMovie.genres = inferred.genres;
    }
    currentEditingMovie.formatMedium = inferred.formatMedium;
    currentEditingMovie.filmIndustry = inferred.filmIndustry;
    currentEditingMovie.audienceRating = inferred.audienceRating;
    currentEditingMovie.productionScale = inferred.productionScale;
    currentEditingMovie.subGenres = inferred.subGenres;
    renderVisualEditorCanvas();
    showToast('✨ Auto-inferred all 6 taxonomy categories!');
  });
}

// ─── Genres Tag List Component ──────────────────────────────────────────────
function renderEditorGenres() {
  const container = $('editor-genres-list');
  if (!container || !currentEditingMovie) return;
  container.innerHTML = '';

  const genres = currentEditingMovie.genres || [];
  genres.forEach((genre, idx) => {
    const chip = document.createElement('span');
    chip.className = 'editor-tag-chip';
    chip.innerHTML = `<span>${genre}</span><button type="button" class="editor-tag-remove" title="Remove ${genre}">✕</button>`;
    chip.querySelector('.editor-tag-remove').addEventListener('click', (e) => {
      e.stopPropagation();
      currentEditingMovie.genres.splice(idx, 1);
      renderEditorGenres();
      renderEditorTaxonomyPanel();
    });
    container.appendChild(chip);
  });

  const addBtn = document.createElement('button');
  addBtn.type = 'button';
  addBtn.className = 'editor-add-tag-btn';
  addBtn.textContent = '+ Add Genre';
  addBtn.addEventListener('click', () => {
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'admin-input editor-tag-chip';
    input.placeholder = 'e.g. Thriller';
    input.style.width = '100px';

    const commit = () => {
      const val = input.value.trim();
      if (val && !currentEditingMovie.genres.includes(val)) {
        currentEditingMovie.genres.push(val);
      }
      renderEditorGenres();
    };

    input.addEventListener('blur', commit);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        commit();
      }
    });

    container.replaceChild(input, addBtn);
    input.focus();
  });

  container.appendChild(addBtn);
}

// ─── Cast Chips Component ───────────────────────────────────────────────────
function renderEditorCast() {
  const container = $('editor-cast-container');
  if (!container || !currentEditingMovie) return;
  container.innerHTML = '';

  const cast = currentEditingMovie.cast || [];
  cast.forEach((actor, idx) => {
    const chip = document.createElement('span');
    chip.className = 'editor-tag-chip';

    const name = typeof actor === 'object' && actor !== null ? (actor.name || '') : String(actor || '');
    if (!name || name === '[object Object]') return;
    const char = typeof actor === 'object' && actor !== null && actor.character ? ` (${actor.character})` : '';
    const photo = typeof actor === 'object' && actor !== null && actor.profileUrl
      ? `<img src="${actor.profileUrl}" alt="${name}" style="width:20px;height:20px;border-radius:50%;object-fit:cover;margin-right:6px;vertical-align:middle;">`
      : '';

    chip.innerHTML = `${photo}<span>${name}${char}</span><button type="button" class="editor-tag-remove" title="Remove ${name}">✕</button>`;
    chip.querySelector('.editor-tag-remove').addEventListener('click', (e) => {
      e.stopPropagation();
      currentEditingMovie.cast.splice(idx, 1);
      renderEditorCast();
    });
    container.appendChild(chip);
  });

  const addBtn = document.createElement('button');
  addBtn.type = 'button';
  addBtn.className = 'editor-add-tag-btn';
  addBtn.textContent = '+ Add Cast Member';
  addBtn.addEventListener('click', () => {
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'admin-input editor-tag-chip';
    input.placeholder = 'e.g. Cillian Murphy';
    input.style.width = '140px';

    const commit = () => {
      const val = input.value.trim();
      if (val) {
        const exists = currentEditingMovie.cast.some((c) => {
          const cName = typeof c === 'object' && c !== null ? c.name : c;
          return String(cName).toLowerCase() === val.toLowerCase();
        });
        if (!exists) {
          currentEditingMovie.cast.push({ name: val, character: '', profileUrl: '' });
        }
      }
      renderEditorCast();
    };

    input.addEventListener('blur', commit);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        commit();
      }
    });

    container.replaceChild(input, addBtn);
    input.focus();
  });

  container.appendChild(addBtn);
}

// ─── Shared Stream Source, Subtitle & Download Row Builders ─────────────────
const DOWNLOAD_PLATFORM_OPTIONS = [
  { value: 'telegram', label: 'Telegram' },
  { value: 'gdrive', label: 'Google Drive' },
  { value: 'mega', label: 'Mega' },
  { value: 'usersdrive', label: 'UsersDrive' },
  { value: 'mediafire', label: 'MediaFire' },
  { value: 'direct', label: 'Direct / Custom' },
];
const EPISODE_PRESET_PLATFORMS = ['telegram', 'gdrive', 'mega'];

function createDownloadSlot(platform = 'direct', quality = '') {
  return {
    platform: inferDownloadPlatform(platform, ''),
    label: '',
    quality: String(quality || currentEditingMovie?.resolution || '1080p').trim(),
    size: '',
    url: '',
    _manualPlatform: false,
  };
}

function collectDownloads(rawDownloads = currentEditingMovie?.downloads || []) {
  if (!Array.isArray(rawDownloads)) return [];
  return rawDownloads
    .map((dl) => {
      const url = String(dl?.url || '').trim();
      if (!url) return null;
      return {
        platform: inferDownloadPlatform(dl?.platform, url),
        label: String(dl?.label || '').trim(),
        quality: String(dl?.quality || '1080p').trim() || '1080p',
        size: String(dl?.size || '').trim(),
        url,
      };
    })
    .filter(Boolean);
}

function collectCleanServers(rawServers = []) {
  if (!Array.isArray(rawServers)) return [];
  return rawServers
    .map((s) => {
      const url = String(s?.url || '').trim();
      if (!url) return null;
      return {
        name: String(s?.name || '').trim() || 'Mirror',
        type: String(s?.type || 'hls').trim() === 'embed' ? 'embed' : 'hls',
        url,
      };
    })
    .filter(Boolean);
}

function collectCleanSubtitles(rawSubtitles = []) {
  if (!Array.isArray(rawSubtitles)) return [];
  return rawSubtitles
    .map((sub) => {
      const url = String(sub?.url || '').trim();
      if (!url) return null;
      return {
        lang: String(sub?.lang || 'en').trim() || 'en',
        label: String(sub?.label || 'English').trim() || 'English',
        url,
      };
    })
    .filter(Boolean);
}

function collectCleanEpisodes(rawEpisodes = currentEditingMovie?.episodes || []) {
  if (!Array.isArray(rawEpisodes)) return [];
  return rawEpisodes
    .map((ep, idx) => {
      const season = Math.max(1, parseInt(ep?.season, 10) || 1);
      const episode = Math.max(1, parseInt(ep?.episode, 10) || idx + 1);
      const primaryUrl = String(ep?.streamUrl || ep?.hlsUrl || '').trim();
      return {
        season,
        episode,
        title: String(ep?.title || '').trim(),
        streamUrl: primaryUrl,
        hlsUrl: primaryUrl,
        resolution: String(ep?.resolution || '').trim(),
        videoSource: String(ep?.videoSource || '').trim(),
        effectiveSource: String(ep?.effectiveSource || '').trim(),
        isReencoded: Boolean(ep?.isReencoded),
        servers: collectCleanServers(ep?.servers),
        subtitles: collectCleanSubtitles(ep?.subtitles),
        downloads: collectDownloads(ep?.downloads),
      };
    })
    .sort((a, b) => (a.season - b.season) || (a.episode - b.episode));
}

function createDownloadRowElement(dl, { onRemove, onUrlChange } = {}) {
  const row = document.createElement('div');
  row.className = 'editor-repeating-row editor-download-row';
  const currentPlat = inferDownloadPlatform(dl?.platform, dl?.url);
  const optionsHtml = DOWNLOAD_PLATFORM_OPTIONS.map((opt) => (
    `<option value="${opt.value}"${currentPlat === opt.value ? ' selected' : ''}>${escapeHtml(opt.label)}</option>`
  )).join('') + (currentPlat === 'custom' ? '<option value="custom" selected>Custom Mirror</option>' : '');

  row.innerHTML = `
    <select class="admin-select dl-platform" aria-label="Download platform" style="width:142px">${optionsHtml}</select>
    <input type="text" class="admin-input dl-quality" placeholder="Quality (e.g. 1080p WEB-DL)" value="${escapeHtml(dl?.quality || '')}" style="width:145px">
    <input type="text" class="admin-input dl-size" placeholder="Size (e.g. 1.4 GB)" value="${escapeHtml(dl?.size || '')}" style="width:110px">
    <input type="text" inputmode="url" class="admin-input dl-url" placeholder="Download URL (https://...)" value="${escapeHtml(dl?.url || '')}" style="flex:1">
    <button type="button" class="btn btn--danger btn--sm remove-dl-btn" title="Remove download link">✕</button>
  `;

  const platSel = row.querySelector('.dl-platform');
  platSel.addEventListener('change', (e) => {
    dl.platform = e.target.value;
    dl._manualPlatform = true;
  });
  row.querySelector('.dl-quality').addEventListener('input', (e) => { dl.quality = e.target.value.trim(); });
  row.querySelector('.dl-size').addEventListener('input', (e) => { dl.size = e.target.value.trim(); });
  row.querySelector('.dl-url').addEventListener('input', (e) => {
    const val = e.target.value.trim();
    dl.url = val;
    if (!dl._manualPlatform && val) {
      const inferred = inferDownloadPlatform('', val);
      if (inferred && inferred !== 'direct' && inferred !== dl.platform) {
        dl.platform = inferred;
        platSel.value = inferred;
        platSel._glassSync?.();
      }
    }
    onUrlChange?.();
  });
  row.querySelector('.remove-dl-btn').addEventListener('click', () => onRemove?.());
  return row;
}

function createServerRowElement(s, { onRemove, onUrlChange } = {}) {
  const row = document.createElement('div');
  row.className = 'editor-repeating-row';
  row.innerHTML = `
    <input type="text" class="admin-input s-name" placeholder="Name" value="${escapeHtml(s?.name || '')}" style="width:120px">
    <input type="text" inputmode="url" class="admin-input s-url" placeholder=".m3u8, .mp4, or YouTube/Embed URL" value="${escapeHtml(s?.url || '')}" style="flex:1">
    <select class="admin-select s-type" style="width:122px">
      <option value="hls"${(s?.type || 'hls') === 'hls' ? ' selected' : ''}>HLS / MP4</option>
      <option value="embed"${s?.type === 'embed' ? ' selected' : ''}>YouTube / Embed</option>
    </select>
    <button type="button" class="btn btn--danger btn--sm remove-s-btn" title="Remove mirror server">✕</button>
  `;

  const typeSel = row.querySelector('.s-type');
  row.querySelector('.s-name').addEventListener('input', (e) => { s.name = e.target.value.trim(); });
  row.querySelector('.s-url').addEventListener('input', (e) => {
    const val = e.target.value.trim();
    s.url = val;
    if (/^https?:\/\/[^/]+\/(?:w|videos\/watch|videos\/embed)\/[a-zA-Z0-9_-]{4,64}(?:\/|$)/i.test(val) || /m3u8-proxy|\.(m3u8|mp4|webm|mov)(\?|#|$)/i.test(val)) {
      s.type = 'hls';
      if (typeSel && typeSel.value !== 'hls') { typeSel.value = 'hls'; typeSel._glassSync?.(); }
    } else if (/(youtube\.com|youtu\.be|youtube-nocookie\.com|\/embed\/)/i.test(val)) {
      s.type = 'embed';
      if (typeSel && typeSel.value !== 'embed') { typeSel.value = 'embed'; typeSel._glassSync?.(); }
    }
    onUrlChange?.();
  });
  typeSel.addEventListener('change', (e) => { s.type = e.target.value; });
  row.querySelector('.remove-s-btn').addEventListener('click', () => onRemove?.());
  return row;
}

function createSubtitleRowElement(sub, { onRemove, onUrlChange } = {}) {
  const row = document.createElement('div');
  row.className = 'editor-repeating-row';
  row.innerHTML = `
    <input type="text" class="admin-input sub-lang" placeholder="Lang" value="${escapeHtml(sub?.lang || 'en')}" style="width:70px">
    <input type="text" class="admin-input sub-label" placeholder="Label" value="${escapeHtml(sub?.label || 'English')}" style="width:110px">
    <input type="text" inputmode="url" class="admin-input sub-url" placeholder="WebVTT (.vtt) URL" value="${escapeHtml(sub?.url || '')}" style="flex:1">
    <button type="button" class="btn btn--danger btn--sm remove-sub-btn" title="Remove subtitle track">✕</button>
  `;

  row.querySelector('.sub-lang').addEventListener('input', (e) => { sub.lang = e.target.value.trim(); });
  row.querySelector('.sub-label').addEventListener('input', (e) => { sub.label = e.target.value.trim(); });
  row.querySelector('.sub-url').addEventListener('input', (e) => {
    sub.url = e.target.value.trim();
    onUrlChange?.();
  });
  row.querySelector('.remove-sub-btn').addEventListener('click', () => onRemove?.());
  return row;
}

function formatEpisodeSourcesLabel(ep) {
  const dlCount = Array.isArray(ep?.downloads) ? ep.downloads.filter((d) => String(d?.url || '').trim()).length : 0;
  const srvCount = Array.isArray(ep?.servers) ? ep.servers.filter((s) => String(s?.url || '').trim()).length : 0;
  const subCount = Array.isArray(ep?.subtitles) ? ep.subtitles.filter((sub) => String(sub?.url || '').trim()).length : 0;
  return `⬇ ${dlCount} • 🌐 ${srvCount}${subCount ? ` • 💬 ${subCount}` : ''}`;
}

function renderEpisodeDrawerLists(ep, drawerEl, onCountsChange) {
  if (!Array.isArray(ep.downloads)) ep.downloads = [];
  if (!Array.isArray(ep.servers)) ep.servers = [];
  if (!Array.isArray(ep.subtitles)) ep.subtitles = [];

  drawerEl.innerHTML = `
    <div class="ep-drawer__section">
      <div class="section-header-row">
        <span class="ep-drawer__title">⬇ Episode Download Options</span>
        <button type="button" class="btn btn--glass btn--sm ep-add-dl-btn">+ Add Download Option</button>
      </div>
      <div class="ep-drawer__list ep-downloads-list"></div>
    </div>
    <div class="ep-drawer__section">
      <div class="section-header-row">
        <span class="ep-drawer__title">🌐 Episode Mirror Servers</span>
        <button type="button" class="btn btn--glass btn--sm ep-add-srv-btn">+ Add Mirror Server</button>
      </div>
      <div class="ep-drawer__list ep-servers-list"></div>
    </div>
    <div class="ep-drawer__section">
      <div class="section-header-row">
        <span class="ep-drawer__title">💬 Episode WebVTT Subtitles</span>
        <button type="button" class="btn btn--glass btn--sm ep-add-sub-btn">+ Add Subtitle (.vtt)</button>
      </div>
      <div class="ep-drawer__list ep-subtitles-list"></div>
    </div>
  `;

  const dlListEl = drawerEl.querySelector('.ep-downloads-list');
  const srvListEl = drawerEl.querySelector('.ep-servers-list');
  const subListEl = drawerEl.querySelector('.ep-subtitles-list');

  const syncDownloads = () => {
    dlListEl.innerHTML = '';
    if (!ep.downloads.length) {
      dlListEl.innerHTML = '<div class="ep-drawer__empty">No download options yet. Empty URL rows are skipped on save.</div>';
    } else {
      ep.downloads.forEach((dl, idx) => {
        dlListEl.appendChild(createDownloadRowElement(dl, {
          onRemove: () => {
            ep.downloads.splice(idx, 1);
            syncDownloads();
            onCountsChange?.();
          },
          onUrlChange: onCountsChange,
        }));
      });
    }
    enhanceAllGlassSelects(dlListEl);
  };

  const syncServers = () => {
    srvListEl.innerHTML = '';
    if (!ep.servers.length) {
      srvListEl.innerHTML = '<div class="ep-drawer__empty">No mirror servers yet (primary episode stream URL is used by default).</div>';
    } else {
      ep.servers.forEach((srv, idx) => {
        srvListEl.appendChild(createServerRowElement(srv, {
          onRemove: () => {
            ep.servers.splice(idx, 1);
            syncServers();
            onCountsChange?.();
          },
          onUrlChange: onCountsChange,
        }));
      });
    }
    enhanceAllGlassSelects(srvListEl);
  };

  const syncSubtitles = () => {
    subListEl.innerHTML = '';
    if (!ep.subtitles.length) {
      subListEl.innerHTML = '<div class="ep-drawer__empty">No WebVTT subtitle tracks configured for this episode.</div>';
    } else {
      ep.subtitles.forEach((sub, idx) => {
        subListEl.appendChild(createSubtitleRowElement(sub, {
          onRemove: () => {
            ep.subtitles.splice(idx, 1);
            syncSubtitles();
            onCountsChange?.();
          },
          onUrlChange: onCountsChange,
        }));
      });
    }
    enhanceAllGlassSelects(subListEl);
  };

  drawerEl.querySelector('.ep-add-dl-btn').addEventListener('click', () => {
    addDownloadRow(ep.downloads, () => {
      syncDownloads();
      onCountsChange?.();
    });
  });

  drawerEl.querySelector('.ep-add-srv-btn').addEventListener('click', () => {
    ep.servers.push({ name: `Server ${ep.servers.length + 1}`, url: '', type: 'hls' });
    syncServers();
    onCountsChange?.();
  });

  drawerEl.querySelector('.ep-add-sub-btn').addEventListener('click', () => {
    ep.subtitles.push({ lang: 'en', label: 'English', url: '' });
    syncSubtitles();
    onCountsChange?.();
  });

  syncDownloads();
  syncServers();
  syncSubtitles();
}

// ─── Season-by-Season TV Episodes Component ─────────────────────────────────
function addSeasonGroup() {
  if (!currentEditingMovie) return;
  if (!Array.isArray(currentEditingMovie.episodes)) currentEditingMovie.episodes = [];
  const allSeasonNums = [
    ...Array.from(editorTrackedSeasons),
    ...currentEditingMovie.episodes.map((ep) => Math.max(1, parseInt(ep?.season, 10) || 1)),
  ];
  const nextSeason = allSeasonNums.length ? Math.max(...allSeasonNums) + 1 : 1;
  editorTrackedSeasons.add(nextSeason);
  renderEditorEpisodes();
}

function addEpisodeToSeason(seasonNum) {
  if (!currentEditingMovie) return;
  if (!Array.isArray(currentEditingMovie.episodes)) currentEditingMovie.episodes = [];
  const cleanSeason = Math.max(1, parseInt(seasonNum, 10) || 1);
  editorTrackedSeasons.add(cleanSeason);

  const maxEpInSeason = currentEditingMovie.episodes
    .filter((ep) => Math.max(1, parseInt(ep?.season, 10) || 1) === cleanSeason)
    .reduce((mx, ep) => Math.max(mx, parseInt(ep?.episode, 10) || 0), 0);
  const nextEpNum = maxEpInSeason + 1;

  currentEditingMovie.episodes.push({
    season: cleanSeason,
    episode: nextEpNum,
    title: `Episode ${nextEpNum}`,
    streamUrl: '',
    hlsUrl: '',
    resolution: '',
    videoSource: '',
    effectiveSource: '',
    isReencoded: false,
    servers: [],
    subtitles: [],
    downloads: EPISODE_PRESET_PLATFORMS.map((plat) => createDownloadSlot(plat)),
  });
  $('editor-episodes-panel')?.classList.remove('is-invalid-field');
  renderEditorEpisodes();
}

function renderEditorEpisodes() {
  const list = $('editor-episodes-list');
  if (!list || !currentEditingMovie) return;
  list.innerHTML = '';

  const episodes = Array.isArray(currentEditingMovie.episodes) ? currentEditingMovie.episodes : [];
  const grouped = new Map();

  for (const sNum of editorTrackedSeasons) {
    const clean = Math.max(1, parseInt(sNum, 10) || 1);
    if (!grouped.has(clean)) grouped.set(clean, []);
  }
  episodes.forEach((ep) => {
    const clean = Math.max(1, parseInt(ep?.season, 10) || 1);
    editorTrackedSeasons.add(clean);
    if (!grouped.has(clean)) grouped.set(clean, []);
    grouped.get(clean).push(ep);
  });

  const sortedSeasons = Array.from(grouped.keys()).sort((a, b) => a - b);
  const summaryEl = $('editor-seasons-summary');
  if (summaryEl) {
    summaryEl.textContent = `${sortedSeasons.length} ${sortedSeasons.length === 1 ? 'Season' : 'Seasons'} • ${episodes.length} ${episodes.length === 1 ? 'Episode' : 'Episodes'}`;
  }

  if (!sortedSeasons.length) {
    list.innerHTML = '<div class="season-empty-notice">No seasons added yet. Click <strong>+ Add Season</strong> above to start Season 1.</div>';
    return;
  }

  sortedSeasons.forEach((seasonNum) => {
    const seasonEps = [...grouped.get(seasonNum)].sort((a, b) => (Number(a.episode) || 1) - (Number(b.episode) || 1));
    const card = document.createElement('div');
    card.className = 'season-card';
    card.dataset.season = String(seasonNum);
    card.innerHTML = `
      <div class="season-card__header">
        <div class="season-card__identity">
          <label class="season-num-badge">
            <span>Season</span>
            <input type="number" class="admin-input season-num-input" min="1" value="${seasonNum}" aria-label="Season number">
          </label>
          <span class="season-ep-count">${seasonEps.length} ${seasonEps.length === 1 ? 'Episode' : 'Episodes'}</span>
        </div>
        <div class="season-card__actions">
          <button type="button" class="btn btn--secondary btn--sm season-add-ep-btn">+ Add Episode</button>
          <button type="button" class="btn btn--danger btn--sm season-remove-btn" title="Remove Season">✕</button>
        </div>
      </div>
      <div class="season-card__episodes"></div>
    `;

    const seasonNumInput = card.querySelector('.season-num-input');
    const commitSeasonRename = () => {
      const nextSeason = Math.max(1, parseInt(seasonNumInput.value, 10) || seasonNum);
      seasonNumInput.value = String(nextSeason);
      if (nextSeason === seasonNum) return;
      currentEditingMovie.episodes.forEach((ep) => {
        if ((parseInt(ep.season, 10) || 1) === seasonNum) ep.season = nextSeason;
      });
      editorTrackedSeasons.delete(seasonNum);
      editorTrackedSeasons.add(nextSeason);
      renderEditorEpisodes();
    };
    seasonNumInput.addEventListener('change', commitSeasonRename);
    seasonNumInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        commitSeasonRename();
      }
    });

    card.querySelector('.season-add-ep-btn').addEventListener('click', () => addEpisodeToSeason(seasonNum));
    card.querySelector('.season-remove-btn').addEventListener('click', () => {
      if (seasonEps.length > 0 && !confirm(`Remove Season ${seasonNum} and all ${seasonEps.length} episode(s)?`)) {
        return;
      }
      currentEditingMovie.episodes = currentEditingMovie.episodes.filter((ep) => (parseInt(ep.season, 10) || 1) !== seasonNum);
      editorTrackedSeasons.delete(seasonNum);
      renderEditorEpisodes();
    });

    const epListEl = card.querySelector('.season-card__episodes');
    if (!seasonEps.length) {
      epListEl.innerHTML = `<div class="season-empty-notice">Season ${seasonNum} has no episodes yet. Click <strong>+ Add Episode</strong> to add Episode 1.</div>`;
    } else {
      seasonEps.forEach((ep) => {
        const isOpen = expandedEpisodeSet.has(ep);
        const epWrap = document.createElement('div');
        epWrap.className = `ep-item${isOpen ? ' is-open' : ''}`;
        const primaryUrl = String(ep.streamUrl || ep.hlsUrl || '').trim();

        epWrap.innerHTML = `
          <div class="editor-repeating-row ep-row">
            <label class="ep-num-badge" title="Episode number">
              <span>E</span>
              <input type="number" class="admin-input ep-episode" placeholder="#" min="1" value="${ep.episode || 1}">
            </label>
            <input type="text" class="admin-input ep-title" placeholder="Episode Title" value="${escapeHtml(ep.title || '')}" style="flex:1">
            <input type="text" inputmode="url" class="admin-input ep-url" placeholder="Primary Stream URL (.m3u8, PeerTube, .mp4, or YouTube URL)" value="${escapeHtml(primaryUrl)}" style="flex:2">
            <button type="button" class="btn btn--glass btn--sm ep-drawer-toggle-btn" aria-expanded="${String(isOpen)}">
              <span>Downloads &amp; Sources</span>
              <span class="ep-counts-pill">${formatEpisodeSourcesLabel(ep)}</span>
            </button>
            <button type="button" class="btn btn--danger btn--sm remove-ep-btn" title="Remove episode">✕</button>
          </div>
          <div class="ep-drawer" ${isOpen ? '' : 'hidden'}></div>
        `;

        const epInput = epWrap.querySelector('.ep-episode');
        const epUrlInput = epWrap.querySelector('.ep-url');
        const toggleBtn = epWrap.querySelector('.ep-drawer-toggle-btn');
        const countsPill = epWrap.querySelector('.ep-counts-pill');
        const drawerEl = epWrap.querySelector('.ep-drawer');

        const refreshCounts = () => {
          countsPill.textContent = formatEpisodeSourcesLabel(ep);
        };

        epInput.addEventListener('input', (e) => {
          ep.episode = Math.max(1, parseInt(e.target.value, 10) || 1);
        });
        epInput.addEventListener('change', () => renderEditorEpisodes());
        epWrap.querySelector('.ep-title').addEventListener('input', (e) => { ep.title = e.target.value.trim(); });
        epUrlInput.addEventListener('input', (e) => {
          const val = e.target.value.trim();
          ep.streamUrl = val;
          ep.hlsUrl = val;
          epUrlInput.classList.remove('is-invalid-field');
          if (val) $('editor-episodes-panel')?.classList.remove('is-invalid-field');
        });

        let drawerBuilt = false;
        if (isOpen) {
          renderEpisodeDrawerLists(ep, drawerEl, refreshCounts);
          drawerBuilt = true;
        }

        toggleBtn.addEventListener('click', () => {
          const willOpen = !expandedEpisodeSet.has(ep);
          if (willOpen) {
            expandedEpisodeSet.add(ep);
            if (!drawerBuilt) {
              renderEpisodeDrawerLists(ep, drawerEl, refreshCounts);
              drawerBuilt = true;
            }
          } else {
            expandedEpisodeSet.delete(ep);
          }
          drawerEl.hidden = !willOpen;
          epWrap.classList.toggle('is-open', willOpen);
          toggleBtn.setAttribute('aria-expanded', String(willOpen));
        });

        epWrap.querySelector('.remove-ep-btn').addEventListener('click', () => {
          const idx = currentEditingMovie.episodes.indexOf(ep);
          if (idx >= 0) currentEditingMovie.episodes.splice(idx, 1);
          expandedEpisodeSet.delete(ep);
          renderEditorEpisodes();
        });

        epListEl.appendChild(epWrap);
      });
    }

    list.appendChild(card);
  });
  enhanceAllGlassSelects(list);
}

// ─── Movie-Level Downloads Component ────────────────────────────────────────
function addDownloadRow(targetDownloads = currentEditingMovie?.downloads, onRender = renderEditorDownloads) {
  if (!Array.isArray(targetDownloads)) return;
  const presetCycle = ['telegram', 'gdrive', 'mega', 'usersdrive', 'mediafire', 'direct'];
  const defaultPlat = presetCycle[targetDownloads.length] || 'direct';
  targetDownloads.push(createDownloadSlot(defaultPlat));
  onRender?.();
}

function renderEditorDownloads() {
  const list = $('editor-downloads-list');
  if (!list || !currentEditingMovie) return;
  list.innerHTML = '';

  const downloads = currentEditingMovie.downloads || [];
  downloads.forEach((dl, idx) => {
    list.appendChild(createDownloadRowElement(dl, {
      onRemove: () => {
        currentEditingMovie.downloads.splice(idx, 1);
        renderEditorDownloads();
      },
    }));
  });
  enhanceAllGlassSelects(list);
}

// ─── Badge Dropdowns Controller ─────────────────────────────────────────────
function initBadgeDropdowns() {
  // Content Type Dropdown
  $('editor-badge-content-type')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const dropdown = $('dropdown-content-type');
    if (!dropdown) return;
    const isShown = !dropdown.hidden;
    closeAllBadgeDropdowns();
    dropdown.hidden = isShown;
  });

  document.querySelectorAll('#dropdown-content-type .editor-badge-option').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const val = btn.dataset.val;
      if (currentEditingMovie) {
        currentEditingMovie.contentType = val;
        $('editor-badge-content-type')?.classList.remove('is-invalid-field');
        if ($('editor-content-type')) $('editor-content-type').value = val;
        renderVisualEditorCanvas();
      }
      closeAllBadgeDropdowns();
    });
  });

  // Quality/Source Status Pill -> Opens Configure Video Stream & Sources Modal
  $('editor-badge-quality')?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeAllBadgeDropdowns();
    openEditorStreamModal();
  });

  // Close dropdowns on outside click
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.skeleton-dropdown-wrap')) {
      closeAllBadgeDropdowns();
    }
  });
}

let activeFloatingLangPicker = null;

function closeFloatingLanguagePicker() {
  if (!activeFloatingLangPicker) return;
  const inst = activeFloatingLangPicker;
  activeFloatingLangPicker = null;
  document.removeEventListener('pointerdown', inst.onDocPointer, true);
  document.removeEventListener('keydown', inst.onEsc);
  inst.menu.remove();
  inst.onCommit?.();
}

function openFloatingLanguagePicker(anchorEl, initialValStr = '', { onChange = null, onCommit = null } = {}) {
  closeFloatingLanguagePicker();

  const dbLangs = collectCatalogFilterPools(catalogMovies).languages;
  const pplLangs = collectPeoplePools(adminAllPeoplePool).languages;
  const selected = splitLanguageTokens(initialValStr);
  const selectedLower = new Set(selected.map((s) => s.toLowerCase()));
  let allOptions = mergeUniqueStrings(selected, dbLangs, pplLangs, EDITOR_COMMON_LANGUAGES);

  const menu = document.createElement('div');
  menu.className = 'floating-lang-picker';
  menu.setAttribute('role', 'dialog');
  menu.setAttribute('aria-label', 'Select Languages');

  const searchInput = document.createElement('input');
  searchInput.type = 'text';
  searchInput.className = 'admin-input';
  searchInput.placeholder = 'Search or add custom language...';

  const listWrap = document.createElement('div');
  listWrap.className = 'floating-lang-picker__list';

  const customRow = document.createElement('div');
  customRow.className = 'inline-custom-input-wrap';
  customRow.style.marginTop = '0';
  const customInput = document.createElement('input');
  customInput.type = 'text';
  customInput.className = 'admin-input';
  customInput.placeholder = '+ Custom language name...';
  const customBtn = document.createElement('button');
  customBtn.type = 'button';
  customBtn.className = 'inline-custom-add-btn';
  customBtn.textContent = '+ Add Custom';
  customRow.append(customInput, customBtn);

  const foot = document.createElement('div');
  foot.className = 'floating-lang-picker__foot';
  const clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.className = 'btn btn--glass btn--xs';
  clearBtn.textContent = 'Clear';
  const doneBtn = document.createElement('button');
  doneBtn.type = 'button';
  doneBtn.className = 'btn btn--primary btn--xs';
  doneBtn.textContent = 'Done';
  foot.append(clearBtn, doneBtn);

  const emitChange = () => {
    const valStr = allOptions
      .filter((opt) => selectedLower.has(opt.toLowerCase()))
      .concat(selected.filter((s) => !allOptions.some((o) => o.toLowerCase() === s.toLowerCase())))
      .filter((v, i, arr) => arr.findIndex((x) => x.toLowerCase() === v.toLowerCase()) === i)
      .join(', ');
    onChange?.(valStr);
  };

  const renderOptions = (q = '') => {
    const filter = String(q || '').trim().toLowerCase();
    listWrap.innerHTML = '';
    const filtered = filter ? allOptions.filter((o) => o.toLowerCase().includes(filter)) : allOptions;
    if (!filtered.length) {
      const empty = document.createElement('span');
      empty.style.cssText = 'font-size:0.75rem; color:var(--text-muted); padding:4px;';
      empty.textContent = 'No preset match — add custom below';
      listWrap.appendChild(empty);
      return;
    }
    filtered.forEach((lang) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      const isOn = selectedLower.has(lang.toLowerCase());
      chip.className = `floating-lang-picker__chip${isOn ? ' is-selected' : ''}`;
      chip.textContent = isOn ? `✓ ${lang}` : lang;
      chip.addEventListener('click', (e) => {
        e.stopPropagation();
        const key = lang.toLowerCase();
        if (selectedLower.has(key)) selectedLower.delete(key);
        else selectedLower.add(key);
        renderOptions(searchInput.value);
        emitChange();
      });
      listWrap.appendChild(chip);
    });
  };

  const addCustomLang = () => {
    const val = (customInput.value || searchInput.value || '').trim();
    if (!val) return;
    allOptions = mergeUniqueStrings(allOptions, [val]);
    selectedLower.add(val.toLowerCase());
    customInput.value = '';
    renderOptions(searchInput.value);
    emitChange();
  };

  customBtn.addEventListener('click', (e) => { e.stopPropagation(); addCustomLang(); });
  customInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); addCustomLang(); }
  });
  searchInput.addEventListener('input', () => renderOptions(searchInput.value));
  clearBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    selectedLower.clear();
    renderOptions(searchInput.value);
    emitChange();
  });
  doneBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    closeFloatingLanguagePicker();
  });

  menu.append(searchInput, listWrap, customRow, foot);
  document.body.appendChild(menu);

  const rect = anchorEl.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const menuW = Math.min(310, vw - 16);
  const menuH = Math.min(340, vh - 16);
  menu.style.left = `${Math.round(Math.min(Math.max(8, rect.left), Math.max(8, vw - menuW - 8)))}px`;
  menu.style.top = `${Math.round(rect.bottom + menuH > vh - 8 ? Math.max(8, rect.top - menuH - 6) : rect.bottom + 6)}px`;

  renderOptions('');

  const langOpenedAt = Date.now();
  menu.addEventListener('pointerdown', (e) => e.stopPropagation());
  menu.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
  const onDocPointer = (e) => {
    if (Date.now() - langOpenedAt < 180) return;
    if (!menu.contains(e.target) && e.target !== anchorEl && !anchorEl.contains(e.target)) {
      closeFloatingLanguagePicker();
    }
  };
  const onEsc = (e) => {
    if (e.key === 'Escape') closeFloatingLanguagePicker();
  };
  document.addEventListener('pointerdown', onDocPointer, true);
  document.addEventListener('keydown', onEsc);
  activeFloatingLangPicker = { menu, onDocPointer, onEsc, onCommit };
  requestAnimationFrame(() => searchInput.focus({ preventScroll: true }));
}

// ─── Click-to-Edit Controller for Inline Text Fields ─────────────────────────
function initInlineEditing() {
  document.addEventListener('click', (e) => {
    const editable = e.target.closest('.skeleton-editable');
    if (!editable || !currentEditingMovie) return;
    if (editable.classList.contains('is-editing')) return;

    const field = editable.dataset.field;
    if (!field) return;

    if (field === 'language') {
      e.preventDefault();
      e.stopPropagation();
      openFloatingLanguagePicker(editable, currentEditingMovie.language || '', {
        onChange: (valStr) => {
          currentEditingMovie.language = valStr;
          const span = getValSpan(editable);
          if (span) {
            if (valStr && valStr.trim()) {
              span.textContent = valStr;
              span.classList.remove('skeleton-ghost-text');
            } else {
              span.textContent = 'Click to set language';
              span.classList.add('skeleton-ghost-text');
            }
          }
        },
        onCommit: () => {
          renderVisualEditorCanvas();
        },
      });
      return;
    }

    if (field === 'country') {
      e.preventDefault();
      e.stopPropagation();
      openFloatingCountryPicker(editable, currentEditingMovie.country || '', {
        multi: true,
        onChange: (valStr) => {
          currentEditingMovie.country = valStr;
          const span = getValSpan(editable);
          const display = formatCountryWithFlags(valStr) || valStr;
          if (span) {
            if (display && display.trim()) {
              span.textContent = display;
              span.classList.remove('skeleton-ghost-text');
            } else {
              span.textContent = 'Click to set country';
              span.classList.add('skeleton-ghost-text');
            }
          }
        },
        onCommit: () => {
          renderVisualEditorCanvas();
        },
      });
      return;
    }

    const isMultiline = editable.dataset.multiline === 'true';
    const currentVal = currentEditingMovie[field] || '';

    editable.classList.add('is-editing');
    editable.classList.remove('is-invalid-field');
    const input = isMultiline ? document.createElement('textarea') : document.createElement('input');
    input.className = 'skeleton-inline-input';
    if (!isMultiline) input.type = field === 'year' ? 'number' : 'text';
    input.value = currentVal;

    editable.innerHTML = '';
    editable.appendChild(input);
    input.focus();
    if (typeof input.select === 'function') input.select();

    const commit = () => {
      let val = input.value.trim();
      if (field === 'year') {
        val = val ? Number(val) : null;
      }
      currentEditingMovie[field] = val;
      editable.classList.remove('is-editing');
      editable.classList.remove('is-invalid-field');
      editable.innerHTML = '';
      const span = document.createElement('span');
      span.className = 'editable-val';
      editable.appendChild(span);
      renderVisualEditorCanvas();
    };

    input.addEventListener('blur', commit, { once: true });
    input.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && (!isMultiline || ev.ctrlKey)) {
        ev.preventDefault();
        input.blur();
      } else if (ev.key === 'Escape') {
        editable.classList.remove('is-editing');
        editable.classList.remove('is-invalid-field');
        editable.innerHTML = '';
        const span = document.createElement('span');
        span.className = 'editable-val';
        editable.appendChild(span);
        renderVisualEditorCanvas();
      }
    });
  });
}

// ─── Image & Media URL Modal Controller ──────────────────────────────────────
let activeUrlCallback = null;
let activeUrlDismissCallback = null;

function openUrlModal(title, description, initialUrl, onSave, isBackdrop = false) {
  const dialog = $('editor-url-modal');
  if (!dialog) return;

  $('url-modal-title').textContent = title;
  $('url-modal-desc').textContent = description;
  const input = $('editor-url-input');
  input.value = initialUrl || '';

  const previewBox = $('url-modal-preview');
  const previewImg = $('url-modal-preview-img');
  const flipBtn = $('url-modal-flip-btn');
  const dragHint = $('url-modal-drag-hint');
  const focalSection = $('url-modal-focal-section');
  const focalSlider = $('editor-backdrop-focal-slider');
  const focalVal = $('url-modal-focal-val');
  const optBtn = $('url-modal-optimize-btn');
  const optInfo = $('url-modal-opt-info');
  const isImageModal = isBackdrop || !String(title || '').toLowerCase().includes('trailer');

  if (optBtn) {
    optBtn.hidden = !isImageModal;
  }
  if (optInfo) {
    optInfo.style.display = 'none';
  }

  if (focalSection) {
    focalSection.style.display = isBackdrop ? 'block' : 'none';
  }
  if (previewBox) {
    previewBox.classList.toggle('is-backdrop-preview', Boolean(isBackdrop));
  }
  if (flipBtn) {
    flipBtn.hidden = !isBackdrop;
  }
  if (dragHint) {
    dragHint.hidden = !isBackdrop;
  }

  const initialBackdropPos = (isBackdrop && currentEditingMovie?.backdropPosition)
    ? currentEditingMovie.backdropPosition
    : 'center 20%';
  const initialBackdropFlip = isBackdrop ? Boolean(currentEditingMovie?.backdropFlip) : false;

  // Parse vertical position (e.g. "center 20%" or "center 50%" or "20%")
  let currentPosPercent = 20;
  if (isBackdrop) {
    const match = String(initialBackdropPos).match(/(\d+(?:\.\d+)?)%/);
    if (match) currentPosPercent = Math.max(0, Math.min(100, Math.round(parseFloat(match[1]))));
  }

  if (focalSlider) focalSlider.value = currentPosPercent;
  if (focalVal) {
    focalVal.textContent = currentPosPercent === 20 ? '20% (Default)' : `${currentPosPercent}%`;
  }

  const applyFlipPreview = (flipped) => {
    const nextFlipped = Boolean(flipped);
    if (flipBtn) {
      flipBtn.classList.toggle('is-active', nextFlipped);
      flipBtn.setAttribute('aria-pressed', nextFlipped ? 'true' : 'false');
    }
    if (previewImg) {
      previewImg.style.transform = (isBackdrop && nextFlipped) ? 'scaleX(-1)' : '';
    }
    if (isBackdrop) {
      const editorBackdrop = $('editor-backdrop-img');
      if (editorBackdrop) editorBackdrop.style.transform = nextFlipped ? 'scaleX(-1)' : '';
      if (currentEditingMovie) currentEditingMovie.backdropFlip = nextFlipped;
    }
  };

  applyFlipPreview(initialBackdropFlip);

  if (flipBtn) {
    flipBtn.onpointerdown = (e) => e.stopPropagation();
    flipBtn.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const currentlyFlipped = flipBtn.getAttribute('aria-pressed') === 'true';
      applyFlipPreview(!currentlyFlipped);
    };
  }

  const updateFocalPreview = (rawVal) => {
    const val = Math.max(0, Math.min(100, Math.round(Number(rawVal) || 0)));
    const pos = `center ${val}%`;
    if (focalSlider) focalSlider.value = val;
    if (focalVal) focalVal.textContent = val === 20 ? '20% (Default)' : `${val}%`;
    if (previewImg) previewImg.style.objectPosition = pos;
    const editorBackdrop = $('editor-backdrop-img');
    if (editorBackdrop) editorBackdrop.style.objectPosition = pos;
    if (currentEditingMovie) currentEditingMovie.backdropPosition = pos;
  };

  if (focalSlider) {
    focalSlider.oninput = (e) => {
      updateFocalPreview(e.target.value);
    };
  }

  // Direct mouse & touch drag-to-reposition inside Hero Backdrop preview
  if (previewBox) {
    let isDraggingFocal = false;
    let dragStartY = 0;
    let dragStartPercent = currentPosPercent;

    previewBox.onpointerdown = (e) => {
      if (!isBackdrop || e.button > 0 || (e.target instanceof Element && e.target.closest('#url-modal-flip-btn'))) return;
      isDraggingFocal = true;
      dragStartY = e.clientY;
      dragStartPercent = parseInt(focalSlider?.value ?? currentPosPercent, 10) || 0;
      previewBox.classList.add('is-dragging');
      if (typeof previewBox.setPointerCapture === 'function') {
        try { previewBox.setPointerCapture(e.pointerId); } catch {}
      }
      e.preventDefault();
    };

    previewBox.onpointermove = (e) => {
      if (!isDraggingFocal || !isBackdrop) return;
      const deltaY = e.clientY - dragStartY;
      const boxHeight = previewBox.clientHeight || 168;
      // Dragging image DOWN reveals top (lower %), dragging UP reveals bottom (higher %)
      const nextPercent = dragStartPercent - (deltaY / boxHeight) * 100;
      updateFocalPreview(nextPercent);
    };

    const endFocalDrag = (e) => {
      if (!isDraggingFocal) return;
      isDraggingFocal = false;
      previewBox.classList.remove('is-dragging');
      if (e && typeof previewBox.releasePointerCapture === 'function') {
        try { previewBox.releasePointerCapture(e.pointerId); } catch {}
      }
    };

    previewBox.onpointerup = endFocalDrag;
    previewBox.onpointercancel = endFocalDrag;
  }

  const updatePreview = () => {
    const url = input.value.trim();
    if (isImageModal && optBtn) {
      syncWebpButtonStatus(optBtn, url, {
        doneText: '✓ WebP Optimized',
        pendingText: '⚡ Optimize & Re-host',
      });
    }
    if (url && (url.startsWith('http') || url.startsWith('data:') || url.startsWith('/'))) {
      previewImg.src = url;
      if (isBackdrop) {
        previewImg.style.objectPosition = `center ${focalSlider ? focalSlider.value : 20}%`;
        previewImg.style.transform = (flipBtn?.getAttribute('aria-pressed') === 'true') ? 'scaleX(-1)' : '';
      } else {
        previewImg.style.objectPosition = 'center center';
        previewImg.style.transform = '';
      }
      previewBox.hidden = false;
    } else {
      previewBox.hidden = true;
    }
  };

  updatePreview();
  input.oninput = updatePreview;
  activeUrlCallback = onSave;
  activeUrlDismissCallback = () => {
    if (isBackdrop && currentEditingMovie) {
      currentEditingMovie.backdropPosition = initialBackdropPos;
      currentEditingMovie.backdropFlip = initialBackdropFlip;
      const editorBackdrop = $('editor-backdrop-img');
      if (editorBackdrop) {
        editorBackdrop.style.objectPosition = initialBackdropPos;
        editorBackdrop.style.transform = initialBackdropFlip ? 'scaleX(-1)' : '';
      }
    }
  };

  dialog.showModal();
}

function initUrlModal() {
  const dialog = $('editor-url-modal');
  if (!dialog) return;

  const dismissUrlModal = () => {
    if (activeUrlDismissCallback) {
      activeUrlDismissCallback();
      activeUrlDismissCallback = null;
    }
    if (dialog.open) dialog.close();
  };

  $('url-modal-close')?.addEventListener('click', dismissUrlModal);
  $('url-modal-cancel')?.addEventListener('click', dismissUrlModal);
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    dismissUrlModal();
  });
  bindDialogBackdropClose(dialog, dismissUrlModal);

  $('url-modal-save')?.addEventListener('click', () => {
    const url = $('editor-url-input')?.value.trim() || '';
    const focalSlider = $('editor-backdrop-focal-slider');
    const focalPos = focalSlider ? `center ${focalSlider.value}%` : 'center 20%';
    const isFlipped = $('url-modal-flip-btn')?.getAttribute('aria-pressed') === 'true';
    activeUrlDismissCallback = null;
    if (activeUrlCallback) activeUrlCallback(url, focalPos, isFlipped);
    dialog.close();
  });

  // Phase 10: Optimize to WebP & Re-host Action
  $('url-modal-optimize-btn')?.addEventListener('click', async () => {
    const input = $('editor-url-input');
    const url = input?.value.trim();
    if (!url) {
      showToast('Please enter an image URL to optimize.', true);
      return;
    }
    const btn = $('url-modal-optimize-btn');
    const originalText = btn.textContent;
    btn.disabled = true;
    btn.textContent = '⏳ Optimizing...';
    const optInfo = $('url-modal-opt-info');
    if (optInfo) optInfo.style.display = 'none';

    try {
      const modalTitle = $('url-modal-title')?.textContent || '';
      let type = 'general';
      if (modalTitle.toLowerCase().includes('backdrop')) type = 'backdrop';
      else if (modalTitle.toLowerCase().includes('poster')) type = 'poster';
      else if (modalTitle.toLowerCase().includes('person') || modalTitle.toLowerCase().includes('cast')) type = 'person';

      const res = await adminFetch('/api/v1/images/optimize-rehost', {
        method: 'POST',
        body: JSON.stringify({ url, type }),
      });

      if (res.optimizedUrl) {
        input.value = res.optimizedUrl;
        const previewImg = $('url-modal-preview-img');
        if (previewImg) previewImg.src = res.optimizedUrl;
        const previewBox = $('url-modal-preview');
        if (previewBox) previewBox.hidden = false;
        if (optInfo) {
          optInfo.textContent = `⚡ Optimized to WebP! Saved ${res.savingsPercent}% (${Math.round((res.sizeBytes || 0)/1024)} KB on ${res.storage.toUpperCase()})`;
          optInfo.style.display = 'block';
        }
        showToast(`Image optimized to WebP (${res.savingsPercent}% smaller)!`);
      }
    } catch (err) {
      showToast(`Optimization failed: ${err.message}`, true);
    } finally {
      btn.disabled = false;
      syncWebpButtonStatus(btn, input?.value.trim() || '', {
        doneText: '✓ WebP Optimized',
        pendingText: '⚡ Optimize & Re-host',
      });
    }
  });

  const handleBackdropModal = () => {
    if (!currentEditingMovie) return;
    $('editor-backdrop-zone')?.classList.remove('is-invalid-field');
    $('editor-backdrop-hint')?.classList.remove('is-invalid-field');
    openUrlModal(
      'Set Hero Backdrop Image URL',
      'Paste a 16:9 backdrop URL or drag inside the preview below to set the Spotlight focal position:',
      currentEditingMovie.backdropUrl,
      async (url, focalPos, isFlipped) => {
        currentEditingMovie.backdropUrl = url;
        if (focalPos) currentEditingMovie.backdropPosition = focalPos;
        currentEditingMovie.backdropFlip = Boolean(isFlipped);
        renderVisualEditorCanvas();

        // Persist immediately if editing an existing catalog item so refresh keeps it
        if (editingId) {
          try {
            const res = await adminFetch(`/api/v1/movies/${encodeURIComponent(editingId)}`, {
              method: 'PUT',
              body: JSON.stringify({
                backdropUrl: url,
                backdropPosition: currentEditingMovie.backdropPosition || 'center 20%',
                backdropFlip: Boolean(currentEditingMovie.backdropFlip),
              }),
            });
            if (res?.data) {
              const idx = catalogMovies.findIndex((m) => m._id === res.data._id || m.slug === res.data.slug);
              if (idx !== -1) catalogMovies[idx] = res.data;
            }
            showToast('Hero backdrop settings saved!');
          } catch (err) {
            showToast(`Preview updated (Publish to save: ${err.message})`, true);
          }
        }
      },
      true
    );
  };

  // Wire Hero Backdrop Zone and Hint
  $('editor-backdrop-zone')?.addEventListener('click', handleBackdropModal);
  $('editor-backdrop-hint')?.addEventListener('click', (e) => {
    e.stopPropagation();
    handleBackdropModal();
  });
  $('editor-backdrop-img')?.addEventListener('click', (e) => {
    e.stopPropagation();
    handleBackdropModal();
  });

  // Wire Poster Zone
  $('editor-poster-zone')?.addEventListener('click', () => {
    if (!currentEditingMovie) return;
    $('editor-poster-zone')?.classList.remove('is-invalid-field');
    openUrlModal(
      'Set Movie Poster URL',
      'Paste a standard 2:3 vertical movie poster URL (e.g. IMDb or CDN):',
      currentEditingMovie.posterNormal,
      (url) => {
        currentEditingMovie.posterNormal = url;
        if (!currentEditingMovie.posterLow) currentEditingMovie.posterLow = url;
        $('editor-poster-zone')?.classList.remove('is-invalid-field');
        renderVisualEditorCanvas();
      }
    );
  });

  // Wire Trailer Button
  $('editor-config-trailer-btn')?.addEventListener('click', () => {
    if (!currentEditingMovie) return;
    openUrlModal(
      'Set Official Trailer Video URL',
      'Paste a YouTube or video embed trailer URL:',
      currentEditingMovie.trailerUrl,
      (url) => {
        currentEditingMovie.trailerUrl = url;
        renderVisualEditorCanvas();
      }
    );
  });
}

// ─── Stream & Multi-Server Modal Controller ──────────────────────────────────
let streamModalDraftReencoded = false;
let streamModalDraftTechTags = [];

function syncStreamModalSourceLabels() {
  const sourceSel = $('editor-stream-source');
  if (!sourceSel) return;
  const currentVal = sourceSel.value;

  sourceSel.innerHTML = '<option value="">Select Source...</option>';
  VIDEO_SOURCES.forEach((src) => {
    const opt = document.createElement('option');
    opt.value = src;
    if (streamModalDraftReencoded) {
      const transformed = transformVideoSourceForReencode(src, true);
      const displayTarget = transformed.note
        ? `${transformed.effectiveSource} (${transformed.note})`
        : transformed.effectiveSource;
      opt.textContent = displayTarget === src ? src : `${src} → ${displayTarget}`;
    } else {
      opt.textContent = src;
    }
    sourceSel.appendChild(opt);
  });

  if (currentVal && VIDEO_SOURCES.includes(currentVal)) {
    sourceSel.value = currentVal;
  } else {
    sourceSel.value = '';
  }
  sourceSel._glassSync?.();
}

function syncStreamModalPreview() {
  const previewEl = $('editor-stream-preview-badge');
  const toggleBtn = $('editor-reencoded-toggle');
  if (toggleBtn) {
    toggleBtn.classList.toggle('is-on', streamModalDraftReencoded);
    toggleBtn.setAttribute('aria-pressed', String(streamModalDraftReencoded));
    toggleBtn.textContent = streamModalDraftReencoded ? 'Re-encoded: ON' : 'Original Source';
  }
  if (!previewEl) return;

  const resVal = $('editor-stream-resolution')?.value || '';
  const srcVal = $('editor-stream-source')?.value || '';
  const meta = computeStreamQualityInfo({
    resolution: resVal,
    videoSource: srcVal,
    isReencoded: streamModalDraftReencoded,
    techTags: streamModalDraftTechTags,
  });

  if (meta.isConfigured) {
    previewEl.textContent = meta.previewBadge;
    previewEl.classList.remove('badge--quality-unset');
  } else if (resVal || srcVal) {
    previewEl.textContent = `${resVal || 'Select Resolution'} • ${srcVal ? transformVideoSourceForReencode(srcVal, streamModalDraftReencoded).effectiveSource : 'Select Source'}`;
    previewEl.classList.add('badge--quality-unset');
  } else {
    previewEl.textContent = 'Select Resolution & Source';
    previewEl.classList.add('badge--quality-unset');
  }
}

function renderModalTechTags() {
  const wrap = $('editor-tech-tags-wrap');
  if (!wrap) return;
  wrap.innerHTML = '';
  const activeLower = new Set(streamModalDraftTechTags.map((t) => t.toLowerCase()));
  VIDEO_TECH_TAGS.forEach((tag) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    const isOn = activeLower.has(tag.toLowerCase());
    btn.className = `taxonomy-chip-btn${isOn ? ' is-active' : ''}`;
    btn.textContent = tag;
    btn.setAttribute('aria-pressed', String(isOn));
    btn.addEventListener('click', () => {
      const idx = streamModalDraftTechTags.findIndex((t) => t.toLowerCase() === tag.toLowerCase());
      if (idx >= 0) streamModalDraftTechTags.splice(idx, 1);
      else streamModalDraftTechTags.push(tag);
      renderModalTechTags();
      syncStreamModalPreview();
    });
    wrap.appendChild(btn);
  });
}

function clearStreamModalInvalidMarks() {
  [$('editor-stream-url'), $('editor-stream-resolution'), $('editor-stream-source')].forEach((el) => {
    el?.classList.remove('is-invalid-field');
    el?.closest('.glass-select')?.classList.remove('is-invalid-field');
  });
}

function highlightMissingStreamModalFields(errors) {
  clearStreamModalInvalidMarks();
  let firstTarget = null;
  const markInvalid = (el) => {
    if (!el) return;
    el.classList.add('is-invalid-field');
    const glassWrap = el.closest('.glass-select');
    if (glassWrap) glassWrap.classList.add('is-invalid-field');
    const focusTarget = glassWrap?.querySelector('.glass-select__trigger') || el;
    if (!firstTarget) firstTarget = focusTarget;
  };
  if (errors.hlsUrl) markInvalid($('editor-stream-url'));
  if (errors.resolution) markInvalid($('editor-stream-resolution'));
  if (errors.videoSource) markInvalid($('editor-stream-source'));
  if (firstTarget) firstTarget.focus?.();
}

function openEditorStreamModal({ highlightMissing = false } = {}) {
  const dialog = $('editor-stream-modal');
  if (!dialog || !currentEditingMovie) return;
  $('editor-config-stream-btn')?.classList.remove('is-invalid-field');

  const isSeries = currentEditingMovie.contentType === 'series';
  const streamUrlInput = $('editor-stream-url');
  const resSelect = $('editor-stream-resolution');
  const srcSelect = $('editor-stream-source');

  if (streamUrlInput) {
    streamUrlInput.value = currentEditingMovie.hlsUrl || '';
    streamUrlInput.required = !isSeries;
  }
  if ($('editor-stream-url-req')) $('editor-stream-url-req').hidden = isSeries;
  if ($('editor-stream-url-optional')) $('editor-stream-url-optional').hidden = !isSeries;
  if ($('editor-stream-series-note')) $('editor-stream-series-note').hidden = !isSeries;

  if (resSelect) {
    resSelect.innerHTML = '<option value="">Select Resolution...</option>';
    VIDEO_RESOLUTIONS.forEach((res) => {
      const opt = document.createElement('option');
      opt.value = res;
      opt.textContent = res;
      resSelect.appendChild(opt);
    });
    resSelect.value = VIDEO_RESOLUTIONS.includes(currentEditingMovie.resolution) ? currentEditingMovie.resolution : '';
    resSelect._glassSync?.();
  }

  streamModalDraftReencoded = Boolean(currentEditingMovie.isReencoded);
  streamModalDraftTechTags = Array.isArray(currentEditingMovie.techTags) ? [...currentEditingMovie.techTags] : [];

  syncStreamModalSourceLabels();
  if (srcSelect) {
    srcSelect.value = VIDEO_SOURCES.includes(currentEditingMovie.videoSource) ? currentEditingMovie.videoSource : '';
    srcSelect._glassSync?.();
  }

  renderModalTechTags();
  syncStreamModalPreview();
  clearStreamModalInvalidMarks();

  renderModalServers();
  renderModalSubtitles();
  enhanceAllGlassSelects(dialog);
  if (!dialog.open) dialog.showModal();

  if (highlightMissing) {
    const check = validateMovieStreamSelection({
      hlsUrl: streamUrlInput?.value || '',
      resolution: resSelect?.value || '',
      videoSource: srcSelect?.value || '',
      contentType: currentEditingMovie.contentType || 'movie',
    });
    if (!check.valid) highlightMissingStreamModalFields(check.errors);
  }
}

function initStreamModal() {
  const dialog = $('editor-stream-modal');
  if (!dialog) return;

  $('editor-config-stream-btn')?.addEventListener('click', () => openEditorStreamModal());

  $('stream-modal-close')?.addEventListener('click', () => dialog.close());
  bindDialogBackdropClose(dialog, () => dialog.close());

  $('editor-stream-url')?.addEventListener('input', () => {
    $('editor-stream-url')?.classList.remove('is-invalid-field');
  });

  $('editor-stream-resolution')?.addEventListener('change', () => {
    $('editor-stream-resolution')?.classList.remove('is-invalid-field');
    $('editor-stream-resolution')?.closest('.glass-select')?.classList.remove('is-invalid-field');
    syncStreamModalPreview();
  });

  $('editor-stream-source')?.addEventListener('change', () => {
    $('editor-stream-source')?.classList.remove('is-invalid-field');
    $('editor-stream-source')?.closest('.glass-select')?.classList.remove('is-invalid-field');
    syncStreamModalPreview();
  });

  $('editor-reencoded-toggle')?.addEventListener('click', () => {
    streamModalDraftReencoded = !streamModalDraftReencoded;
    syncStreamModalSourceLabels();
    syncStreamModalPreview();
  });

  // Servers repeater inside modal
  $('editor-add-server-btn')?.addEventListener('click', () => {
    if (!currentEditingMovie) return;
    currentEditingMovie.servers.push({ name: `Server ${currentEditingMovie.servers.length + 1}`, url: '', type: 'hls' });
    renderModalServers();
  });

  // Subtitles repeater inside modal
  $('editor-add-sub-btn')?.addEventListener('click', () => {
    if (!currentEditingMovie) return;
    currentEditingMovie.subtitles.push({ lang: 'en', label: 'English', url: '' });
    renderModalSubtitles();
  });

  $('stream-modal-save')?.addEventListener('click', () => {
    if (!currentEditingMovie) return;
    const hlsUrl = ($('editor-stream-url')?.value || '').trim();
    const resolution = ($('editor-stream-resolution')?.value || '').trim();
    const videoSource = ($('editor-stream-source')?.value || '').trim();

    const check = validateMovieStreamSelection({
      hlsUrl,
      resolution,
      videoSource,
      contentType: currentEditingMovie.contentType || 'movie',
    });
    if (!check.valid) {
      highlightMissingStreamModalFields(check.errors);
      showToast(`Please select ${check.missing.join(' & ')} before applying.`, true);
      return;
    }

    const meta = computeStreamQualityInfo({
      resolution,
      videoSource,
      isReencoded: streamModalDraftReencoded,
      techTags: streamModalDraftTechTags,
    });

    currentEditingMovie.hlsUrl = hlsUrl;
    currentEditingMovie.resolution = resolution;
    currentEditingMovie.videoSource = videoSource;
    currentEditingMovie.isReencoded = streamModalDraftReencoded;
    currentEditingMovie.effectiveSource = meta.effectiveSource;
    currentEditingMovie.techTags = [...meta.techTags];
    currentEditingMovie.quality = meta.cardBadge;

    $('editor-config-stream-btn')?.classList.remove('is-invalid-field');
    $('editor-badge-quality')?.classList.remove('is-invalid-field');
    clearStreamModalInvalidMarks();
    dialog.close();
    renderVisualEditorCanvas();
    showToast(`Stream configured (${meta.heroBadge}).`);
  });
}

function renderModalServers() {
  const list = $('editor-servers-list');
  if (!list || !currentEditingMovie) return;
  list.innerHTML = '';

  currentEditingMovie.servers.forEach((s, idx) => {
    list.appendChild(createServerRowElement(s, {
      onRemove: () => {
        currentEditingMovie.servers.splice(idx, 1);
        renderModalServers();
      },
    }));
  });
  enhanceAllGlassSelects(list);
}

function renderModalSubtitles() {
  const list = $('editor-subtitles-list');
  if (!list || !currentEditingMovie) return;
  list.innerHTML = '';

  currentEditingMovie.subtitles.forEach((sub, idx) => {
    list.appendChild(createSubtitleRowElement(sub, {
      onRemove: () => {
        currentEditingMovie.subtitles.splice(idx, 1);
        renderModalSubtitles();
      },
    }));
  });
  enhanceAllGlassSelects(list);
}

// ─── Visual Editor Topbar & Metadata Auto-Fetch Controller ───────────────────
function initVisualEditorTopbar() {
  // Close / Cancel
  $('editor-close-btn')?.addEventListener('click', () => closeVisualEditor(true));

  // Topbar Selects
  $('editor-content-type')?.addEventListener('change', (e) => {
    if (!currentEditingMovie) return;
    currentEditingMovie.contentType = e.target.value;
    renderVisualEditorCanvas();
  });

  // Hero Spotlight Toggle Switch
  $('editor-is-featured')?.addEventListener('change', (e) => {
    if (!currentEditingMovie) return;
    currentEditingMovie.isFeatured = Boolean(e.target.checked);
    renderVisualEditorCanvas();
  });

  // Add TV Series Season Card
  $('editor-add-season-btn')?.addEventListener('click', () => addSeasonGroup());

  // Add Download Link
  $('editor-add-download-btn')?.addEventListener('click', () => {
    if (!currentEditingMovie) return;
    addDownloadRow(currentEditingMovie.downloads, renderEditorDownloads);
  });

  // Auto-Fetch Handler
  const doAutoFetch = async (query) => {
    if (!query) {
      showToast('Enter IMDb ID (tt...) or movie title first.', true);
      return;
    }

    const fetchBtn = $('editor-auto-fetch-btn');
    if (fetchBtn) fetchBtn.disabled = true;

    try {
      showToast(`Fetching metadata for "${query}"...`);
      const res = await fetch(`${API_BASE}/api/v1/movies/lookup/${encodeURIComponent(query)}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || `Lookup failed (${res.status})`);

      const meta = json.data;
      const lookupMeta = json.meta || {};
      if (!currentEditingMovie) currentEditingMovie = getDefaultMoviePayload();

      const keepOrClear = (incoming, prev) => (incoming && String(incoming).trim())
        ? String(incoming).trim()
        : (editingId ? (prev || '') : '');

      currentEditingMovie.title = meta.title || currentEditingMovie.title;
      currentEditingMovie.imdbId = meta.imdbId || currentEditingMovie.imdbId;
      currentEditingMovie.year = meta.year ? Number(meta.year) : (editingId ? currentEditingMovie.year : null);
      currentEditingMovie.rating = keepOrClear(meta.rating, currentEditingMovie.rating);
      currentEditingMovie.duration = keepOrClear(meta.duration, currentEditingMovie.duration);
      currentEditingMovie.synopsis = keepOrClear(meta.synopsis, currentEditingMovie.synopsis);
      currentEditingMovie.director = keepOrClear(meta.director, currentEditingMovie.director);
      currentEditingMovie.country = keepOrClear(meta.country, currentEditingMovie.country);
      currentEditingMovie.language = keepOrClear(meta.language, currentEditingMovie.language);
      currentEditingMovie.originalTitle = meta.originalTitle || currentEditingMovie.originalTitle;
      currentEditingMovie.releaseDate = meta.releaseDate || currentEditingMovie.releaseDate;
      currentEditingMovie.certification = keepOrClear(meta.certification, currentEditingMovie.certification);
      currentEditingMovie.imdbVotes = keepOrClear(meta.imdbVotes, currentEditingMovie.imdbVotes);
      if (meta.trailerUrl) currentEditingMovie.trailerUrl = meta.trailerUrl;
      if (meta.backdropUrl) currentEditingMovie.backdropUrl = meta.backdropUrl;
      if (meta.posterNormal) {
        currentEditingMovie.posterNormal = meta.posterNormal;
        currentEditingMovie.posterLow = meta.posterLow || meta.posterNormal;
      }
      if (Array.isArray(meta.genres) && meta.genres.length) {
        currentEditingMovie.genres = meta.genres;
      }
      if (Array.isArray(meta.cast) && meta.cast.length) {
        currentEditingMovie.cast = meta.cast;
      }
      if (Array.isArray(meta.writers) && meta.writers.length) {
        currentEditingMovie.writers = meta.writers;
      }
      if (Array.isArray(meta.producers) && meta.producers.length) {
        currentEditingMovie.producers = meta.producers;
      }
      if (Array.isArray(meta.keywords) && meta.keywords.length) {
        currentEditingMovie.keywords = meta.keywords;
      }
      if (Array.isArray(meta.similarTitles) && meta.similarTitles.length) {
        currentEditingMovie.similarTitles = meta.similarTitles;
      }
      if (Array.isArray(meta.formatMedium) && meta.formatMedium.length) {
        currentEditingMovie.formatMedium = meta.formatMedium;
      }
      if (meta.filmIndustry) {
        currentEditingMovie.filmIndustry = meta.filmIndustry;
      }
      if (meta.audienceRating) {
        currentEditingMovie.audienceRating = normalizeAudienceRatingValue(meta.audienceRating);
      }
      if (Array.isArray(meta.productionScale) && meta.productionScale.length) {
        currentEditingMovie.productionScale = meta.productionScale;
      }
      if (Array.isArray(meta.subGenres) && meta.subGenres.length) {
        currentEditingMovie.subGenres = meta.subGenres;
      }

      // Leave Resolution & Source explicitly unset for admin verification; only default section & contentType
      if (!currentEditingMovie.section) currentEditingMovie.section = 'trending';
      if (meta.contentType) {
        currentEditingMovie.contentType = meta.contentType;
      } else if (!currentEditingMovie.contentType) {
        currentEditingMovie.contentType = (meta.type === 'series') ? 'series' : 'movie';
      }

      renderVisualEditorCanvas();
      if (lookupMeta.limitedFallback || lookupMeta.warning) {
        showToast(lookupMeta.warning || 'Limited data fetched — add TMDB_API_KEY / OMDB_API_KEY in .env for full metadata', true);
      } else {
        showToast(`✨ Auto-populated "${meta.title}" live!`);
      }
    } catch (err) {
      showToast(err.message, true);
    } finally {
      if (fetchBtn) fetchBtn.disabled = false;
    }
  };

  $('editor-auto-fetch-btn')?.addEventListener('click', () => {
    const q = $('editor-lookup-input')?.value.trim();
    doAutoFetch(q);
  });

  $('editor-lookup-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      doAutoFetch(e.target.value.trim());
    }
  });

  // Save / Publish to Catalog
  $('editor-save-btn')?.addEventListener('click', async () => {
    if (!currentEditingMovie) return;

    // Remove any previous invalid field indicators
    document.querySelectorAll('.is-invalid-field').forEach((el) => {
      el.classList.remove('is-invalid-field');
    });

    const title = (currentEditingMovie.title || '').trim();
    const hlsUrl = (currentEditingMovie.hlsUrl || '').trim();
    const posterNormal = (currentEditingMovie.posterNormal || '').trim();
    const contentType = (currentEditingMovie.contentType || '').trim();
    const resolution = (currentEditingMovie.resolution || '').trim();
    const videoSource = (currentEditingMovie.videoSource || '').trim();
    const isReencoded = Boolean(currentEditingMovie.isReencoded);
    const techTags = Array.isArray(currentEditingMovie.techTags) ? currentEditingMovie.techTags : [];
    const streamMeta = computeStreamQualityInfo({
      resolution,
      videoSource,
      isReencoded,
      techTags,
      quality: currentEditingMovie.quality || '',
    });
    const quality = streamMeta.isConfigured ? streamMeta.cardBadge : (currentEditingMovie.quality || '').trim();
    const section = (currentEditingMovie.section || 'trending').trim();

    const missingFields = [];
    let firstInvalidEl = null;

    if (!title) {
      missingFields.push('Title');
      const el = $('editor-title');
      if (el) {
        el.classList.add('is-invalid-field');
        if (!firstInvalidEl) firstInvalidEl = el;
      }
    }

    if (!posterNormal) {
      missingFields.push('Poster URL');
      const el = $('editor-poster-zone');
      if (el) {
        el.classList.add('is-invalid-field');
        if (!firstInvalidEl) firstInvalidEl = el;
      }
    }

    if (!contentType) {
      missingFields.push('Content Type');
      const el = $('editor-badge-content-type');
      if (el) {
        el.classList.add('is-invalid-field');
        if (!firstInvalidEl) firstInvalidEl = el;
      }
    }

    const cleanEpisodes = collectCleanEpisodes(currentEditingMovie.episodes);
    const streamCheck = validateMovieStreamSelection({
      hlsUrl,
      resolution,
      videoSource,
      contentType: contentType || 'movie',
      episodes: cleanEpisodes,
      requireEpisodesForSeries: contentType === 'series',
    });
    if (!streamCheck.valid) {
      missingFields.push(...streamCheck.missing);
      const modalInvalid = Boolean(streamCheck.errors.hlsUrl || streamCheck.errors.resolution || streamCheck.errors.videoSource);
      if (modalInvalid) {
        const btn = $('editor-config-stream-btn');
        const badgeEl = $('editor-badge-quality');
        if (btn) {
          btn.classList.add('is-invalid-field');
          if (!firstInvalidEl) firstInvalidEl = btn;
        }
        if (badgeEl) badgeEl.classList.add('is-invalid-field');
      }
      if (streamCheck.errors.episodes) {
        const epPanel = $('editor-episodes-panel');
        if (epPanel) {
          epPanel.classList.add('is-invalid-field');
          if (!firstInvalidEl) firstInvalidEl = epPanel;
        }
        document.querySelectorAll('#editor-episodes-list .ep-url').forEach((inp) => {
          if (!inp.value.trim()) inp.classList.add('is-invalid-field');
        });
      }
    }

    if (missingFields.length > 0) {
      const needsModal = Boolean(streamCheck.errors.hlsUrl || streamCheck.errors.resolution || streamCheck.errors.videoSource);
      const needsEp = Boolean(streamCheck.errors.episodes);
      if (!title || !posterNormal || !contentType) {
        showToast(`Please fill required fields: ${missingFields.join(', ')}`, true);
        firstInvalidEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else if (needsModal) {
        showToast(`Please select ${streamCheck.missing.join(' & ')} in Configure Video Stream & Sources.`, true);
        openEditorStreamModal({ highlightMissing: true });
      } else if (needsEp) {
        showToast(streamCheck.errors.episodes, true);
        $('editor-episodes-panel')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        showToast(`Please fill required fields: ${missingFields.join(', ')}`, true);
        firstInvalidEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return;
    }

    const cleanDownloads = collectDownloads(currentEditingMovie.downloads);
    const cleanServers = collectCleanServers(currentEditingMovie.servers);
    const cleanSubtitles = collectCleanSubtitles(currentEditingMovie.subtitles);

    const payload = {
      ...currentEditingMovie,
      title,
      hlsUrl,
      posterNormal,
      contentType,
      resolution,
      videoSource,
      effectiveSource: streamMeta.effectiveSource,
      isReencoded,
      techTags,
      quality,
      section,
      isFeatured: Boolean(currentEditingMovie.isFeatured),
      downloads: cleanDownloads,
      episodes: cleanEpisodes,
      servers: cleanServers,
      subtitles: cleanSubtitles,
    };

    // Strip _id when creating new entry so backend creates a clean ID
    if (!editingId) {
      delete payload._id;
    }

    try {
      const savedRes = editingId
        ? await adminFetch(`/api/v1/movies/${encodeURIComponent(editingId)}`, {
            method: 'PUT',
            body: JSON.stringify(payload),
          })
        : await adminFetch('/api/v1/movies', {
            method: 'POST',
            body: JSON.stringify(payload),
          });
      showToast(editingId ? `Updated "${title}" in catalog` : `Published "${title}" to catalog!`);

      const savedDoc = savedRes?.data || null;
      const syncedId = String(savedDoc?._id || editingId || payload._id || payload.id || savedDoc?.slug || '').trim();
      if (syncedId) {
        await syncMovieFeaturedToManualIds(syncedId, Boolean(payload.isFeatured));
      }

      closeVisualEditor();
      await loadCatalog();
      await loadAnalytics();
      await refreshAdminAllPeoplePool();
      if (!hpHasUnsaved) await loadHomePageConfigAdmin();
    } catch (err) {
      showToast(err.message, true);
    }
  });
}

// ─── Protected API Request Helper ────────────────────────────────────────────
async function adminFetch(url, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  const endpoint = url.startsWith('http') ? url : `${API_BASE}${url}`;
  const res = await fetch(endpoint, { ...options, headers, credentials: 'include' });
  const json = await res.json().catch(() => ({}));

  if (res.status === 401) {
    handleUnauthorizedSession(json.error || 'Authentication required. Please sign in.');
    throw new Error(json.error || 'Unauthorized');
  }

  if (!res.ok) {
    throw new Error(json.error || `Request failed (${res.status})`);
  }
  return json;
}

// ─── Catalog Load & Table Rendering ──────────────────────────────────────────
function buildActionBtn(label, className, onClick) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `row-btn ${className}`;
  btn.textContent = label;
  btn.addEventListener('click', onClick);
  return btn;
}

function countActiveAdminFilters() {
  let count = 0;
  if (adminFilters.genre && adminFilters.genre !== 'all') count++;
  if (adminFilters.formatMedium) count++;
  if (adminFilters.filmIndustry) count++;
  if (adminFilters.audienceRating) count++;
  if (adminFilters.productionScale) count++;
  if (adminFilters.subGenre) count++;
  if (adminFilters.language) count++;
  if (adminFilters.releaseYear) count++;
  if (adminFilters.resolution) count++;
  if (adminFilters.videoSource) count++;
  return count;
}

function updateAdminFiltersUI() {
  const count = countActiveAdminFilters();
  const badge = $('admin-filters-badge');
  const btn = $('admin-filters-btn');
  if (badge) {
    badge.textContent = String(count);
    badge.hidden = count === 0;
  }
  btn?.classList.toggle('has-active', count > 0);
}

function populateAdminFilterSelects(movies = catalogMovies) {
  const pools = collectCatalogFilterPools(movies || []);
  populateSelectWithOptions($('admin-filter-genre'), pools.genres, 'All Genres', undefined, { defaultValue: 'all' });
  populateSelectWithOptions($('admin-filter-format'), pools.formatMediums, 'All Formats');
  populateSelectWithOptions($('admin-filter-industry'), pools.filmIndustries, 'All Industries');
  populateSelectWithOptions($('admin-filter-rating'), pools.audienceRatings, 'All Ratings');
  populateSelectWithOptions($('admin-filter-scale'), pools.productionScales, 'All Scales');
  populateSelectWithOptions($('admin-filter-subgenre'), pools.subGenres, 'All Micro-Tags');
  populateSelectWithOptions($('admin-filter-year'), pools.years, 'All Years');
  populateSelectWithOptions($('admin-filter-language'), pools.languages, 'All Languages');
  populateSelectWithOptions($('admin-filter-resolution'), pools.resolutions, 'All Resolutions');
  populateSelectWithOptions($('admin-filter-source'), pools.videoSources, 'All Sources');
  updateAdminFiltersUI();
}

function closeAdminFiltersPopover() {
  const popover = $('admin-filters-popover');
  const btn = $('admin-filters-btn');
  if (popover) popover.hidden = true;
  if (btn) btn.setAttribute('aria-expanded', 'false');
}

function initAdminFiltersPopover() {
  const btn = $('admin-filters-btn');
  const popover = $('admin-filters-popover');
  if (!btn || !popover || btn.dataset.filtersInit) return;
  btn.dataset.filtersInit = '1';

  populateAdminFilterSelects();

  let openedAt = 0;
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const willOpen = popover.hidden;
    popover.hidden = !willOpen;
    if (willOpen) openedAt = Date.now();
    btn.setAttribute('aria-expanded', String(willOpen));
  });

  popover.addEventListener('pointerdown', (e) => e.stopPropagation());
  popover.addEventListener('click', (e) => e.stopPropagation());

  const bindings = [
    ['admin-filter-genre', 'genre'],
    ['admin-filter-format', 'formatMedium'],
    ['admin-filter-industry', 'filmIndustry'],
    ['admin-filter-rating', 'audienceRating'],
    ['admin-filter-scale', 'productionScale'],
    ['admin-filter-subgenre', 'subGenre'],
    ['admin-filter-language', 'language'],
    ['admin-filter-year', 'releaseYear'],
    ['admin-filter-resolution', 'resolution'],
    ['admin-filter-source', 'videoSource']
  ];

  bindings.forEach(([id, key]) => {
    $(id)?.addEventListener('change', (e) => {
      adminFilters[key] = e.target.value || (key === 'genre' ? 'all' : '');
      updateAdminFiltersUI();
      renderCatalogTable();
    });
  });

  $('admin-filters-clear-btn')?.addEventListener('click', () => {
    adminFilters.genre = 'all';
    adminFilters.formatMedium = '';
    adminFilters.filmIndustry = '';
    adminFilters.audienceRating = '';
    adminFilters.productionScale = '';
    adminFilters.subGenre = '';
    adminFilters.language = '';
    adminFilters.releaseYear = '';
    adminFilters.resolution = '';
    adminFilters.videoSource = '';
    if ($('admin-filter-genre')) $('admin-filter-genre').value = 'all';
    ['admin-filter-format', 'admin-filter-industry', 'admin-filter-rating', 'admin-filter-scale', 'admin-filter-subgenre', 'admin-filter-language', 'admin-filter-year', 'admin-filter-resolution', 'admin-filter-source']
      .forEach((id) => {
        const el = $(id);
        if (el) { el.value = ''; el._glassSync?.(); }
      });
    updateAdminFiltersUI();
    renderCatalogTable();
  });

  document.addEventListener('pointerdown', (e) => {
    if (popover.hidden || Date.now() - openedAt < 180) return;
    if (!e.target.closest('#admin-filters-wrap') && !e.target.closest('.glass-select__menu')) {
      closeAdminFiltersPopover();
    }
  }, true);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !popover.hidden) {
      closeAdminFiltersPopover();
    }
  });
}

function renderCatalogTable() {
  const tbody = $('catalog-table-body');
  const countBadge = $('catalog-count-badge');
  const filterQuery = ($('table-filter-input')?.value || '').trim().toLowerCase();

  const filtered = catalogMovies.filter((m) => {
    if (!matchesTaxonomyFilters(m, adminFilters)) return false;
    if (!filterQuery) return true;
    return (
      (m.title || '').toLowerCase().includes(filterQuery) ||
      (m.imdbId || '').toLowerCase().includes(filterQuery) ||
      (m.filmIndustry || '').toLowerCase().includes(filterQuery) ||
      (m.genres || []).some((g) => g.toLowerCase().includes(filterQuery)) ||
      (m.subGenres || []).some((s) => s.toLowerCase().includes(filterQuery))
    );
  });

  if (countBadge) {
    const isFiltering = Boolean(filterQuery) || countActiveAdminFilters() > 0;
    countBadge.textContent = isFiltering
      ? `${filtered.length}/${catalogMovies.length}`
      : String(catalogMovies.length);
  }
  if (!tbody) return;

  if (!filtered.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 5;
    td.className = 'table-empty-cell';
    td.textContent = catalogMovies.length
      ? 'No matching movies found for your filter.'
      : 'Catalog is empty. Click "+ Import to Movie Catalog" above to add releases.';
    tr.appendChild(td);
    atomicSwapChildren(tbody, [tr]);
    return;
  }

  const fragment = document.createDocumentFragment();

  filtered.forEach((movie) => {
    const tr = document.createElement('tr');
    const id = movie._id || movie.slug;

    // Movie cell
    const movieTd = document.createElement('td');
    const cellWrap = document.createElement('div');
    cellWrap.className = 'table-movie-cell';

    const img = document.createElement('img');
    img.className = 'table-thumb';
    img.src = movie.posterLow || movie.posterNormal || '';
    img.alt = `${movie.title} poster`;
    img.loading = 'lazy';

    const textWrap = document.createElement('div');
    const titleDiv = document.createElement('div');
    titleDiv.className = 'table-movie-title';
    titleDiv.textContent = movie.title;

    if (isMovieHeroActiveForConfig(movie)) {
      const heroTag = document.createElement('span');
      heroTag.className = 'pill-tag pill-tag--hero';
      heroTag.textContent = 'HERO';
      titleDiv.appendChild(heroTag);
    }

    const subDiv = document.createElement('div');
    subDiv.className = 'table-movie-sub';
    subDiv.textContent = [movie.year, movie.duration, movie.imdbId].filter(Boolean).join(' • ');

    textWrap.append(titleDiv, subDiv);
    cellWrap.append(img, textWrap);
    movieTd.appendChild(cellWrap);

    // Type & Plays cell
    const secTd = document.createElement('td');
    const secTag = document.createElement('span');
    secTag.className = 'pill-tag';
    const typeText = movie.contentType === 'series' ? 'TV SERIES' : 'MOVIE';
    const playsText = `${Number(movie.views || 0)} plays`;
    secTag.textContent = movie.isTmdbTrending
      ? `${typeText} • ${playsText} • 🔥 #${movie.tmdbTrendingRank}`
      : `${typeText} • ${playsText}`;
    secTd.appendChild(secTag);

    // Quality cell
    const qualTd = document.createElement('td');
    const qualTag = document.createElement('span');
    qualTag.className = 'pill-tag';
    qualTag.textContent = computeStreamQualityInfo(movie).cardBadge || movie.quality || 'HD';
    qualTd.appendChild(qualTag);

    // Rating cell
    const rateTd = document.createElement('td');
    rateTd.textContent = `★ ${movie.rating || 'NR'}`;

    // Actions cell
    const actTd = document.createElement('td');
    actTd.className = 'col-actions';
    const actWrap = document.createElement('div');
    actWrap.className = 'table-actions';

    const isHeroActive = isMovieHeroActiveForConfig(movie);
    const heroBtn = buildActionBtn(
      isHeroActive ? 'Hero Active' : 'Set as Hero',
      `row-btn--hero ${isHeroActive ? 'is-active' : ''}`,
      () => setMovieAsHero(id, movie.title, !isHeroActive)
    );
    heroBtn.title = 'Toggle Hero Spotlight & sync with Manual Spotlights list';

    // Open Visual WYSIWYG Skeleton Editor on Edit click
    const editBtn = buildActionBtn('Edit', '', () => openVisualEditor(movie));
    const delBtn = buildActionBtn('Delete', 'row-btn--delete', () => deleteMovie(id, movie.title));

    actWrap.append(heroBtn, editBtn, delBtn);
    actTd.appendChild(actWrap);

    tr.append(movieTd, secTd, qualTd, rateTd, actTd);
    fragment.appendChild(tr);
  });

  atomicSwapChildren(tbody, fragment);
}

async function loadCatalog() {
  try {
    const res = await fetch(`${API_BASE}/api/v1/movies`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const json = await res.json();
    catalogMovies = Array.isArray(json.data) ? json.data : [];

    const storageEngine = json.storage || (res.headers.get('x-storage-engine') || 'unknown');
    if (storageEngine.includes('mongo')) {
      setStorageStatus('mongodb', `MongoDB (${catalogMovies.length} movies)`);
    } else {
      setStorageStatus('json', `JSON Store (${catalogMovies.length} movies)`);
    }

    populateAdminFilterSelects(catalogMovies);
    renderCatalogTable();
    refreshAdminAllPeoplePool();
    if (isAdminAuthenticated) {
      loadAnalytics();
      if (!restoreAdminRouteFromUrl._done) {
        restoreAdminRouteFromUrl();
      }
    }
  } catch (err) {
    setStorageStatus('offline', 'API Offline');
    showToast(`Could not load catalog: ${err.message}`, true);
  }
}

function restoreAdminRouteFromUrl() {
  restoreAdminRouteFromUrl._done = true;
  const params = new URLSearchParams(window.location.search);
  const editId = params.get('edit');
  const tab = params.get('tab');

  if (editId === 'new') {
    openVisualEditor(null, true);
    return;
  }
  if (editId) {
    const matched = catalogMovies.find((m) => m._id === editId || m.slug === editId);
    if (matched) {
      openVisualEditor(matched, true);
      return;
    }
  }
  if (tab === 'people') {
    $('tab-people-btn')?.click();
  }
}

async function syncPeopleTabCount() {
  try {
    const res = await fetch(`${API_BASE}/api/v1/people?limit=1000`);
    if (!res.ok) return;
    const json = await res.json();
    const count = Number.isFinite(json?.count)
      ? json.count
      : (Array.isArray(json?.data) ? json.data.length : 0);
    const tabBadge = $('people-tab-count');
    const secBadge = $('people-count-badge');
    if (tabBadge) tabBadge.textContent = String(count);
    if (secBadge) secBadge.textContent = String(count);
  } catch {}
}

// ─── E1: Platform Telemetry Analytics ───────────────────────────────────────
async function loadAnalytics() {
  if (!isAdminAuthenticated) return;
  try {
    const res = await adminFetch('/api/v1/movies/stats/summary');
    if (!res) return;
    const elTotal = $('stat-total-titles');
    const elSplit = $('stat-content-split');
    const elViews = $('stat-total-views');
    const elTop   = $('stat-top-title');

    if (elTotal) elTotal.textContent = String(res.totalTitles || 0);
    if (elSplit) elSplit.textContent = `${res.moviesCount || 0}M / ${res.seriesCount || 0}S`;
    if (elViews) elViews.textContent = Number(res.totalViews || 0).toLocaleString();
    if (elTop) elTop.textContent = res.topTitle || 'N/A';

    if (Number.isFinite(res.totalPeople)) {
      const tabBadge = $('people-tab-count');
      const secBadge = $('people-count-badge');
      if (tabBadge) tabBadge.textContent = String(res.totalPeople);
      if (secBadge) secBadge.textContent = String(res.totalPeople);
    } else {
      syncPeopleTabCount();
    }
  } catch (err) {
    console.debug('[Admin] Analytics fetch deferred:', err.message);
    syncPeopleTabCount();
  }
}

// ─── Hero Spotlight <-> Manual IDs Bidirectional Sync ────────────────────────
function getMovieIdentityKeys(movie) {
  if (!movie) return [];
  return [movie._id, movie.id, movie.slug]
    .map((v) => String(v || '').trim())
    .filter(Boolean);
}

function isMovieHeroActiveForConfig(movie) {
  if (!movie) return false;
  const hs = normalizeHeroSpotlightConfig(hpConfig?.heroSpotlight);
  if (hs.mode !== 'manual') return false;
  const manualSet = new Set(hs.manualIds.map((x) => String(x).trim()));
  return getMovieIdentityKeys(movie).some((k) => manualSet.has(k));
}

async function syncMovieFeaturedToManualIds(movieId, isFeatured, movieTitle = '') {
  const targetId = String(movieId || '').trim();
  if (!targetId) return { mode: hpConfig?.heroSpotlight?.mode || 'automatic', count: 0, maxItems: 5 };

  const matchedMovie = catalogMovies.find((m) => getMovieIdentityKeys(m).includes(targetId));
  const matchKeys = matchedMovie ? new Set(getMovieIdentityKeys(matchedMovie)) : new Set([targetId]);
  const canonicalId = String(matchedMovie?._id || matchedMovie?.id || matchedMovie?.slug || targetId).trim();

  hpConfig.heroSpotlight = normalizeHeroSpotlightConfig(hpConfig.heroSpotlight);
  const wasManual = hpConfig.heroSpotlight.mode === 'manual';

  if (isFeatured) {
    if (!wasManual) {
      hpConfig.heroSpotlight.mode = 'manual';
      hpConfig.heroSpotlight.manualIds = [canonicalId];
    } else {
      const filteredIds = hpConfig.heroSpotlight.manualIds.filter((existingId) => !matchKeys.has(String(existingId).trim()));
      const limit = hpConfig.heroSpotlight.maxItems || 5;
      hpConfig.heroSpotlight.manualIds = [...filteredIds, canonicalId].slice(0, limit);
    }
  } else {
    hpConfig.heroSpotlight.manualIds = hpConfig.heroSpotlight.manualIds.filter(
      (existingId) => !matchKeys.has(String(existingId).trim())
    );
    if (hpConfig.heroSpotlight.manualIds.length === 0) {
      hpConfig.heroSpotlight.mode = 'automatic';
    }
  }

  try {
    const payload = normalizeHomePageConfig(hpConfig);
    const res = await adminFetch('/api/v1/homepage-config', {
      method: 'PUT',
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    if (res?.data && !hpHasUnsaved) {
      hpConfig = normalizeHomePageConfig(res.data);
    }
    renderHpVisibilityControls();
  } catch (err) {
    console.warn('[Admin] Sync manualIds skipped:', err.message);
  }
  return {
    mode: hpConfig.heroSpotlight.mode,
    count: hpConfig.heroSpotlight.manualIds.length,
    maxItems: hpConfig.heroSpotlight.maxItems,
    title: movieTitle || matchedMovie?.title || '',
  };
}

// ─── Direct Catalog Actions ──────────────────────────────────────────────────
async function setMovieAsHero(id, title, nextFeatured = true) {
  try {
    hpConfig.heroSpotlight = normalizeHeroSpotlightConfig(hpConfig.heroSpotlight);
    const curHs = hpConfig.heroSpotlight;
    const isAlreadyInManual = getMovieIdentityKeys(
      catalogMovies.find((m) => getMovieIdentityKeys(m).includes(String(id)))
    ).some((k) => curHs.manualIds.includes(k));

    if (nextFeatured && curHs.mode === 'manual' && !isAlreadyInManual && curHs.manualIds.length >= curHs.maxItems) {
      showToast(`Manual Hero queue is full (${curHs.maxItems}/${curHs.maxItems}). Unset one or raise Max Spotlight Count.`, true);
      return;
    }

    const switchingFromNonManual = Boolean(nextFeatured) && curHs.mode !== 'manual';
    await adminFetch(`/api/v1/movies/${encodeURIComponent(id)}`, {
      method: 'PUT',
      credentials: 'include',
      body: JSON.stringify({
        isFeatured: Boolean(nextFeatured),
        isHero: Boolean(nextFeatured),
        resetOthersHero: switchingFromNonManual,
      }),
    });
    const syncState = await syncMovieFeaturedToManualIds(id, Boolean(nextFeatured), title);
    showToast(
      nextFeatured
        ? `"${title}" added to Hero Spotlight (${Math.min(syncState.count, syncState.maxItems)}/${syncState.maxItems} slides • Manual Hero active)`
        : syncState.count === 0
          ? `"${title}" removed from Hero Spotlight — switched back to Automatic (Latest Uploads)`
          : `"${title}" removed from Hero Spotlight (${syncState.count} remaining)`
    );
    await loadCatalog();
  } catch (err) {
    showToast(err.message, true);
  }
}

async function deleteMovie(id, title) {
  const confirmed = await confirmAction('Delete Movie', `Remove "${title}" from the Cinehub catalog?`);
  if (!confirmed) return;

  try {
    await adminFetch(`/api/v1/movies/${encodeURIComponent(id)}`, { method: 'DELETE' });
    showToast(`Deleted "${title}"`);
    await loadCatalog();
  } catch (err) {
    showToast(err.message, true);
  }
}

async function clearAllMovies() {
  const confirmed = await confirmAction(
    'Clear All Movies',
    'This will remove every movie currently in the database / JSON store so you can add from scratch. Continue?'
  );
  if (!confirmed) return;

  try {
    await adminFetch('/api/v1/movies', { method: 'DELETE' });
    showToast('All movies cleared.');
    await loadCatalog();
  } catch (err) {
    showToast(err.message, true);
  }
}

// ─── PHASE 10: Home Page Visual Skeleton Builder + People Manager ───────────
let adminPeopleList = [];
let currentEditingPerson = null;
let hpConfig = cloneDefaultHomePageConfig();
let hpHasUnsaved = false;
let activeHpPopover = null;
let hpPopoverGlobalsBound = false;

function closeHpPopover() {
  if (!activeHpPopover) return;
  const inst = activeHpPopover;
  activeHpPopover = null;
  inst.menu.remove();
}

let hpPopoverLastWidth = typeof window !== 'undefined' ? window.innerWidth : 0;
let hpPopoverOpenedAt = 0;

function positionHpSearchPopover(inst) {
  if (!inst || !inst.menu || !inst.anchor) return;
  const { anchor, menu, listEl } = inst;
  const vv = window.visualViewport;
  const vh = vv ? vv.height : (window.innerHeight || document.documentElement.clientHeight);
  const vw = window.innerWidth || document.documentElement.clientWidth;
  const isMobile = vw <= 768;

  menu.classList.toggle('is-mobile-sheet', isMobile);
  menu.style.zIndex = '2147483647';

  if (isMobile) {
    const availH = Math.max(180, Math.min(Math.round(vh * 0.7), Math.round(vh - 20)));
    menu.style.left = '12px';
    menu.style.right = '12px';
    menu.style.width = 'auto';
    menu.style.minWidth = '0';
    menu.style.maxWidth = 'none';
    menu.style.maxHeight = `${availH}px`;
    menu.style.top = `${Math.max(10, Math.round((vv?.offsetTop || 0) + 12))}px`;
    if (listEl) listEl.style.maxHeight = `${Math.max(96, availH - 108)}px`;
    return;
  }

  const rect = anchor.getBoundingClientRect();
  const menuW = Math.min(Math.max(rect.width, 250), Math.min(340, vw - 16));
  menu.style.right = '';
  menu.style.width = '';
  menu.style.minWidth = `${menuW}px`;
  menu.style.maxWidth = `${menuW}px`;
  menu.style.maxHeight = '320px';
  const maxH = 300;
  const spaceBelow = vh - rect.bottom - 10;
  const openUpward = spaceBelow < 210 && rect.top > spaceBelow;
  if (listEl) listEl.style.maxHeight = '200px';
  const renderedH = Math.min(menu.offsetHeight || maxH, maxH);
  menu.style.top = `${Math.round(openUpward ? Math.max(8, rect.top - renderedH - 6) : Math.min(vh - renderedH - 8, rect.bottom + 6))}px`;
  menu.style.left = `${Math.round(Math.min(Math.max(8, rect.left), Math.max(8, vw - menuW - 8)))}px`;
}

function bindHpPopoverGlobals() {
  if (hpPopoverGlobalsBound) return;
  hpPopoverGlobalsBound = true;
  document.addEventListener('pointerdown', (e) => {
    if (!activeHpPopover) return;
    if (Date.now() - hpPopoverOpenedAt < 180) return;
    const t = e.target;
    if (t instanceof Element && (activeHpPopover.menu.contains(t) || activeHpPopover.anchor?.contains(t))) {
      return;
    }
    closeHpPopover();
  }, true);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && activeHpPopover) {
      e.preventDefault();
      e.stopPropagation();
      closeHpPopover();
    }
  });
  window.addEventListener('resize', () => {
    const nextW = window.innerWidth || 0;
    const focusInside = Boolean(activeHpPopover && document.activeElement && activeHpPopover.menu.contains(document.activeElement));
    const widthChanged = Math.abs(nextW - hpPopoverLastWidth) >= 4;
    hpPopoverLastWidth = nextW;
    if (!activeHpPopover) return;
    // Mobile virtual keyboards fire height-only resize; reposition without closing!
    if (focusInside || !widthChanged) {
      positionHpSearchPopover(activeHpPopover);
      return;
    }
    closeHpPopover();
  }, { passive: true });
  window.visualViewport?.addEventListener('resize', () => {
    if (activeHpPopover) positionHpSearchPopover(activeHpPopover);
  }, { passive: true });
}

function openHpSearchPopover(
  anchorEl,
  {
    searchPlaceholder = 'Search...',
    items = [],
    multi = false,
    selectedSet = new Set(),
    maxSelect = Infinity,
    onSelect = null,
    onToggle = null,
    allowCustom = false,
    onCreateCustom = null,
    emptyText = 'No options found',
  } = {}
) {
  if (!anchorEl) return;
  bindHpPopoverGlobals();
  if (activeHpPopover && activeHpPopover.anchor === anchorEl) {
    closeHpPopover();
    return;
  }
  closeHpPopover();

  const menu = document.createElement('div');
  menu.className = 'country-picker__menu glass-select__menu glass-dropdown hp-search-popover';
  menu.setAttribute('role', 'dialog');
  menu.addEventListener('pointerdown', (e) => e.stopPropagation());
  menu.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });

  const searchWrap = document.createElement('div');
  searchWrap.className = 'country-picker__search-wrap';
  const searchInput = document.createElement('input');
  searchInput.type = 'search';
  searchInput.className = 'country-picker__search';
  searchInput.placeholder = searchPlaceholder;
  searchWrap.appendChild(searchInput);

  const listEl = document.createElement('div');
  listEl.className = 'country-picker__list';

  menu.append(searchWrap, listEl);

  if (multi) {
    const footer = document.createElement('div');
    footer.className = 'country-picker__footer';
    const countSpan = document.createElement('span');
    countSpan.className = 'country-picker__empty';
    countSpan.style.padding = '0 4px';
    countSpan.textContent = `${selectedSet.size} / ${maxSelect} selected`;
    const doneBtn = document.createElement('button');
    doneBtn.type = 'button';
    doneBtn.className = 'country-picker__footer-btn country-picker__done';
    doneBtn.textContent = 'Done';
    doneBtn.addEventListener('click', closeHpPopover);
    footer.append(countSpan, doneBtn);
    menu.appendChild(footer);
    menu._countSpan = countSpan;
  }

  const renderOptions = (query = '') => {
    listEl.innerHTML = '';
    const trimmed = String(query || '').trim();
    const q = trimmed.toLowerCase();
    const filtered = items.filter((item) =>
      !q ||
      String(item.label).toLowerCase().includes(q) ||
      String(item.category || '').toLowerCase().includes(q)
    );

    if (allowCustom && trimmed && !items.some((item) => String(item.label).toLowerCase() === q)) {
      const customBtn = document.createElement('button');
      customBtn.type = 'button';
      customBtn.className = 'glass-select__option country-picker__option';
      const left = document.createElement('span');
      left.className = 'country-picker__option-text';
      left.textContent = `+ Add "${trimmed}"`;
      const cat = document.createElement('span');
      cat.className = 'hp-option-cat';
      cat.textContent = 'Custom';
      customBtn.append(left, cat);
      customBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (onCreateCustom) onCreateCustom(trimmed);
        closeHpPopover();
      });
      listEl.appendChild(customBtn);
    }

    if (!filtered.length && !(allowCustom && trimmed)) {
      const empty = document.createElement('div');
      empty.className = 'country-picker__empty';
      empty.textContent = emptyText;
      listEl.appendChild(empty);
      return;
    }

    filtered.forEach((item) => {
      const isChecked = selectedSet.has(String(item.value).toLowerCase());
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `glass-select__option country-picker__option${isChecked ? ' is-selected' : ''}`;

      const left = document.createElement('span');
      left.className = 'country-picker__option-text';
      if (multi) {
        const box = document.createElement('span');
        box.className = `hp-checkbox-box${isChecked ? ' is-checked' : ''}`;
        box.textContent = isChecked ? '✓' : '';
        left.appendChild(box);
      }
      const txt = document.createElement('span');
      txt.textContent = item.label;
      left.appendChild(txt);
      btn.appendChild(left);

      if (item.category) {
        const cat = document.createElement('span');
        cat.className = 'hp-option-cat';
        cat.textContent = item.category;
        btn.appendChild(cat);
      }

      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (multi) {
          const ok = onToggle ? onToggle(item, selectedSet) : true;
          if (ok !== false) {
            if (menu._countSpan) menu._countSpan.textContent = `${selectedSet.size} / ${maxSelect} selected`;
            renderOptions(searchInput.value);
          }
          searchInput.focus();
        } else {
          if (onSelect) onSelect(item);
          closeHpPopover();
        }
      });
      listEl.appendChild(btn);
    });
  };

  searchInput.addEventListener('input', () => renderOptions(searchInput.value));
  document.body.appendChild(menu);
  renderOptions('');

  hpPopoverOpenedAt = Date.now();
  hpPopoverLastWidth = window.innerWidth || 0;
  activeHpPopover = { anchor: anchorEl, menu, listEl };
  positionHpSearchPopover(activeHpPopover);
  requestAnimationFrame(() => searchInput.focus({ preventScroll: true }));
}

function getAllAvailableGenresList() {
  return collectCatalogFilterPools(catalogMovies).genres;
}

function markHpDirty(dirty = true) {
  hpHasUnsaved = dirty;
  const saveBtn = $('hp-save-btn');
  if (saveBtn) {
    saveBtn.textContent = dirty ? '● Save Home Page Layout' : 'Save Home Page Layout';
  }
}

function appendOffsetResetControl(containerEl, offsetObj, onReset) {
  const ox = Number(offsetObj?.offsetX) || 0;
  const oy = Number(offsetObj?.offsetY) || 0;
  if (ox !== 0 || oy !== 0) {
    containerEl.style.translate = `${Math.round(ox)}px ${Math.round(oy)}px`;
    const rstBtn = document.createElement('button');
    rstBtn.type = 'button';
    rstBtn.className = 'hp-offset-reset-btn';
    rstBtn.textContent = '↺';
    rstBtn.title = `Reset fine position (${ox > 0 ? '+' : ''}${ox}px, ${oy > 0 ? '+' : ''}${oy}px)`;
    rstBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      onReset();
    });
    containerEl.appendChild(rstBtn);
  } else {
    containerEl.style.translate = '';
  }
}

function wireArrayDragReorder(el, index, listRef, onReorder, opts = {}) {
  el.draggable = false;
  el.dataset.dragIdx = String(index);

  const axis = opts.axis || 'both'; // 'x' | 'y' | 'both'
  const bounds = opts.bounds || { x: 140, y: axis === 'x' ? 0 : 50 };
  const isItemObj = (entry) => entry && typeof entry === 'object';
  const getOffset = opts.getOffset || (() => {
    const entry = listRef[index];
    return isItemObj(entry) ? { offsetX: Number(entry.offsetX) || 0, offsetY: Number(entry.offsetY) || 0 } : { offsetX: 0, offsetY: 0 };
  });
  const setOffset = opts.setOffset || ((ox, oy) => {
    const entry = listRef[index];
    if (isItemObj(entry)) {
      entry.offsetX = ox;
      entry.offsetY = oy;
    }
  });

  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (e.target instanceof Element && e.target.closest('button, input, select, textarea, a')) return;

    const container = el.parentElement;
    if (!container) return;

    const startX = e.clientX;
    const startY = e.clientY;
    const initial = getOffset();
    let hasMoved = false;
    let swapTargetIdx = null;
    let hud = null;

    const siblingRects = Array.from(container.children)
      .filter((child) => child instanceof HTMLElement && child.dataset.dragIdx !== undefined)
      .map((child) => ({
        idx: parseInt(child.dataset.dragIdx, 10),
        node: child,
        rect: child.getBoundingClientRect(),
      }))
      .filter((s) => !Number.isNaN(s.idx) && s.idx !== index);

    const ensureHud = () => {
      if (hud) return hud;
      hud = document.createElement('div');
      hud.className = 'hp-offset-hud';
      document.body.appendChild(hud);
      return hud;
    };

    const computeNextOffsets = (ev) => {
      const dx = axis === 'y' ? 0 : ev.clientX - startX;
      const dy = axis === 'x' ? 0 : ev.clientY - startY;
      const nextOx = axis === 'y' ? 0 : Math.max(-bounds.x, Math.min(bounds.x, Math.round(initial.offsetX + dx)));
      const nextOy = axis === 'x' ? 0 : Math.max(-bounds.y, Math.min(bounds.y, Math.round(initial.offsetY + dy)));
      return { dx, dy, nextOx, nextOy };
    };

    const onMove = (ev) => {
      const rawDx = ev.clientX - startX;
      const rawDy = ev.clientY - startY;
      const primaryDist = axis === 'x' ? Math.abs(rawDx) : axis === 'y' ? Math.abs(rawDy) : Math.hypot(rawDx, rawDy);
      if (!hasMoved && primaryDist < 4) return;
      hasMoved = true;

      el.classList.add('is-precision-dragging');

      // Detect sibling slot swap along the locked axis unless Alt is held for pure micro-nudge
      let nextSwap = null;
      if (!ev.altKey && opts.allowReorder !== false) {
        for (const s of siblingRects) {
          const padX = Math.min(18, s.rect.width * 0.28);
          const padY = Math.min(12, s.rect.height * 0.25);
          const matchX = ev.clientX >= s.rect.left + padX && ev.clientX <= s.rect.right - padX;
          const matchY = ev.clientY >= s.rect.top + padY && ev.clientY <= s.rect.bottom - padY;
          if (axis === 'x' ? matchX : axis === 'y' ? matchY : (matchX && matchY)) {
            nextSwap = s.idx;
            break;
          }
        }
      }

      swapTargetIdx = nextSwap;
      siblingRects.forEach((s) => s.node.classList.toggle('is-drag-over', s.idx === swapTargetIdx));

      const { nextOx, nextOy } = computeNextOffsets(ev);
      el.style.translate = `${nextOx}px ${nextOy}px`;

      const h = ensureHud();
      h.style.left = `${Math.round(ev.clientX + 14)}px`;
      h.style.top = `${Math.round(ev.clientY - 26)}px`;
      if (swapTargetIdx !== null) {
        h.textContent = `⇄ Swap to Slot #${swapTargetIdx + 1}`;
      } else if (axis === 'x') {
        h.textContent = `Slide X: ${nextOx >= 0 ? '+' : ''}${nextOx}px`;
      } else if (axis === 'y') {
        h.textContent = `Slide Y: ${nextOy >= 0 ? '+' : ''}${nextOy}px`;
      } else {
        h.textContent = `X: ${nextOx >= 0 ? '+' : ''}${nextOx}px • Y: ${nextOy >= 0 ? '+' : ''}${nextOy}px`;
      }
    };

    const cleanup = (ev) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', cleanup);
      window.removeEventListener('pointercancel', cleanup);
      el.classList.remove('is-precision-dragging');
      siblingRects.forEach((s) => s.node.classList.remove('is-drag-over'));
      if (hud) {
        hud.remove();
        hud = null;
      }

      if (!hasMoved) return;

      const stopClick = (clk) => {
        clk.preventDefault();
        clk.stopPropagation();
        window.removeEventListener('click', stopClick, true);
      };
      window.addEventListener('click', stopClick, true);
      setTimeout(() => window.removeEventListener('click', stopClick, true), 80);

      if (swapTargetIdx !== null && swapTargetIdx !== index && swapTargetIdx >= 0 && swapTargetIdx < listRef.length) {
        const [moved] = listRef.splice(index, 1);
        if (isItemObj(moved)) {
          moved.offsetX = 0;
          moved.offsetY = 0;
        }
        listRef.splice(swapTargetIdx, 0, moved);
        markHpDirty(true);
        onReorder();
        return;
      }

      const { nextOx, nextOy } = computeNextOffsets(ev);
      setOffset(nextOx, nextOy);
      markHpDirty(true);
      onReorder();
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', cleanup);
    window.addEventListener('pointercancel', cleanup);
  });
}

function renderHpGenrePillsEditor() {
  const wrap = $('hp-genre-pills-list');
  if (!wrap) return;
  wrap.innerHTML = '';

  if (!hpConfig.genrePillOffsets || typeof hpConfig.genrePillOffsets !== 'object') {
    hpConfig.genrePillOffsets = {};
  }
  if (!Array.isArray(hpConfig.dismissedQuickFilters)) {
    hpConfig.dismissedQuickFilters = [];
  }

  // Built-in non-removable All pill + slot counter
  const fixedChip = document.createElement('div');
  fixedChip.className = 'hp-pill-chip hp-pill-chip--fixed';
  fixedChip.title = 'Built-in reset pill (always visible first)';
  fixedChip.innerHTML = '<span>All</span>';
  wrap.appendChild(fixedChip);

  hpConfig.genrePills.forEach((rawPill, idx) => {
    const pill = normalizeQuickFilterPill(rawPill);
    if (!pill) return;
    hpConfig.genrePills[idx] = pill;
    const pillKey = quickFilterPillKey(pill);

    const chip = document.createElement('div');
    chip.className = 'hp-pill-chip';

    const grip = document.createElement('span');
    grip.className = 'hp-drag-grip';
    grip.setAttribute('aria-hidden', 'true');
    grip.textContent = '⋮⋮';

    const catTag = document.createElement('span');
    catTag.className = 'hp-pill-cat-badge';
    catTag.textContent = QUICK_FILTER_CATEGORY_LABELS[pill.category] || 'Genre';

    const label = document.createElement('span');
    label.textContent = pill.label || pill.value;

    const rm = document.createElement('button');
    rm.type = 'button';
    rm.className = 'hp-pill-remove';
    rm.textContent = '✕';
    rm.title = `Remove ${pill.label} (prevents auto-fill re-adding it)`;
    rm.addEventListener('click', (e) => {
      e.stopPropagation();
      hpConfig.genrePills.splice(idx, 1);
      delete hpConfig.genrePillOffsets[pillKey];
      if (!hpConfig.dismissedQuickFilters.includes(pillKey)) {
        hpConfig.dismissedQuickFilters.push(pillKey);
      }
      markHpDirty(true);
      renderHpGenrePillsEditor();
    });

    chip.append(grip, catTag, label, rm);
    appendOffsetResetControl(chip, hpConfig.genrePillOffsets[pillKey], () => {
      delete hpConfig.genrePillOffsets[pillKey];
      markHpDirty(true);
      renderHpGenrePillsEditor();
    });
    wireArrayDragReorder(chip, idx, hpConfig.genrePills, renderHpGenrePillsEditor, {
      axis: 'x',
      getOffset: () => hpConfig.genrePillOffsets[pillKey] || { offsetX: 0, offsetY: 0 },
      setOffset: (ox) => {
        if (ox === 0) delete hpConfig.genrePillOffsets[pillKey];
        else hpConfig.genrePillOffsets[pillKey] = { offsetX: ox, offsetY: 0 };
      },
      bounds: { x: 100, y: 0 },
    });
    wrap.appendChild(chip);
  });

  const counter = document.createElement('span');
  counter.className = `hp-slot-counter${hpConfig.genrePills.length >= QUICK_FILTER_SLOT_LIMIT ? ' is-full' : ''}`;
  counter.textContent = `${hpConfig.genrePills.length}/${QUICK_FILTER_SLOT_LIMIT}`;
  counter.title = 'Quick-filter bar capacity (auto-fills up to 7)';
  wrap.appendChild(counter);

  const addBtn = document.createElement('button');
  addBtn.type = 'button';
  addBtn.className = 'hp-add-pill-btn';
  addBtn.textContent = '+ Add Filter';
  addBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const existingKeys = new Set(hpConfig.genrePills.map(quickFilterPillKey));
    const pools = collectCatalogFilterPools(catalogMovies);
    const poolByCat = {
      storyGenre: pools.genres,
      formatMedium: pools.formatMediums,
      filmIndustry: pools.filmIndustries,
      ageRating: pools.audienceRatings,
      productionScale: pools.productionScales,
      subGenre: pools.subGenres,
      language: pools.languages,
      releaseYear: pools.years,
      resolution: pools.resolutions,
      videoSource: pools.videoSources,
    };

    const choices = [];
    QUICK_FILTER_CATEGORIES.forEach((cat) => {
      (poolByCat[cat.key] || []).forEach((val) => {
        const key = `${cat.key}:${val.toLowerCase()}`;
        if (!existingKeys.has(key)) {
          choices.push({
            label: val,
            value: key,
            category: cat.label,
            pill: { category: cat.key, value: val, label: val },
          });
        }
      });
    });

    openHpSearchPopover(addBtn, {
      searchPlaceholder: 'Search published DB values across 8 categories...',
      items: choices,
      emptyText: catalogMovies.length ? 'No unused DB filter values found' : 'Publish titles first to populate DB filter options',
      onSelect: (item) => {
        if (hpConfig.genrePills.length >= QUICK_FILTER_SLOT_LIMIT) {
          showToast(`Quick-Filter bar is full (${QUICK_FILTER_SLOT_LIMIT}/${QUICK_FILTER_SLOT_LIMIT}). Remove a pill with ✕ first.`, true);
          return;
        }
        const newKey = quickFilterPillKey(item.pill);
        hpConfig.genrePills.push(item.pill);
        hpConfig.dismissedQuickFilters = hpConfig.dismissedQuickFilters.filter((k) => k !== newKey);
        markHpDirty(true);
        renderHpGenrePillsEditor();
      },
    });
  });
  wrap.appendChild(addBtn);
}

function renderHpPeoplePillsEditor() {
  const wrap = $('hp-people-pills-list');
  if (!wrap) return;
  wrap.innerHTML = '';

  if (!Array.isArray(hpConfig.dismissedPeopleFilters)) {
    hpConfig.dismissedPeopleFilters = [];
  }

  const fixedChip = document.createElement('div');
  fixedChip.className = 'hp-pill-chip hp-pill-chip--fixed';
  fixedChip.title = 'Built-in reset pill (always visible first)';
  fixedChip.innerHTML = '<span>All Stars</span>';
  wrap.appendChild(fixedChip);

  hpConfig.peoplePills.forEach((pill, idx) => {
    const chip = document.createElement('div');
    chip.className = 'hp-pill-chip';

    const grip = document.createElement('span');
    grip.className = 'hp-drag-grip';
    grip.setAttribute('aria-hidden', 'true');
    grip.textContent = '⋮⋮';

    const label = document.createElement('span');
    label.textContent = pill.label;

    const rm = document.createElement('button');
    rm.type = 'button';
    rm.className = 'hp-pill-remove';
    rm.textContent = '✕';
    rm.title = `Remove ${pill.label} (prevents auto-fill re-adding it)`;
    rm.addEventListener('click', (e) => {
      e.stopPropagation();
      hpConfig.peoplePills.splice(idx, 1);
      const fk = String(pill.filter || '').trim().toLowerCase();
      if (fk && !hpConfig.dismissedPeopleFilters.includes(fk)) {
        hpConfig.dismissedPeopleFilters.push(fk);
      }
      markHpDirty(true);
      renderHpPeoplePillsEditor();
    });

    chip.append(grip, label, rm);
    wireArrayDragReorder(chip, idx, hpConfig.peoplePills, renderHpPeoplePillsEditor, { axis: 'x', bounds: { x: 90, y: 0 } });
    wrap.appendChild(chip);
  });

  const counter = document.createElement('span');
  counter.className = `hp-slot-counter${hpConfig.peoplePills.length >= PEOPLE_FILTER_SLOT_LIMIT ? ' is-full' : ''}`;
  counter.textContent = `${hpConfig.peoplePills.length}/${PEOPLE_FILTER_SLOT_LIMIT}`;
  counter.title = 'People filter bar capacity (auto-fills up to 7)';
  wrap.appendChild(counter);

  const addBtn = document.createElement('button');
  addBtn.type = 'button';
  addBtn.className = 'hp-add-pill-btn';
  addBtn.textContent = '+ Add Filter';
  addBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const existing = new Set(hpConfig.peoplePills.map((p) => p.filter.toLowerCase()));
    const pplPools = collectPeoplePools(adminAllPeoplePool);
    const choices = [];
    pplPools.roles.forEach((r) => {
      if (!existing.has(r.filter.toLowerCase())) {
        choices.push({ label: r.label, value: r.filter, category: 'Role' });
      }
    });
    pplPools.industries.forEach((ind) => {
      const filt = `industry:${ind}`;
      if (!existing.has(filt.toLowerCase())) {
        choices.push({ label: ind, value: filt, category: 'Industry' });
      }
    });

    openHpSearchPopover(addBtn, {
      searchPlaceholder: 'Search DB role or industry...',
      items: choices,
      emptyText: adminAllPeoplePool.length ? 'No unused DB people filters available' : 'Publish titles with cast/directors first',
      onSelect: (item) => {
        if (hpConfig.peoplePills.length >= PEOPLE_FILTER_SLOT_LIMIT) {
          showToast(`People bar is full (${PEOPLE_FILTER_SLOT_LIMIT}/${PEOPLE_FILTER_SLOT_LIMIT}). Remove a filter with ✕ first.`, true);
          return;
        }
        hpConfig.peoplePills.push({ label: item.label, filter: item.value });
        const fk = item.value.toLowerCase();
        hpConfig.dismissedPeopleFilters = hpConfig.dismissedPeopleFilters.filter((k) => k !== fk);
        markHpDirty(true);
        renderHpPeoplePillsEditor();
      },
    });
  });
  wrap.appendChild(addBtn);
}

function createSkeletonPreviewStrip(row) {
  const strip = document.createElement('div');
  strip.className = 'hp-row-preview-strip';

  if (row.type === 'all' || row.key === 'all') {
    const gridSkel = document.createElement('div');
    gridSkel.className = 'hp-skel-all-grid';
    for (let r = 0; r < 2; r++) {
      const bar = document.createElement('div');
      bar.className = 'hp-skel-all-grid-row';
      for (let c = 0; c < 10; c++) {
        const mc = document.createElement('div');
        mc.className = 'hp-skel-card skeleton-shimmer';
        bar.appendChild(mc);
      }
      gridSkel.appendChild(bar);
    }
    strip.appendChild(gridSkel);
    return strip;
  }

  if (row.key === 'people') {
    for (let i = 0; i < 8; i++) {
      const p = document.createElement('div');
      p.className = 'hp-skel-person';
      p.innerHTML = '<div class="hp-skel-person-avatar skeleton-shimmer"></div><div class="hp-skel-person-line skeleton-shimmer"></div>';
      strip.appendChild(p);
    }
    return strip;
  }

  for (let i = 0; i < 8; i++) {
    const card = document.createElement('div');
    card.className = 'hp-skel-card skeleton-shimmer';
    strip.appendChild(card);
  }
  return strip;
}

let activeSocialModalContext = null;

function openSocialItemEditModal(item, { title = 'Configure Social Button', onSave = null } = {}) {
  const modal = $('social-item-edit-modal');
  if (!modal) return;

  const titleEl = $('social-item-modal-title');
  const labelInput = $('social-item-label-input');
  const urlInput = $('social-item-url-input');
  const urlLabel = $('social-item-url-label');
  const colorPicker = $('social-item-color-input');
  const colorHex = $('social-item-color-hex');

  const pid = String(item?.platform || item?.id || 'custom').toLowerCase();
  const isEmail = pid === 'email';
  const initialColor = /^#[0-9a-f]{3,8}$/i.test(String(item?.color || '')) ? item.color : '#fb9202';

  activeSocialModalContext = { item, onSave };
  if (titleEl) titleEl.textContent = title;
  if (labelInput) labelInput.value = item?.label || '';
  if (urlLabel) {
    urlLabel.innerHTML = isEmail
      ? 'Destination Email Address <span class="req">*</span>'
      : 'Destination URL or Email <span class="req">*</span>';
  }
  if (urlInput) {
    urlInput.value = isEmail ? String(item?.url || '').replace(/^mailto:/i, '') : String(item?.url || '');
    urlInput.placeholder = isEmail ? 'contact@cinehub.com' : 'https://... or mailto:contact@cinehub.com';
  }
  if (colorPicker) colorPicker.value = initialColor.length === 7 ? initialColor : '#fb9202';
  if (colorHex) colorHex.value = initialColor.toUpperCase();

  if (!modal.dataset.bound) {
    modal.dataset.bound = '1';
    const close = () => modal.close();
    $('social-item-modal-close')?.addEventListener('click', close);
    $('social-item-modal-cancel')?.addEventListener('click', close);

    colorPicker?.addEventListener('input', () => {
      if (colorHex) colorHex.value = colorPicker.value.toUpperCase();
    });
    colorHex?.addEventListener('input', () => {
      const val = colorHex.value.trim();
      if (/^#[0-9a-f]{6}$/i.test(val) && colorPicker) {
        colorPicker.value = val;
      }
    });

    $('social-item-modal-save')?.addEventListener('click', () => {
      if (!activeSocialModalContext) return;
      const lbl = (labelInput?.value || '').trim().slice(0, 24);
      let nextUrl = (urlInput?.value || '').trim();
      if (!lbl || !nextUrl) {
        showToast('Both button label and URL/email are required.', true);
        return;
      }
      const ctxPid = String(activeSocialModalContext.item?.platform || '').toLowerCase();
      if ((ctxPid === 'email' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextUrl)) && !nextUrl.startsWith('mailto:')) {
        nextUrl = `mailto:${nextUrl}`;
      }
      const rawHex = (colorHex?.value || colorPicker?.value || '#fb9202').trim();
      const safeHex = /^#[0-9a-f]{3,8}$/i.test(rawHex) ? rawHex : '#fb9202';

      const cb = activeSocialModalContext.onSave;
      modal.close();
      if (cb) cb({ label: lbl, url: nextUrl, color: safeHex });
    });
  }

  if (!modal.open && typeof modal.showModal === 'function') {
    modal.showModal();
  }
}

function syncHpSocialCapacity(slotEl, leftEl, addBtn, capBadge) {
  if (!slotEl) return;
  const headerRow = slotEl.closest('.hp-row-skeleton__header') || slotEl.closest('.hp-social-standalone') || slotEl.parentElement;
  const rawTotalW = headerRow?.clientWidth || 0;
  const totalWidth = rawTotalW > 180 ? rawTotalW : Math.min(1160, Math.max(960, (window.innerWidth || 1280) - 96));
  const rawLeftW = leftEl ? leftEl.getBoundingClientRect().width : 0;
  const leftWidth = rawLeftW > 0 ? (rawLeftW + 18) : (leftEl ? 275 : 0);
  const reserveRight = 138; // room for capacity badge + "+ Add Social" + row remove X
  const availWidth = Math.max(160, totalWidth - leftWidth - reserveRight);

  const listEl = slotEl.querySelector('.hp-social-pills-list');
  const chips = listEl ? Array.from(listEl.children) : [];
  let usedWidth = 0;
  chips.forEach((chip, idx) => {
    const w = chip.getBoundingClientRect().width;
    usedWidth += (w > 0 ? w : 102) + (idx > 0 ? 7 : 0);
  });

  const currentCount = Array.isArray(hpConfig.socialLinks) ? hpConfig.socialLinks.length : 0;
  const avgExtraPillWidth = 102; // compact elongated brand pill + edit/remove controls + gap
  const remaining = Math.max(0, availWidth - usedWidth);
  const extraFit = Math.floor(remaining / avgExtraPillWidth);
  const maxFitCount = Math.min(6, Math.max(currentCount, currentCount + extraFit));
  const atCapacity = currentCount >= maxFitCount;

  if (capBadge) {
    capBadge.textContent = `${currentCount}/${maxFitCount} fit`;
    capBadge.classList.toggle('is-full', atCapacity);
    capBadge.title = atCapacity
      ? `Slot capacity reached (${currentCount} of ${maxFitCount} fit cleanly without wrapping)`
      : `Dynamic horizontal capacity: ${currentCount} used, up to ${maxFitCount} fit on this row`;
  }

  if (addBtn) {
    addBtn.disabled = atCapacity;
    addBtn.title = atCapacity
      ? `Row width full (${currentCount}/${maxFitCount} fit) — remove a button to add another`
      : 'Add preset or custom Social / Email contact button';
  }
}

function buildHpSocialEditorSlot(leftEl = null) {
  if (!Array.isArray(hpConfig.socialLinks)) {
    hpConfig.socialLinks = DEFAULT_SOCIAL_LINKS.map((s) => ({ ...s }));
  }

  const slot = document.createElement('div');
  slot.className = 'hp-social-editor-slot';
  slot.id = 'hp-social-editor-slot';

  const listWrap = document.createElement('div');
  listWrap.className = 'hp-social-pills-list';
  const platMap = new Map(SOCIAL_PLATFORMS.map((p) => [p.id, p]));

  hpConfig.socialLinks.forEach((item, idx) => {
    const pid = String(item.platform || item.id || 'custom').toLowerCase();
    const def = platMap.get(pid);
    const labelText = item.label || def?.label || 'Link';
    const brandColor = item.color || def?.color || '#fb9202';

    const chip = document.createElement('div');
    chip.className = 'hp-social-chip';
    chip.style.setProperty('--brand-color', brandColor);
    chip.title = `${labelText}: ${item.url || def?.placeholder || ''}`;
    chip.innerHTML = `${buildSocialPlatformSvg(pid, 13)}<span></span>`;
    const lblSpan = chip.querySelector('span');
    if (lblSpan) lblSpan.textContent = labelText;

    const editLinkBtn = document.createElement('button');
    editLinkBtn.type = 'button';
    editLinkBtn.className = 'hp-social-chip__edit';
    editLinkBtn.textContent = '✎';
    editLinkBtn.title = pid === 'email' ? 'Edit Email Address' : `Edit ${labelText} Link`;
    editLinkBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    editLinkBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openSocialItemEditModal(
        { ...item, platform: pid, label: labelText, color: brandColor },
        {
          title: `Edit ${labelText} Button`,
          onSave: ({ label, url, color }) => {
            item.label = label;
            item.url = url;
            item.color = color;
            markHpDirty(true);
            renderHpRowsEditor();
          },
        }
      );
    });

    const rmBtn = document.createElement('button');
    rmBtn.type = 'button';
    rmBtn.className = 'hp-social-chip__rm';
    rmBtn.textContent = '✕';
    rmBtn.title = `Remove ${labelText}`;
    rmBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    rmBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      hpConfig.socialLinks.splice(idx, 1);
      markHpDirty(true);
      renderHpRowsEditor();
    });

    chip.append(editLinkBtn, rmBtn);
    wireArrayDragReorder(chip, idx, hpConfig.socialLinks, renderHpRowsEditor, { axis: 'x', bounds: { x: 80, y: 0 } });
    listWrap.appendChild(chip);
  });

  const capBadge = document.createElement('span');
  capBadge.className = 'hp-social-capacity';
  capBadge.id = 'hp-social-capacity-badge';
  capBadge.textContent = '0/6 fit';

  const addBtn = document.createElement('button');
  addBtn.type = 'button';
  addBtn.className = 'hp-add-social-btn';
  addBtn.id = 'hp-add-social-btn';
  addBtn.textContent = '+ Add Social';
  addBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
  addBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (addBtn.disabled) return;
    const usedIds = new Set((hpConfig.socialLinks || []).map((s) => String(s.platform || s.id).toLowerCase()));
    const choices = [
      ...SOCIAL_PLATFORMS
        .filter((p) => !usedIds.has(p.id))
        .map((p) => ({
          label: p.label,
          value: p.id,
          category: p.id === 'email' ? 'Contact' : 'Social',
          platformDef: p,
        })),
      {
        label: '+ Add Custom',
        value: '__add_custom_social__',
        category: 'Custom',
      },
    ];

    const openCustomCreateModal = (initialLabel = '') => {
      openSocialItemEditModal(
        {
          platform: 'custom',
          label: initialLabel,
          url: '',
          color: '#fb9202',
        },
        {
          title: 'Add Custom Social / Contact Button',
          onSave: ({ label, url, color }) => {
            const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'link';
            hpConfig.socialLinks.push({
              id: `custom-${slug}-${Date.now()}`,
              platform: 'custom',
              label,
              url,
              color,
            });
            markHpDirty(true);
            renderHpRowsEditor();
          },
        }
      );
    };

    openHpSearchPopover(addBtn, {
      searchPlaceholder: 'Search platform or type custom...',
      items: choices,
      allowCustom: true,
      onCreateCustom: (customLabel) => openCustomCreateModal(customLabel),
      emptyText: 'No matching platforms',
      onSelect: (picked) => {
        if (picked.value === '__add_custom_social__') {
          openCustomCreateModal('');
          return;
        }
        const def = picked.platformDef;
        if (!def) return;
        const defaultUrl = def.id === 'email' ? `mailto:${def.placeholder}` : def.placeholder;
        openSocialItemEditModal(
          {
            platform: def.id,
            label: def.label,
            url: defaultUrl,
            color: def.color,
          },
          {
            title: `Add ${def.label} Button`,
            onSave: ({ label, url, color }) => {
              hpConfig.socialLinks.push({
                id: def.id,
                platform: def.id,
                label,
                url,
                color,
              });
              markHpDirty(true);
              renderHpRowsEditor();
            },
          }
        );
      },
    });
  });

  slot.append(listWrap, capBadge, addBtn);
  requestAnimationFrame(() => syncHpSocialCapacity(slot, leftEl, addBtn, capBadge));
  if (!window._hpSocialResizeBound) {
    window._hpSocialResizeBound = true;
    window.addEventListener('resize', () => {
      const activeSlot = $('hp-social-editor-slot');
      if (activeSlot) {
        const cwLeft = activeSlot.closest('.hp-row-skeleton__header')?.querySelector('.hp-row-skeleton__left') || null;
        syncHpSocialCapacity(activeSlot, cwLeft, $('hp-add-social-btn'), $('hp-social-capacity-badge'));
      }
    }, { passive: true });
  }
  return slot;
}

function renderHpRowsEditor() {
  const stack = $('hp-rows-stack');
  if (!stack) return;
  stack.innerHTML = '';

  const badge = $('hp-rows-count-badge');
  if (badge) {
    badge.textContent = `${hpConfig.rows.length} ${hpConfig.rows.length === 1 ? 'Row' : 'Rows'}`;
  }

  const hasCwRow = hpConfig.rows.some(
    (r) => String(r.type || 'builtin').toLowerCase() === 'builtin' && String(r.key || r.value || '').toLowerCase() === 'continue-watching'
  );
  if (!hasCwRow) {
    const standalone = document.createElement('div');
    standalone.className = 'hp-social-standalone';
    standalone.appendChild(buildHpSocialEditorSlot(null));
    stack.appendChild(standalone);
  }

  hpConfig.rows.forEach((row, idx) => {
    const card = document.createElement('div');
    card.className = 'hp-row-skeleton';

    const header = document.createElement('div');
    header.className = 'hp-row-skeleton__header';

    const left = document.createElement('div');
    left.className = 'hp-row-skeleton__left';

    const grip = document.createElement('span');
    grip.className = 'hp-drag-grip';
    grip.setAttribute('aria-hidden', 'true');
    grip.textContent = '⋮⋮';
    left.appendChild(grip);

    if (row.key === 'trending') {
      const lockup = document.createElement('div');
      lockup.className = 'trending-lockup trending-lockup--compact';
      lockup.innerHTML = `
        <svg class="trending-lockup__flame" viewBox="0 0 36 42" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <defs>
            <linearGradient id="trending-flame-admin" x1="18" y1="2" x2="18" y2="40" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#ff5e3a" />
              <stop offset="50%" stop-color="#eb121b" />
              <stop offset="100%" stop-color="#9e0008" />
            </linearGradient>
            <linearGradient id="trending-core-admin" x1="18" y1="16" x2="18" y2="39" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#ff9138" />
              <stop offset="100%" stop-color="#f22916" />
            </linearGradient>
          </defs>
          <path d="M22.2 2.2C20.5 7.4 15.6 10.6 12.2 15.8C8.6 21.4 8.8 27.6 11.4 31.8C8.7 30 6.8 26.5 6.8 22C6.8 18.8 7.8 15.8 9.2 13.8C4.4 17 2 22.4 2 27.4C2 35.4 8.9 40.4 17.8 40.4C26.7 40.4 33.6 35.1 33.6 26.8C33.6 21.2 31 16 26.6 12.8C27.5 16.5 26.8 19.6 24.4 21.6C25.2 15.5 24 8.6 22.2 2.2Z" fill="url(#trending-flame-admin)" />
          <path d="M18.8 17.2C17.2 20.6 14 23.2 14 27.6C14 31.8 16.8 35.2 20.8 36.2C17.2 37.8 12.8 35.6 12.2 30.8C11.6 26.4 14.8 22.1 18.8 17.2Z" fill="url(#trending-core-admin)" />
        </svg>
        <span class="trending-lockup__text">Trending</span>
      `;
      left.appendChild(lockup);
    } else {
      const titleEl = document.createElement('h4');
      titleEl.className = 'hp-row-title';
      titleEl.textContent = row.title || row.value;
      left.appendChild(titleEl);
    }

    const typeBadge = document.createElement('span');
    typeBadge.className = 'hp-row-badge';
    if (row.type === 'all' || row.key === 'all') typeBadge.textContent = '1–4 Auto Rows • Zero Duplicates';
    else if (row.type === 'genre') typeBadge.textContent = 'Genre Row';
    else if (row.type === 'industry') typeBadge.textContent = 'Industry Row';
    else typeBadge.textContent = 'Built-in';
    left.appendChild(typeBadge);

    const right = document.createElement('div');
    right.className = 'hp-row-skeleton__right';

    if (row.key === 'people') {
      const exploreSkel = document.createElement('span');
      exploreSkel.className = 'hp-row-badge';
      exploreSkel.textContent = 'Explore All People →';
      right.appendChild(exploreSkel);
    } else if (row.key === 'continue-watching') {
      right.appendChild(buildHpSocialEditorSlot(left));
    }

    const rmBtn = document.createElement('button');
    rmBtn.type = 'button';
    rmBtn.className = 'hp-row-remove-btn';
    rmBtn.textContent = '✕';
    rmBtn.title = `Remove ${row.title} row`;
    rmBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      hpConfig.rows.splice(idx, 1);
      markHpDirty(true);
      renderHpRowsEditor();
    });
    right.appendChild(rmBtn);

    header.append(left, right);
    card.appendChild(header);

    // Inline People Discovery Filter Pills directly inside "Find Your Favorite Person" skeleton row
    if (row.key === 'people') {
      const inlinePillsWrap = document.createElement('div');
      inlinePillsWrap.className = 'hp-pills-editor hp-people-pills-inline';
      inlinePillsWrap.id = 'hp-people-pills-list';
      inlinePillsWrap.setAttribute('aria-label', 'Editable People Discovery Pills');
      card.appendChild(inlinePillsWrap);
    }

    card.appendChild(createSkeletonPreviewStrip(row));
    appendOffsetResetControl(card, row, () => {
      row.offsetX = 0;
      row.offsetY = 0;
      markHpDirty(true);
      renderHpRowsEditor();
    });
    wireArrayDragReorder(card, idx, hpConfig.rows, renderHpRowsEditor, { axis: 'y', bounds: { x: 0, y: 40 } });
    stack.appendChild(card);
  });

  // Render inline People Discovery Pills if People row is present in the stack
  renderHpPeoplePillsEditor();
}

function renderHpVisibilityControls() {
  const showHero = hpConfig.showHero !== false;
  const heroBox = $('hp-hero-skeleton');
  const heroToggle = $('hp-hero-toggle-btn');
  if (heroBox) heroBox.classList.toggle('is-hidden-section', !showHero);
  if (heroToggle) {
    heroToggle.classList.toggle('is-on', showHero);
    heroToggle.setAttribute('aria-pressed', String(showHero));
    heroToggle.textContent = showHero ? '👁 Hero Visible' : '🚫 Hero Hidden';
  }

  const summaryPill = $('hp-spotlight-summary-pill');
  if (summaryPill) {
    const hs = normalizeHeroSpotlightConfig(hpConfig.heroSpotlight);
    const modeTagMap = {
      automatic: 'Auto (Latest)',
      trending: 'Trending',
      category: QUICK_FILTER_CATEGORY_LABELS[hs.categoryKey]
        ? `${QUICK_FILTER_CATEGORY_LABELS[hs.categoryKey]}${hs.categoryValue ? `: ${hs.categoryValue}` : ': Any'}`
        : 'Category',
      manual: `Manual (${hs.manualIds.length})`,
    };
    summaryPill.textContent = `${modeTagMap[hs.mode] || 'Auto'} • Max ${hs.maxItems} • ${hs.intervalSeconds}s`;
  }

  const showGenre = hpConfig.showGenreBar !== false;
  const genreBox = $('hp-genre-rail-skeleton');
  const genreToggle = $('hp-genre-toggle-btn');
  if (genreBox) genreBox.classList.toggle('is-hidden-section', !showGenre);
  if (genreToggle) {
    genreToggle.classList.toggle('is-on', showGenre);
    genreToggle.setAttribute('aria-pressed', String(showGenre));
    genreToggle.textContent = showGenre ? '👁 Visible' : '🚫 Hidden';
  }

  const showFooter = hpConfig.showFooter !== false;
  const footerBox = $('hp-footer-skeleton');
  const footerToggle = $('hp-footer-toggle-btn');
  if (footerBox) footerBox.classList.toggle('is-hidden-section', !showFooter);
  if (footerToggle) {
    footerToggle.classList.toggle('is-on', showFooter);
    footerToggle.setAttribute('aria-pressed', String(showFooter));
    footerToggle.textContent = showFooter ? '👁 Footer Visible' : '🚫 Footer Hidden';
  }
}

function renderHpHeroElementsEditor() {
  const body = $('hp-hero-elements-body');
  const hiddenStrip = $('hp-hero-hidden-strip');
  if (!body) return;
  body.innerHTML = '';

  const list = Array.isArray(hpConfig.heroElements) && hpConfig.heroElements.length
    ? hpConfig.heroElements
    : (hpConfig.heroElements = DEFAULT_HERO_ELEMENTS.map((el) => ({ ...el })));

  const badgesRow = document.createElement('div');
  badgesRow.className = 'hp-hero-skeleton__badges';
  const actionsRow = document.createElement('div');
  actionsRow.className = 'hp-hero-skeleton__actions';

  const blockEntries = [];
  let badgeContainerAdded = false;
  let actionsContainerAdded = false;

  list.forEach((item, idx) => {
    if (String(item.id || '').toLowerCase() === 'admin' && item.mode !== 'link') {
      item.mode = 'link';
      item.url = item.url || 'admin.html';
    }
    if (item.visible === false) return;

    const el = document.createElement('div');
    const rmBtn = document.createElement('button');
    rmBtn.type = 'button';
    rmBtn.className = 'hp-hero-elem__rm';
    rmBtn.textContent = '✕';
    rmBtn.title = `Hide ${item.label} from Hero Spotlight`;
    rmBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      item.visible = false;
      markHpDirty(true);
      renderHpHeroElementsEditor();
    });

    const grip = document.createElement('span');
    grip.className = 'hp-drag-grip';
    grip.textContent = '⋮⋮';
    grip.setAttribute('aria-hidden', 'true');

    const labelSpan = document.createElement('span');
    labelSpan.className = 'hp-hero-elem__label';
    labelSpan.textContent = item.label;

    if (item.group === 'badge') {
      const modClass = item.id === 'imdb'
        ? 'hp-skel-pill--imdb'
        : item.id === 'featured'
          ? 'hp-skel-pill--primary'
          : '';
      el.className = `hp-hero-elem hp-skel-pill ${modClass}`.trim();
      el.append(grip, labelSpan, rmBtn);
      appendOffsetResetControl(el, item, () => {
        item.offsetX = 0;
        item.offsetY = 0;
        markHpDirty(true);
        renderHpHeroElementsEditor();
      });
      wireArrayDragReorder(el, idx, hpConfig.heroElements, renderHpHeroElementsEditor, { axis: 'x', bounds: { x: 140, y: 0 } });
      badgesRow.appendChild(el);
      if (!badgeContainerAdded) {
        badgeContainerAdded = true;
        blockEntries.push(badgesRow);
      }
    } else if (item.group === 'action') {
      const modClass = item.id === 'watch' ? 'hp-hero-elem--watch' : '';
      el.className = `hp-hero-elem hp-hero-elem--action ${modClass}`.trim();
      el.append(grip, labelSpan, rmBtn);
      appendOffsetResetControl(el, item, () => {
        item.offsetX = 0;
        item.offsetY = 0;
        markHpDirty(true);
        renderHpHeroElementsEditor();
      });
      wireArrayDragReorder(el, idx, hpConfig.heroElements, renderHpHeroElementsEditor, { axis: 'x', bounds: { x: 140, y: 0 } });
      actionsRow.appendChild(el);
      if (!actionsContainerAdded) {
        actionsContainerAdded = true;
        blockEntries.push(actionsRow);
      }
    } else {
      const modClass = item.id === 'title' ? 'hp-hero-elem--title' : 'hp-hero-elem--synopsis';
      el.className = `hp-hero-elem hp-hero-elem--block ${modClass}`;
      el.append(grip, labelSpan, rmBtn);
      appendOffsetResetControl(el, item, () => {
        item.offsetX = 0;
        item.offsetY = 0;
        markHpDirty(true);
        renderHpHeroElementsEditor();
      });
      wireArrayDragReorder(el, idx, hpConfig.heroElements, renderHpHeroElementsEditor, { axis: 'y', bounds: { x: 0, y: 50 } });
      blockEntries.push(el);
    }
  });

  blockEntries.forEach((node) => body.appendChild(node));

  if (hiddenStrip) {
    const hiddenItems = list.filter((item) => item.visible === false);
    hiddenStrip.innerHTML = '';
    if (hiddenItems.length) {
      hiddenStrip.hidden = false;
      const lbl = document.createElement('span');
      lbl.className = 'hp-hero-hidden-label';
      lbl.textContent = 'Hidden Hero Elements (click to restore):';
      hiddenStrip.appendChild(lbl);
      hiddenItems.forEach((item) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'hp-hero-restore-btn';
        btn.textContent = `+ Restore ${item.label}`;
        btn.addEventListener('click', () => {
          item.visible = true;
          markHpDirty(true);
          renderHpHeroElementsEditor();
        });
        hiddenStrip.appendChild(btn);
      });
    } else {
      hiddenStrip.hidden = true;
    }
  }
}

function renderHpNavLanguagesEditor() {
  const wrap = $('hp-nav-languages-list');
  if (!wrap) return;
  wrap.innerHTML = '';

  if (!Array.isArray(hpConfig.navLanguages)) {
    hpConfig.navLanguages = [];
  }
  if (!Array.isArray(hpConfig.dismissedNavLanguages)) {
    hpConfig.dismissedNavLanguages = [];
  }

  hpConfig.navLanguages.forEach((lang, idx) => {
    const tag = document.createElement('span');
    tag.className = 'hp-lang-tag';
    const txt = document.createElement('span');
    txt.textContent = lang;
    const rm = document.createElement('button');
    rm.type = 'button';
    rm.className = 'hp-pill-remove';
    rm.textContent = '✕';
    rm.title = `Remove ${lang} (prevents auto-fill re-adding it)`;
    rm.addEventListener('click', () => {
      hpConfig.navLanguages.splice(idx, 1);
      const lk = String(lang || '').trim().toLowerCase();
      if (lk && !hpConfig.dismissedNavLanguages.includes(lk)) {
        hpConfig.dismissedNavLanguages.push(lk);
      }
      markHpDirty(true);
      renderHpNavLanguagesEditor();
    });
    tag.append(txt, rm);
    wrap.appendChild(tag);
  });

  const counter = document.createElement('span');
  counter.className = `hp-slot-counter${hpConfig.navLanguages.length >= NAV_LANGUAGE_SLOT_LIMIT ? ' is-full' : ''}`;
  counter.textContent = `${hpConfig.navLanguages.length}/${NAV_LANGUAGE_SLOT_LIMIT}`;
  counter.title = 'Top nav hover language capacity (auto-fills up to 9)';
  wrap.appendChild(counter);
}

function renderHpNavbarEditor() {
  const wrap = $('hp-navbar-list');
  const hiddenStrip = $('hp-navbar-hidden-strip');
  if (!wrap) return;
  wrap.innerHTML = '';

  const list = Array.isArray(hpConfig.navbarElements) && hpConfig.navbarElements.length
    ? hpConfig.navbarElements
    : (hpConfig.navbarElements = DEFAULT_NAVBAR_ELEMENTS.map((el) => ({ ...el })));

  const displayMap = {
    logo:      '▶ CINEHUB',
    search:    '🔍 Search movies, directors, actors...',
    datamode:  '⚡ Low Data',
    watchlist: '♡',
    films:     'Films',
    series:    'TV Series',
    people:    'People',
  };

  list.forEach((item, idx) => {
    if (String(item.id || '').toLowerCase() === 'admin' && item.mode !== 'link') {
      item.mode = 'link';
      item.url = item.url || 'admin.html';
    }
    if (item.visible === false) return;

    const chip = document.createElement('div');
    const modClass = item.id === 'logo'
      ? 'hp-nav-chip--logo'
      : item.id === 'search'
        ? 'hp-nav-chip--search'
        : item.kind === 'link'
          ? 'hp-nav-chip--link'
          : '';
    chip.className = `hp-nav-chip ${modClass}`.trim();

    const lbl = document.createElement('span');
    lbl.textContent = displayMap[item.id] || item.label;
    chip.appendChild(lbl);

    if (item.kind === 'link') {
      const hoverBtn = document.createElement('button');
      hoverBtn.type = 'button';
      const hoverOn = item.hoverEnabled !== false;
      hoverBtn.className = `hp-nav-hover-toggle${hoverOn ? ' is-on' : ''}`;
      hoverBtn.textContent = '🌐';
      hoverBtn.title = `Language Hover Card: ${hoverOn ? 'ON' : 'OFF'} (click to toggle)`;
      hoverBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        item.hoverEnabled = !(item.hoverEnabled !== false);
        markHpDirty(true);
        renderHpNavbarEditor();
      });
      chip.appendChild(hoverBtn);
    }

    const rmBtn = document.createElement('button');
    rmBtn.type = 'button';
    rmBtn.className = 'hp-pill-remove';
    rmBtn.textContent = '✕';
    rmBtn.title = `Hide ${item.label} from Top Navbar`;
    rmBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      item.visible = false;
      markHpDirty(true);
      renderHpNavbarEditor();
    });
    chip.appendChild(rmBtn);
    appendOffsetResetControl(chip, item, () => {
      item.offsetX = 0;
      item.offsetY = 0;
      markHpDirty(true);
      renderHpNavbarEditor();
    });

    wireArrayDragReorder(chip, idx, hpConfig.navbarElements, renderHpNavbarEditor, { axis: 'x', bounds: { x: 120, y: 0 } });
    wrap.appendChild(chip);
  });

  if (hiddenStrip) {
    const hiddenItems = list.filter((el) => el.visible === false);
    hiddenStrip.innerHTML = '';
    if (hiddenItems.length) {
      hiddenStrip.hidden = false;
      const lbl = document.createElement('span');
      lbl.className = 'hp-hero-hidden-label';
      lbl.textContent = 'Hidden Navbar Items (click to restore):';
      hiddenStrip.appendChild(lbl);
      hiddenItems.forEach((item) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'hp-hero-restore-btn';
        btn.textContent = `+ Restore ${item.label}`;
        btn.addEventListener('click', () => {
          item.visible = true;
          markHpDirty(true);
          renderHpNavbarEditor();
        });
        hiddenStrip.appendChild(btn);
      });
    } else {
      hiddenStrip.hidden = true;
    }
  }

  renderHpNavLanguagesEditor();
}

let activeFooterEditContext = null;

function openFooterItemEditModal(item, onSaved) {
  const modal = $('footer-item-edit-modal');
  if (!modal || !item) return;

  const isAdminItem = String(item.id || '').toLowerCase() === 'admin';
  activeFooterEditContext = { item, onSaved };
  $('footer-item-label-input').value = item.label || '';
  const modeField = $('footer-item-mode-field');
  const modeSelect = $('footer-item-mode-select');
  const modalOpt = modeSelect.querySelector('option[value="modal"]');
  if (modalOpt) {
    modalOpt.hidden = isAdminItem;
    modalOpt.disabled = isAdminItem;
  }
  if (isAdminItem) {
    item.mode = 'link';
    modeSelect.value = 'link';
    modeSelect.disabled = true;
    if (modeField) modeField.hidden = true;
  } else {
    modeSelect.disabled = false;
    if (modeField) modeField.hidden = false;
    modeSelect.value = item.mode === 'link' ? 'link' : 'modal';
  }
  modeSelect._glassSync?.();
  $('footer-item-url-input').value = item.url || (isAdminItem ? 'admin.html' : '');
  $('footer-item-popup-title-input').value = item.modalTitle || item.label || '';
  $('footer-item-popup-body-input').value = item.modalContent || '';

  const syncModeFields = () => {
    const isLink = isAdminItem || modeSelect.value === 'link';
    if ($('footer-item-url-field')) $('footer-item-url-field').hidden = !isLink;
    if ($('footer-item-modal-fields')) $('footer-item-modal-fields').hidden = isLink;
  };
  syncModeFields();

  if (!modal.dataset.bound) {
    modal.dataset.bound = '1';
    modeSelect.addEventListener('change', syncModeFields);
    const close = () => modal.close();
    $('footer-item-modal-close')?.addEventListener('click', close);
    $('footer-item-modal-cancel')?.addEventListener('click', close);
    $('footer-item-modal-save')?.addEventListener('click', () => {
      if (!activeFooterEditContext) return;
      const { item: target, onSaved: cb } = activeFooterEditContext;
      const targetIsAdmin = String(target.id || '').toLowerCase() === 'admin';
      const nextLabel = ($('footer-item-label-input')?.value || '').trim();
      if (!nextLabel) {
        showToast('Footer link label is required.', true);
        return;
      }
      target.label = nextLabel;
      target.mode = targetIsAdmin ? 'link' : (modeSelect.value === 'link' ? 'link' : 'modal');
      target.url = ($('footer-item-url-input')?.value || '').trim() || (targetIsAdmin ? 'admin.html' : `#${target.id}`);
      target.modalTitle = targetIsAdmin ? '' : (($('footer-item-popup-title-input')?.value || '').trim() || nextLabel);
      target.modalContent = targetIsAdmin ? '' : ($('footer-item-popup-body-input')?.value || '');
      markHpDirty(true);
      modal.close();
      if (cb) cb();
    });
  }

  if (!modal.open && typeof modal.showModal === 'function') {
    modal.showModal();
  }
}

function renderHpFooterEditor() {
  const wrap = $('hp-footer-links-list');
  const hiddenStrip = $('hp-footer-hidden-strip');
  if (!wrap) return;
  wrap.innerHTML = '';

  const list = Array.isArray(hpConfig.footerLinks) && hpConfig.footerLinks.length
    ? hpConfig.footerLinks
    : (hpConfig.footerLinks = DEFAULT_FOOTER_LINKS.map((f) => ({ ...f })));

  list.forEach((item, idx) => {
    if (String(item.id || '').toLowerCase() === 'admin' && item.mode !== 'link') {
      item.mode = 'link';
      item.url = item.url || 'admin.html';
    }
    if (item.visible === false) return;

    const chip = document.createElement('div');
    chip.className = 'hp-footer-chip';

    const grip = document.createElement('span');
    grip.className = 'hp-drag-grip';
    grip.textContent = '⋮⋮';
    grip.setAttribute('aria-hidden', 'true');

    // Inline rename input (supports Sinhala + English UTF-8 directly in place)
    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.className = 'hp-footer-inline-input';
    nameInput.value = item.label || '';
    nameInput.title = 'Inline rename footer item';
    nameInput.setAttribute('aria-label', `Rename ${item.label}`);
    nameInput.addEventListener('input', () => {
      item.label = nameInput.value.trim() || item.label;
      markHpDirty(true);
    });

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'hp-footer-edit-btn';
    editBtn.textContent = item.mode === 'link' ? '🔗 URL' : '📝 Modal';
    editBtn.title = 'Edit popup modal content (Sinhala/English) or link URL';
    editBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openFooterItemEditModal(item, renderHpFooterEditor);
    });

    const hideBtn = document.createElement('button');
    hideBtn.type = 'button';
    hideBtn.className = 'hp-footer-edit-btn';
    hideBtn.textContent = '👁';
    hideBtn.title = `Hide ${item.label}`;
    hideBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      item.visible = false;
      markHpDirty(true);
      renderHpFooterEditor();
    });

    const rmBtn = document.createElement('button');
    rmBtn.type = 'button';
    rmBtn.className = 'hp-pill-remove';
    rmBtn.textContent = '✕';
    rmBtn.title = `Delete ${item.label}`;
    rmBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      hpConfig.footerLinks.splice(idx, 1);
      markHpDirty(true);
      renderHpFooterEditor();
    });

    chip.append(grip, nameInput, editBtn, hideBtn, rmBtn);
    appendOffsetResetControl(chip, item, () => {
      item.offsetX = 0;
      item.offsetY = 0;
      markHpDirty(true);
      renderHpFooterEditor();
    });
    wireArrayDragReorder(chip, idx, hpConfig.footerLinks, renderHpFooterEditor, { axis: 'x', bounds: { x: 100, y: 0 } });
    wrap.appendChild(chip);
  });

  if (hiddenStrip) {
    const hiddenItems = list.filter((f) => f.visible === false);
    hiddenStrip.innerHTML = '';
    if (hiddenItems.length) {
      hiddenStrip.hidden = false;
      const lbl = document.createElement('span');
      lbl.className = 'hp-hero-hidden-label';
      lbl.textContent = 'Hidden Footer Links (click to restore):';
      hiddenStrip.appendChild(lbl);
      hiddenItems.forEach((item) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'hp-hero-restore-btn';
        btn.textContent = `+ Restore ${item.label}`;
        btn.addEventListener('click', () => {
          item.visible = true;
          markHpDirty(true);
          renderHpFooterEditor();
        });
        hiddenStrip.appendChild(btn);
      });
    } else {
      hiddenStrip.hidden = true;
    }
  }
}

function renderAdminWelcomeBtn() {
  const btn = $('admin-welcome-popup-btn');
  const tag = $('admin-welcome-state-tag');
  if (!btn) return;
  const enabled = Boolean(hpConfig?.welcomePopup?.enabled);
  btn.classList.toggle('is-on', enabled);
  if (tag) tag.textContent = enabled ? 'ON' : 'OFF';
}

function renderAdminAdblockToggle() {
  const btn = $('admin-adblock-toggle-btn');
  if (!btn) return;
  const enabled = Boolean(hpConfig?.adBlockWallEnabled);
  btn.classList.toggle('is-on', enabled);
  btn.setAttribute('aria-pressed', String(enabled));
  btn.textContent = enabled ? 'AdBlock Wall: ON' : 'AdBlock Wall: OFF';
}

function renderHpBuilderAll() {
  renderAdminWelcomeBtn();
  renderAdminAdblockToggle();
  renderHpVisibilityControls();
  renderHpNavbarEditor();
  renderHpHeroElementsEditor();
  renderHpGenrePillsEditor();
  renderHpRowsEditor();
  renderHpFooterEditor();
}

async function loadHomePageConfigAdmin() {
  try {
    const res = await fetch(`${API_BASE}/api/v1/homepage-config`, {
      cache: 'no-store',
      credentials: 'include',
    });
    if (res.ok) {
      const json = await res.json();
      if (json?.data) {
        hpConfig = normalizeHomePageConfig(json.data);
      }
    }
  } catch {}
  markHpDirty(false);
  renderHpBuilderAll();
  if (catalogMovies.length) renderCatalogTable();
}

async function saveHomePageConfigAdmin(triggerBtn = $('hp-save-btn')) {
  const prev = triggerBtn ? triggerBtn.textContent : '';
  if (triggerBtn) {
    triggerBtn.disabled = true;
    triggerBtn.textContent = 'Saving...';
  }
  try {
    const payload = normalizeHomePageConfig(hpConfig);
    const res = await adminFetch('/api/v1/homepage-config', {
      method: 'PUT',
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    if (!res || !res.data) {
      throw new Error(res?.error || 'Server did not return saved configuration.');
    }
    hpConfig = normalizeHomePageConfig(res.data);
    markHpDirty(false);
    renderHpBuilderAll();
    showToast('Layout configuration saved live!');
    return { ok: true, data: hpConfig };
  } catch (err) {
    showToast(`Failed to save layout: ${err.message}`, true);
    if (triggerBtn) triggerBtn.textContent = prev;
    return { ok: false, error: err.message };
  } finally {
    if (triggerBtn) triggerBtn.disabled = false;
  }
}

let draftHeroSpotlight = normalizeHeroSpotlightConfig(DEFAULT_HERO_SPOTLIGHT);
let spotlightManualDirty = false;

function getSpotlightPoolValuesForCategory(catKey, movies = catalogMovies) {
  const pools = collectCatalogFilterPools(movies);
  if (catKey === 'releaseYear') {
    return (pools.years || []).map((y) => {
      const rankedMatch = (pools.ranked?.releaseYear || []).find((x) => String(x.value) === String(y));
      return { value: String(y), count: rankedMatch ? rankedMatch.count : 0 };
    });
  }
  return Array.isArray(pools.ranked?.[catKey]) ? pools.ranked[catKey] : [];
}

function renderSpotlightCategoryDropdowns() {
  const keySelect = $('spotlight-cat-key-select');
  const valSelect = $('spotlight-cat-val-select');
  if (!keySelect || !valSelect) return;

  keySelect.innerHTML = '';
  QUICK_FILTER_CATEGORIES.forEach((cat) => {
    const opt = document.createElement('option');
    opt.value = cat.key;
    opt.textContent = cat.label;
    keySelect.appendChild(opt);
  });
  keySelect.value = draftHeroSpotlight.categoryKey;

  const entries = getSpotlightPoolValuesForCategory(draftHeroSpotlight.categoryKey, catalogMovies);
  valSelect.innerHTML = '';
  const anyOpt = document.createElement('option');
  anyOpt.value = '';
  const catLabel = QUICK_FILTER_CATEGORY_LABELS[draftHeroSpotlight.categoryKey] || 'Category';
  anyOpt.textContent = `Any ${catLabel} (${catalogMovies.length ? 'Latest Matching' : '0'})`;
  valSelect.appendChild(anyOpt);

  entries.forEach((entry) => {
    const cleanVal = String(entry.value).replace(/\s*\(\d+\)\s*$/, '').trim();
    if (!cleanVal) return;
    const opt = document.createElement('option');
    opt.value = cleanVal;
    opt.textContent = entry.count ? `${cleanVal} (${entry.count})` : cleanVal;
    valSelect.appendChild(opt);
  });

  const savedVal = String(draftHeroSpotlight.categoryValue || '').replace(/\s*\(\d+\)\s*$/, '').trim();
  const hasSavedInList = savedVal && Array.from(valSelect.options).some((o) => o.value === savedVal);
  if (hasSavedInList) {
    valSelect.value = savedVal;
  } else if (savedVal && !catalogMovies.length) {
    const fallbackOpt = document.createElement('option');
    fallbackOpt.value = savedVal;
    fallbackOpt.textContent = savedVal;
    valSelect.appendChild(fallbackOpt);
    valSelect.value = savedVal;
  } else {
    draftHeroSpotlight.categoryValue = '';
    valSelect.value = '';
  }

  enhanceAllGlassSelects(keySelect.closest('.spotlights-subpanel') || keySelect.parentNode);
  keySelect._glassSync?.();
  valSelect._glassSync?.();
}

function renderSpotlightManualLists() {
  const selectedEl = $('spotlight-manual-selected');
  const catalogEl = $('spotlight-manual-catalog');
  const countEl = $('spotlight-manual-count');
  const searchVal = ($('spotlight-manual-search')?.value || '').trim().toLowerCase();
  if (!selectedEl || !catalogEl) return;

  const movieByKey = new Map();
  catalogMovies.forEach((m) => {
    getMovieIdentityKeys(m).forEach((k) => {
      if (!movieByKey.has(k)) movieByKey.set(k, m);
    });
  });

  const selectedMovies = [];
  const selectedCanonSet = new Set();
  draftHeroSpotlight.manualIds.forEach((id) => {
    const m = movieByKey.get(String(id).trim());
    if (!m) return;
    const canon = String(m._id || m.id || m.slug).trim();
    if (selectedCanonSet.has(canon)) return;
    selectedCanonSet.add(canon);
    selectedMovies.push({ id: canon, movie: m });
  });

  if (countEl) {
    countEl.textContent = `${selectedMovies.length} / ${draftHeroSpotlight.maxItems} active`;
  }

  const selFrag = document.createDocumentFragment();
  if (!selectedMovies.length) {
    const note = document.createElement('div');
    note.className = 'sec-empty-note';
    note.style.padding = '12px 8px';
    note.textContent = 'No manual titles picked yet. Add from the catalog list on the right (falls back to Automatic while empty).';
    selFrag.appendChild(note);
  } else {
    selectedMovies.forEach(({ id, movie }, idx) => {
      const row = document.createElement('div');
      row.className = `spotlights-pick-item${idx >= draftHeroSpotlight.maxItems ? ' is-overflow' : ''}`;

      const badge = document.createElement('span');
      badge.className = 'spotlights-pick-index';
      badge.textContent = `#${idx + 1}`;

      const img = document.createElement('img');
      img.className = 'spotlights-pick-thumb';
      img.src = movie.posterLow || movie.posterNormal || '';
      img.alt = movie.title || '';
      img.loading = 'lazy';

      const info = document.createElement('div');
      info.className = 'spotlights-pick-info';
      const titleDiv = document.createElement('div');
      titleDiv.className = 'spotlights-pick-title';
      titleDiv.textContent = movie.title || 'Untitled';
      const metaDiv = document.createElement('div');
      metaDiv.className = 'spotlights-pick-meta';
      metaDiv.textContent = [movie.year, movie.quality, idx >= draftHeroSpotlight.maxItems ? 'Over Max Limit' : 'Active Slide'].filter(Boolean).join(' • ');
      info.append(titleDiv, metaDiv);

      const acts = document.createElement('div');
      acts.className = 'spotlights-pick-actions';

      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'spotlights-order-btn';
      upBtn.textContent = '▲';
      upBtn.title = 'Move Up';
      upBtn.disabled = idx === 0;
      upBtn.addEventListener('click', () => {
        if (idx <= 0) return;
        const arr = [...draftHeroSpotlight.manualIds];
        [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
        draftHeroSpotlight.manualIds = arr;
        spotlightManualDirty = true;
        renderSpotlightManualLists();
        renderSpotlightPreviewStrip();
      });

      const downBtn = document.createElement('button');
      downBtn.type = 'button';
      downBtn.className = 'spotlights-order-btn';
      downBtn.textContent = '▼';
      downBtn.title = 'Move Down';
      downBtn.disabled = idx >= selectedMovies.length - 1;
      downBtn.addEventListener('click', () => {
        if (idx >= selectedMovies.length - 1) return;
        const arr = [...draftHeroSpotlight.manualIds];
        [arr[idx], arr[idx + 1]] = [arr[idx + 1], arr[idx]];
        draftHeroSpotlight.manualIds = arr;
        spotlightManualDirty = true;
        renderSpotlightManualLists();
        renderSpotlightPreviewStrip();
      });

      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'spotlights-order-btn';
      rmBtn.textContent = '✕';
      rmBtn.title = 'Remove from Spotlights';
      rmBtn.addEventListener('click', () => {
        const keys = new Set(getMovieIdentityKeys(movie));
        draftHeroSpotlight.manualIds = draftHeroSpotlight.manualIds.filter((x) => !keys.has(String(x).trim()));
        spotlightManualDirty = true;
        renderSpotlightManualLists();
        renderSpotlightPreviewStrip();
      });

      acts.append(upBtn, downBtn, rmBtn);
      row.append(badge, img, info, acts);
      selFrag.appendChild(row);
    });
  }
  atomicSwapChildren(selectedEl, selFrag, { preserveHeight: false });

  const filteredCatalog = catalogMovies.filter((m) => {
    if (!searchVal) return true;
    return (
      (m.title || '').toLowerCase().includes(searchVal) ||
      String(m.year || '').includes(searchVal) ||
      (m.genres || []).some((g) => g.toLowerCase().includes(searchVal))
    );
  });

  const catFrag = document.createDocumentFragment();
  if (!filteredCatalog.length) {
    const note = document.createElement('div');
    note.className = 'sec-empty-note';
    note.style.padding = '12px 8px';
    note.textContent = catalogMovies.length ? 'No titles match your search.' : 'Catalog is empty.';
    catFrag.appendChild(note);
  } else {
    filteredCatalog.forEach((movie) => {
      const canon = String(movie._id || movie.id || movie.slug || '').trim();
      const isAdded = getMovieIdentityKeys(movie).some((k) => selectedCanonSet.has(k));

      const row = document.createElement('div');
      row.className = 'spotlights-pick-item';

      const img = document.createElement('img');
      img.className = 'spotlights-pick-thumb';
      img.src = movie.posterLow || movie.posterNormal || '';
      img.alt = movie.title || '';
      img.loading = 'lazy';

      const info = document.createElement('div');
      info.className = 'spotlights-pick-info';
      const titleDiv = document.createElement('div');
      titleDiv.className = 'spotlights-pick-title';
      titleDiv.textContent = movie.title || 'Untitled';
      const metaDiv = document.createElement('div');
      metaDiv.className = 'spotlights-pick-meta';
      metaDiv.textContent = [movie.year, movie.quality, movie.rating && `★ ${movie.rating}`].filter(Boolean).join(' • ');
      info.append(titleDiv, metaDiv);

      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = isAdded ? 'btn btn--glass btn--xs' : 'btn btn--primary btn--xs';
      addBtn.textContent = isAdded ? '✓ Added' : '+ Add';
      addBtn.disabled = isAdded;
      addBtn.addEventListener('click', () => {
        if (!canon) return;
        if (draftHeroSpotlight.manualIds.length >= 20) {
          showToast('Maximum 20 stored spotlight picks reached.', true);
          return;
        }
        draftHeroSpotlight.manualIds = [...draftHeroSpotlight.manualIds, canon];
        spotlightManualDirty = true;
        renderSpotlightManualLists();
        renderSpotlightPreviewStrip();
      });

      row.append(img, info, addBtn);
      catFrag.appendChild(row);
    });
  }
  atomicSwapChildren(catalogEl, catFrag, { preserveHeight: false });
}

function renderSpotlightPreviewStrip() {
  const strip = $('spotlight-preview-strip');
  const statusEl = $('spotlight-preview-status');
  const catCountEl = $('spotlight-cat-match-count');
  if (!strip) return;

  const resolved = resolveHeroSpotlightMovies(catalogMovies, draftHeroSpotlight);

  if (catCountEl && draftHeroSpotlight.mode === 'category') {
    const countText = resolved.fallbackReason === 'empty-category'
      ? '0 matching (Auto fallback)'
      : `${resolved.items.length} slide${resolved.items.length === 1 ? '' : 's'} queued`;
    catCountEl.textContent = countText;
  }

  if (statusEl) {
    if (!resolved.items.length) {
      statusEl.textContent = 'Catalog is empty';
      statusEl.className = 'spotlights-fallback-note';
    } else if (resolved.fallbackReason === 'empty-manual') {
      statusEl.textContent = '0 manual picks — Public Hero falls back to Latest Uploads';
      statusEl.className = 'spotlights-fallback-note is-fallback';
    } else if (resolved.fallbackReason === 'empty-category') {
      statusEl.textContent = '0 matching titles — Public Hero falls back to Latest Uploads';
      statusEl.className = 'spotlights-fallback-note is-fallback';
    } else {
      statusEl.textContent = `Showing ${resolved.items.length} slide${resolved.items.length === 1 ? '' : 's'} • Swipe every ${draftHeroSpotlight.intervalSeconds}s`;
      statusEl.className = 'spotlights-fallback-note';
    }
  }

  const frag = document.createDocumentFragment();
  if (!resolved.items.length) {
    const empty = document.createElement('div');
    empty.className = 'sec-empty-note';
    empty.textContent = 'Publish movies/series in Live Catalog to populate Hero Spotlights.';
    frag.appendChild(empty);
  } else {
    resolved.items.forEach((m, idx) => {
      const chip = document.createElement('div');
      chip.className = 'spotlights-preview-chip';

      const num = document.createElement('span');
      num.className = 'spotlights-pick-index';
      num.textContent = String(idx + 1);

      const img = document.createElement('img');
      img.className = 'spotlights-pick-thumb';
      img.src = m.posterLow || m.posterNormal || '';
      img.alt = m.title || '';

      const info = document.createElement('div');
      info.className = 'spotlights-pick-info';
      const titleDiv = document.createElement('div');
      titleDiv.className = 'spotlights-pick-title';
      titleDiv.textContent = m.title || 'Untitled';
      const metaDiv = document.createElement('div');
      metaDiv.className = 'spotlights-pick-meta';
      metaDiv.textContent = [m.year, m.rating && `★ ${m.rating}`].filter(Boolean).join(' • ');
      info.append(titleDiv, metaDiv);

      chip.append(num, img, info);
      frag.appendChild(chip);
    });
  }
  atomicSwapChildren(strip, frag, { preserveHeight: false });
}

function renderManageSpotlightsModalBody() {
  const modeSelect = $('spotlight-mode-select');
  const maxInput = $('spotlight-max-input');
  const intervalInput = $('spotlight-interval-input');
  const catPanel = $('spotlight-category-panel');
  const manualPanel = $('spotlight-manual-panel');

  if (modeSelect) modeSelect.value = draftHeroSpotlight.mode;
  if (maxInput) maxInput.value = String(draftHeroSpotlight.maxItems);
  if (intervalInput) intervalInput.value = String(draftHeroSpotlight.intervalSeconds);

  if (catPanel) catPanel.hidden = draftHeroSpotlight.mode !== 'category';
  if (manualPanel) manualPanel.hidden = draftHeroSpotlight.mode !== 'manual';

  if (draftHeroSpotlight.mode === 'category') {
    renderSpotlightCategoryDropdowns();
  } else if (draftHeroSpotlight.mode === 'manual') {
    renderSpotlightManualLists();
  }
  renderSpotlightPreviewStrip();
}

function openManageSpotlightsModal() {
  const modal = $('manage-spotlights-modal');
  if (!modal) return;
  draftHeroSpotlight = normalizeHeroSpotlightConfig(hpConfig.heroSpotlight);
  spotlightManualDirty = false;
  if ($('spotlight-manual-search')) $('spotlight-manual-search').value = '';
  const statusEl = $('spotlight-modal-status');
  if (statusEl) {
    statusEl.hidden = true;
    statusEl.textContent = '';
    statusEl.classList.remove('is-error', 'is-success');
  }
  renderManageSpotlightsModalBody();
  enhanceAllGlassSelects(modal);
  $('spotlight-mode-select')?._glassSync?.();
  $('spotlight-cat-key-select')?._glassSync?.();
  $('spotlight-cat-val-select')?._glassSync?.();
  if (!modal.open && typeof modal.showModal === 'function') {
    modal.showModal();
  }
}

function initManageSpotlightsModal() {
  const modal = $('manage-spotlights-modal');
  if (!modal || modal.dataset.spotlightsInit) return;
  modal.dataset.spotlightsInit = '1';

  const closeModal = () => { if (modal.open) modal.close(); };
  $('spotlights-modal-close')?.addEventListener('click', closeModal);
  $('spotlights-modal-cancel')?.addEventListener('click', closeModal);

  let downOnBackdrop = false;
  modal.addEventListener('pointerdown', (e) => { downOnBackdrop = e.target === modal; });
  modal.addEventListener('click', (e) => {
    const shouldClose = downOnBackdrop && e.target === modal;
    downOnBackdrop = false;
    if (shouldClose && !e.target.closest('.glass-select__menu')) closeModal();
  });

  $('spotlight-mode-select')?.addEventListener('change', (e) => {
    draftHeroSpotlight.mode = e.target.value;
    draftHeroSpotlight = normalizeHeroSpotlightConfig(draftHeroSpotlight);
    renderManageSpotlightsModalBody();
    enhanceAllGlassSelects(modal);
  });

  $('spotlight-max-input')?.addEventListener('input', (e) => {
    const raw = parseInt(e.target.value, 10);
    if (!Number.isFinite(raw)) return;
    draftHeroSpotlight.maxItems = Math.max(1, Math.min(10, raw));
    if (draftHeroSpotlight.mode === 'manual') renderSpotlightManualLists();
    renderSpotlightPreviewStrip();
  });
  $('spotlight-max-input')?.addEventListener('blur', (e) => {
    draftHeroSpotlight = normalizeHeroSpotlightConfig(draftHeroSpotlight);
    e.target.value = String(draftHeroSpotlight.maxItems);
    renderSpotlightPreviewStrip();
  });

  $('spotlight-interval-input')?.addEventListener('input', (e) => {
    const raw = parseInt(e.target.value, 10);
    if (!Number.isFinite(raw)) return;
    draftHeroSpotlight.intervalSeconds = Math.max(3, Math.min(30, raw));
    renderSpotlightPreviewStrip();
  });
  $('spotlight-interval-input')?.addEventListener('blur', (e) => {
    draftHeroSpotlight = normalizeHeroSpotlightConfig(draftHeroSpotlight);
    e.target.value = String(draftHeroSpotlight.intervalSeconds);
    renderSpotlightPreviewStrip();
  });

  $('spotlight-cat-key-select')?.addEventListener('change', (e) => {
    draftHeroSpotlight.categoryKey = e.target.value;
    draftHeroSpotlight.categoryValue = '';
    renderSpotlightCategoryDropdowns();
    renderSpotlightPreviewStrip();
  });

  $('spotlight-cat-val-select')?.addEventListener('change', (e) => {
    draftHeroSpotlight.categoryValue = e.target.value || '';
    renderSpotlightPreviewStrip();
  });

  $('spotlight-manual-search')?.addEventListener('input', () => {
    renderSpotlightManualLists();
  });

  $('spotlight-manual-clear-btn')?.addEventListener('click', () => {
    draftHeroSpotlight.manualIds = [];
    spotlightManualDirty = true;
    renderSpotlightManualLists();
    renderSpotlightPreviewStrip();
  });

  $('spotlights-modal-save')?.addEventListener('click', async () => {
    const saveBtn = $('spotlights-modal-save');
    const statusEl = $('spotlight-modal-status');
    if (statusEl) {
      statusEl.hidden = true;
      statusEl.textContent = '';
      statusEl.classList.remove('is-error', 'is-success');
    }

    const liveMode = $('spotlight-mode-select')?.value || draftHeroSpotlight.mode;
    const liveCatVal = $('spotlight-cat-val-select') ? $('spotlight-cat-val-select').value : draftHeroSpotlight.categoryValue;
    draftHeroSpotlight = normalizeHeroSpotlightConfig({
      ...draftHeroSpotlight,
      mode: liveMode,
      maxItems: $('spotlight-max-input')?.value,
      intervalSeconds: $('spotlight-interval-input')?.value,
      categoryKey: $('spotlight-cat-key-select')?.value || draftHeroSpotlight.categoryKey,
      categoryValue: String(liveCatVal ?? '').replace(/\s*\(\d+\)\s*$/, '').trim(),
      manualIds: liveMode === 'manual' ? draftHeroSpotlight.manualIds : [],
    });

    hpConfig.heroSpotlight = draftHeroSpotlight;
    markHpDirty(true);

    if (liveMode === 'manual' && spotlightManualDirty && catalogMovies.length) {
      const manualKeySet = new Set(draftHeroSpotlight.manualIds.map((x) => String(x).trim()));
      const syncTasks = catalogMovies
        .filter((m) => {
          const inManual = getMovieIdentityKeys(m).some((k) => manualKeySet.has(k));
          return Boolean(m.isFeatured) !== inManual;
        })
        .map((m) => {
          const targetId = m._id || m.slug;
          const inManual = getMovieIdentityKeys(m).some((k) => manualKeySet.has(k));
          return adminFetch(`/api/v1/movies/${encodeURIComponent(targetId)}`, {
            method: 'PUT',
            credentials: 'include',
            body: JSON.stringify({ isFeatured: inManual, isHero: inManual }),
          }).catch(() => null);
        });
      if (syncTasks.length) {
        await Promise.allSettled(syncTasks);
      }
    }

    const saveRes = await saveHomePageConfigAdmin(saveBtn);
    if (saveBtn) saveBtn.textContent = 'Apply & Save Live';
    if (!saveRes?.ok) {
      if (statusEl) {
        statusEl.textContent = saveRes?.error || 'Could not save Hero Spotlight settings. Verify your admin session and try again.';
        statusEl.classList.add('is-error');
        statusEl.hidden = false;
      }
      return;
    }
    await loadCatalog();
    closeModal();
  });
}

function initHomePageBuilder() {
  initManageSpotlightsModal();
  const addRowBtn = $('hp-add-row-btn');
  const saveBtn = $('hp-save-btn');
  const resetBtn = $('hp-reset-btn');
  const heroToggle = $('hp-hero-toggle-btn');
  const genreToggle = $('hp-genre-toggle-btn');
  const footerToggle = $('hp-footer-toggle-btn');
  const footerAddBtn = $('hp-footer-add-btn');
  const manageSpotlightsBtn = $('hp-hero-manage-btn');

  heroToggle?.addEventListener('click', () => {
    hpConfig.showHero = !(hpConfig.showHero !== false);
    markHpDirty(true);
    renderHpVisibilityControls();
  });

  genreToggle?.addEventListener('click', () => {
    hpConfig.showGenreBar = !(hpConfig.showGenreBar !== false);
    markHpDirty(true);
    renderHpVisibilityControls();
  });

  footerToggle?.addEventListener('click', () => {
    hpConfig.showFooter = !(hpConfig.showFooter !== false);
    markHpDirty(true);
    renderHpVisibilityControls();
  });

  const getLanguageChoices = () => {
    const existing = new Set((hpConfig.navLanguages || []).map((l) => l.toLowerCase()));
    const moviePools = collectCatalogFilterPools(catalogMovies);
    const peoplePools = collectPeoplePools(adminAllPeoplePool);
    const combined = mergeUniqueStrings(moviePools.languages, peoplePools.languages).sort((a, b) => a.localeCompare(b));
    return combined
      .filter((lang) => !existing.has(lang.toLowerCase()))
      .map((lang) => ({
        label: lang,
        value: lang,
        category: moviePools.languages.some((l) => l.toLowerCase() === lang.toLowerCase()) ? 'Catalog' : 'People',
      }));
  };

  const addLangValue = (rawVal) => {
    const clean = String(rawVal || '').trim();
    if (!clean) return;
    if (!Array.isArray(hpConfig.navLanguages)) hpConfig.navLanguages = [];
    if (hpConfig.navLanguages.length >= NAV_LANGUAGE_SLOT_LIMIT) {
      showToast(`Hover Languages bar is full (${NAV_LANGUAGE_SLOT_LIMIT}/${NAV_LANGUAGE_SLOT_LIMIT}). Remove one with ✕ first.`, true);
      return;
    }
    if (!hpConfig.navLanguages.some((l) => l.toLowerCase() === clean.toLowerCase())) {
      hpConfig.navLanguages.push(clean);
      hpConfig.dismissedNavLanguages = (hpConfig.dismissedNavLanguages || []).filter((k) => k !== clean.toLowerCase());
      markHpDirty(true);
      renderHpNavLanguagesEditor();
    }
  };

  const addLangBtn = $('hp-add-lang-btn');
  addLangBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    openHpSearchPopover(addLangBtn, {
      searchPlaceholder: 'Search published DB languages...',
      items: getLanguageChoices(),
      emptyText: (catalogMovies.length || adminAllPeoplePool.length) ? 'No unused languages in published catalog' : 'Publish movies/series first',
      allowCustom: false,
      onSelect: (item) => addLangValue(item.value),
    });
  });

  footerAddBtn?.addEventListener('click', () => {
    const newItem = {
      id: `custom-${Date.now()}`,
      label: 'New Link',
      mode: 'modal',
      url: '#info',
      visible: true,
      modalTitle: 'New Information',
      modalContent: '',
    };
    hpConfig.footerLinks.push(newItem);
    markHpDirty(true);
    renderHpFooterEditor();
    openFooterItemEditModal(newItem, renderHpFooterEditor);
  });

  manageSpotlightsBtn?.addEventListener('click', () => {
    openManageSpotlightsModal();
  });

  addRowBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    const existingKeys = new Set(
      hpConfig.rows.map((r) => `${r.type}:${String(r.value || r.key).toLowerCase()}`)
    );

    const choices = [
      { label: '+ Create New Genre...', value: '__create_new_genre__', category: 'New Genre' },
      { label: '+ Create New Industry...', value: '__create_new_industry__', category: 'New Industry' },
    ];
    BUILTIN_HOME_ROWS.forEach((b) => {
      if (!existingKeys.has(`${b.type}:${b.key.toLowerCase()}`)) {
        choices.push({
          label: b.key === 'trending' ? '🔥 Trending' : b.title,
          value: `builtin:${b.key}`,
          category: 'Built-in',
          rowDef: { ...b },
        });
      }
    });

    getAllAvailableGenresList().forEach((g) => {
      if (!existingKeys.has(`genre:${g.toLowerCase()}`)) {
        choices.push({
          label: g,
          value: `genre:${g}`,
          category: 'Genre',
          rowDef: {
            id: `genre:${g.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`,
            type: 'genre',
            key: g,
            value: g,
            title: g,
            subtitle: `Top ${g} titles`,
          },
        });
      }
    });

    FILM_INDUSTRIES.forEach((ind) => {
      if (!existingKeys.has(`industry:${ind.toLowerCase()}`)) {
        choices.push({
          label: ind,
          value: `industry:${ind}`,
          category: 'Industry',
          rowDef: {
            id: `industry:${ind.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`,
            type: 'industry',
            key: ind,
            value: ind,
            title: ind,
            subtitle: `Featured ${ind} releases`,
          },
        });
      }
    });

    openHpSearchPopover(addRowBtn, {
      searchPlaceholder: 'Search genre, industry, or section...',
      items: choices,
      emptyText: 'No more rows available',
      onSelect: async (item) => {
        if (item.value === '__create_new_genre__' || item.value === '__create_new_industry__') {
          const cat = item.value === '__create_new_genre__' ? 'genre' : 'industry';
          const created = await promptCreateTaxonomyValue(cat);
          if (created) {
            hpConfig.rows.push({
              id: `${cat}:${created.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`,
              type: cat,
              key: created,
              value: created,
              title: created,
              subtitle: cat === 'industry' ? `Featured ${created} releases` : `Top ${created} titles`,
            });
            markHpDirty(true);
            renderHpRowsEditor();
          }
          return;
        }
        hpConfig.rows.push(item.rowDef);
        markHpDirty(true);
        renderHpRowsEditor();
      },
    });
  });

  saveBtn?.addEventListener('click', () => saveHomePageConfigAdmin(saveBtn));

  resetBtn?.addEventListener('click', () => {
    hpConfig = cloneDefaultHomePageConfig();
    markHpDirty(true);
    renderHpBuilderAll();
    showToast('Reset to default Home Page layout (click Save to apply live).');
  });

  loadHomePageConfigAdmin();
}

function initAdminTabs() {
  const tabHomepage = $('tab-homepage-btn');
  const tabMovies = $('tab-movies-btn');
  const tabPeople = $('tab-people-btn');
  const secHomepage = $('section-homepage');
  const secMovies = $('section-movies');
  const secPeople = $('section-people');

  if (!tabMovies || !tabPeople || !secMovies || !secPeople) return;

  const activateTab = (tabName, updateUrl = true) => {
    const isHome = tabName === 'homepage' && tabHomepage && secHomepage;
    const isPeople = tabName === 'people';
    const isMovies = !isHome && !isPeople;

    tabHomepage?.classList.toggle('is-active', isHome);
    tabHomepage?.setAttribute('aria-selected', String(isHome));
    tabMovies.classList.toggle('is-active', isMovies);
    tabMovies.setAttribute('aria-selected', String(isMovies));
    tabPeople.classList.toggle('is-active', isPeople);
    tabPeople.setAttribute('aria-selected', String(isPeople));

    if (secHomepage) secHomepage.hidden = !isHome;
    secMovies.hidden = !isMovies;
    secPeople.hidden = !isPeople;

    if (updateUrl && !new URLSearchParams(window.location.search).has('edit')) {
      const url = isHome
        ? 'admin.html?tab=homepage'
        : isPeople
          ? 'admin.html?tab=people'
          : 'admin.html';
      history.replaceState({ adminView: 'dashboard', tab: tabName }, '', url);
    }

    if (isPeople) loadPeople();
    if (isHome) {
      loadHomePageConfigAdmin();
      requestAnimationFrame(() => {
        const activeSlot = $('hp-social-editor-slot');
        if (activeSlot) {
          const cwLeft = activeSlot.closest('.hp-row-skeleton__header')?.querySelector('.hp-row-skeleton__left') || null;
          syncHpSocialCapacity(activeSlot, cwLeft, $('hp-add-social-btn'), $('hp-social-capacity-badge'));
        }
      });
    }
  };

  tabHomepage?.addEventListener('click', () => activateTab('homepage'));
  tabMovies.addEventListener('click', () => activateTab('movies'));
  tabPeople.addEventListener('click', () => activateTab('people'));

  const initialTab = new URLSearchParams(window.location.search).get('tab');
  if (initialTab === 'homepage') activateTab('homepage', false);
  else if (initialTab === 'people') activateTab('people', false);
}

async function refreshAdminAllPeoplePool() {
  try {
    const res = await fetch(`${API_BASE}/api/v1/people?limit=1000`);
    if (!res.ok) return;
    const json = await res.json();
    adminAllPeoplePool = Array.isArray(json.data) ? json.data : [];
    refreshAllTaxonomyDropdowns();
    renderHpPeoplePillsEditor();
  } catch {}
}

function buildAdminPeopleSkeletonRows(count = 6) {
  const frag = document.createDocumentFragment();
  for (let i = 0; i < count; i++) {
    const tr = document.createElement('tr');
    tr.className = 'admin-skeleton-row';
    tr.setAttribute('aria-hidden', 'true');
    tr.innerHTML = `
      <td>
        <div class="table-person-cell">
          <div class="person-thumb-fallback skeleton-shimmer" style="width:40px;height:40px;"></div>
          <div class="person-cell-info" style="flex:1;min-width:120px;">
            <div class="admin-skel-bar skeleton-shimmer" style="width:65%;margin-bottom:6px;"></div>
            <div class="admin-skel-bar skeleton-shimmer" style="width:40%;height:10px;"></div>
          </div>
        </div>
      </td>
      <td><div class="admin-skel-bar skeleton-shimmer" style="width:82px;"></div></td>
      <td><div class="admin-skel-bar skeleton-shimmer" style="width:94px;"></div></td>
      <td><div class="admin-skel-bar skeleton-shimmer" style="width:74px;"></div></td>
      <td class="col-actions"><div class="admin-skel-bar skeleton-shimmer" style="width:110px;margin-left:auto;"></div></td>
    `;
    frag.appendChild(tr);
  }
  return frag;
}

async function loadPeople() {
  const tableBody = $('people-table-body');
  if (tableBody) {
    atomicSwapChildren(tableBody, buildAdminPeopleSkeletonRows(6));
  }

  const q = $('people-search-input')?.value.trim() || '';
  const role = $('people-role-select')?.value.trim() || '';
  const industry = $('people-industry-select')?.value.trim() || '';
  const photo = $('people-photo-select')?.value.trim() || '';
  const sort = $('people-sort-select')?.value || 'name';

  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (role) params.set('role', role);
  if (industry) params.set('industry', industry);
  if (photo) params.set('photo', photo);
  if (sort) params.set('sort', sort);
  params.set('limit', '1000');

  try {
    const res = await fetch(`${API_BASE}/api/v1/people?${params.toString()}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    adminPeopleList = Array.isArray(json.data) ? json.data : [];

    if (!q && !role && !industry && !photo) {
      adminAllPeoplePool = adminPeopleList;
      refreshAllTaxonomyDropdowns();
      renderHpPeoplePillsEditor();
    }

    const badge = $('people-count-badge');
    const tabBadge = $('people-tab-count');
    if (badge) badge.textContent = String(adminPeopleList.length);
    if (tabBadge) tabBadge.textContent = String(adminPeopleList.length);

    renderPeopleTable();
  } catch (err) {
    if (tableBody) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 5;
      td.style.cssText = 'text-align:center; padding:24px; color:var(--accent-red);';
      td.textContent = `Failed to load people: ${err.message}`;
      tr.appendChild(td);
      atomicSwapChildren(tableBody, [tr]);
    }
  }
}

function renderPeopleTable() {
  const tableBody = $('people-table-body');
  if (!tableBody) return;

  if (!adminPeopleList.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 5;
    td.style.cssText = 'text-align:center; padding:24px; color:var(--text-muted);';
    td.textContent = 'No people match the selected criteria.';
    tr.appendChild(td);
    atomicSwapChildren(tableBody, [tr]);
    return;
  }

  const tpl = document.createElement('template');
  tpl.innerHTML = adminPeopleList.map((p) => {
    const initial = (p.name || '?').charAt(0).toUpperCase();
    const roles = Array.isArray(p.roles) && p.roles.length ? p.roles : ['actor'];
    const rolesHtml = roles.map((r) => `<span class="person-role-tag">${escapeHtml(r)}</span>`).join('');
    const missingPhotoHtml = !p.profileUrl
      ? `<span class="badge-missing-photo" title="No profile photo set">⚠ Missing Photo</span>`
      : '';
    const industry = p.industry || 'Hollywood';
    const countryRaw = String(p.country || '').trim();
    const countryDisplay = countryRaw && countryRaw.toUpperCase() !== 'N/A'
      ? (formatCountryWithFlags(countryRaw) || countryRaw)
      : 'N/A';
    const lang = p.language || 'English';
    const count = Array.isArray(p.movies) ? p.movies.length : 0;
    const movieTitles = Array.isArray(p.movies) ? p.movies.map((m) => m.title).join(', ') : '';
    const isWebpDone = isWebpOptimizedUrl(p.profileUrl);

    const avatarHtml = p.profileUrl
      ? `<img class="person-thumb-circle" src="${p.profileUrl}" alt="${escapeHtml(p.name)}" loading="lazy" onerror="this.style.display='none'; if(this.nextElementSibling) this.nextElementSibling.style.display='flex';">
         <div class="person-thumb-fallback" style="display:none;" aria-hidden="true">${initial}</div>`
      : `<div class="person-thumb-fallback" aria-hidden="true">${initial}</div>`;

    return `
      <tr data-slug="${p.slug}">
        <td>
          <div class="table-person-cell">
            ${avatarHtml}
            <div class="person-cell-info">
              <span class="person-cell-name">${escapeHtml(p.name)}</span>
              <div class="person-cell-roles">${rolesHtml}${missingPhotoHtml}</div>
            </div>
          </div>
        </td>
        <td>
          <span class="person-industry-tag">${escapeHtml(industry)}</span>
        </td>
        <td>
          <div style="font-size:0.8125rem; color:var(--text-main);">${escapeHtml(countryDisplay)}</div>
          <div style="font-size:0.75rem; color:var(--text-muted);">${escapeHtml(lang)}</div>
        </td>
        <td>
          <span class="person-titles-badge" title="${escapeHtml(movieTitles || 'No linked titles')}">
            🎬 ${count} ${count === 1 ? 'Title' : 'Titles'}
          </span>
        </td>
        <td class="col-actions">
          <div style="display:flex; gap:6px; justify-content:flex-end;">
            <button type="button" class="btn btn--glass admin-btn-sm btn-edit-person" data-slug="${p.slug}" title="Edit person info and photo URL">
              Edit
            </button>
            <button type="button" class="btn btn--glass admin-btn-sm btn-edit-photo" data-slug="${p.slug}" title="Edit or replace profile photo URL">
              📷 Photo
            </button>
            <button type="button" class="btn btn--glass admin-btn-sm btn-opt-person ${isWebpDone ? 'is-webp-done' : 'is-webp-pending'}" data-slug="${p.slug}" data-webp-status="${isWebpDone ? 'done' : 'pending'}" title="${isWebpDone ? 'Photo is already optimized as WebP' : 'Not WebP yet — click to optimize'}">
              ${isWebpDone ? '✓ WebP' : '⚡ WebP'}
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  // Attach button events before atomic DOM swap
  tpl.content.querySelectorAll('.btn-edit-person').forEach((btn) => {
    btn.addEventListener('click', () => {
      const slug = btn.dataset.slug;
      const person = adminPeopleList.find((p) => p.slug === slug);
      if (person) openPersonModal(person);
    });
  });

  tpl.content.querySelectorAll('.btn-edit-photo').forEach((btn) => {
    btn.addEventListener('click', () => {
      const slug = btn.dataset.slug;
      const person = adminPeopleList.find((p) => p.slug === slug);
      if (person) {
        openPersonModal(person);
        setTimeout(() => $('person-edit-photo-input')?.focus(), 80);
      }
    });
  });

  tpl.content.querySelectorAll('.btn-opt-person').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const slug = btn.dataset.slug;
      const person = adminPeopleList.find((p) => p.slug === slug);
      if (!person) return;
      if (!person.profileUrl) {
        showToast(`No photo URL set for ${person.name}. Click Edit to add one.`, true);
        return;
      }
      btn.disabled = true;
      btn.textContent = '⏳';
      try {
        const res = await adminFetch('/api/v1/images/optimize-rehost', {
          method: 'POST',
          body: JSON.stringify({
            url: person.profileUrl,
            type: 'person',
            targetId: person.slug,
            targetField: 'profileUrl',
            entityType: 'person',
          }),
        });
        if (res.optimizedUrl) {
          person.profileUrl = res.optimizedUrl;
        }
        syncWebpButtonStatus(btn, person.profileUrl, {
          doneText: '✓ WebP',
          pendingText: '⚡ WebP',
          doneTitle: 'Photo is already optimized as WebP',
          pendingTitle: 'Not WebP yet — click to optimize',
        });
        showToast(`⚡ Photo optimized to WebP! Saved ${res.savingsPercent}% bandwidth.`);
        await loadPeople();
      } catch (err) {
        showToast(`Optimization failed: ${err.message}`, true);
      } finally {
        btn.disabled = false;
        syncWebpButtonStatus(btn, person.profileUrl, {
          doneText: '✓ WebP',
          pendingText: '⚡ WebP',
          doneTitle: 'Photo is already optimized as WebP',
          pendingTitle: 'Not WebP yet — click to optimize',
        });
      }
    });
  });

  atomicSwapChildren(tableBody, tpl.content);
}

function openPersonModal(person) {
  currentEditingPerson = person;
  const modal = $('admin-person-modal');
  if (!modal) return;

  const nameInput = $('person-edit-name-input');
  const photoInput = $('person-edit-photo-input');
  const rolesInput = $('person-edit-roles-input');
  const industrySelect = $('person-edit-industry-select');
  const countryInput = $('person-edit-country-input');
  const langInput = $('person-edit-lang-input');
  const bioInput = $('person-edit-bio-input');
  const avatarImg = $('person-edit-avatar-img');
  const avatarFallback = $('person-edit-avatar-fallback');
  const optMsg = $('person-edit-opt-msg');

  if (nameInput) nameInput.value = person.name || '';
  if (photoInput) photoInput.value = person.profileUrl || '';
  if (rolesInput) rolesInput.value = Array.isArray(person.roles) ? person.roles.join(', ') : 'actor';

  const renderPersonRolePresets = () => {
    const wrap = $('person-roles-presets');
    if (!wrap) return;
    wrap.innerHTML = '';
    const currentRoles = (rolesInput?.value || '').split(',').map((r) => r.trim().toLowerCase()).filter(Boolean);
    const currentSet = new Set(currentRoles);
    const dbRoles = collectPeoplePools(adminAllPeoplePool).roles.map((r) => r.value);
    const roleOptions = mergeUniqueStrings(['actor', 'actress', 'director', 'writer', 'producer'], dbRoles, currentRoles);

    roleOptions.forEach((roleVal) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isOn = currentSet.has(roleVal.toLowerCase());
      btn.className = `taxonomy-chip-btn${isOn ? ' is-active' : ''}`;
      btn.textContent = roleVal;
      btn.addEventListener('click', () => {
        const nextList = (rolesInput?.value || '').split(',').map((r) => r.trim()).filter(Boolean);
        const idx = nextList.findIndex((r) => r.toLowerCase() === roleVal.toLowerCase());
        if (idx >= 0) nextList.splice(idx, 1);
        else nextList.push(roleVal);
        if (rolesInput) rolesInput.value = nextList.join(', ');
        renderPersonRolePresets();
      });
      wrap.appendChild(btn);
    });

    attachInlineCustomPillAdder(wrap, '+ Add Custom Role', 'e.g. Stunt Coordinator', (customRole) => {
      const nextList = (rolesInput?.value || '').split(',').map((r) => r.trim()).filter(Boolean);
      if (!nextList.some((r) => r.toLowerCase() === customRole.toLowerCase())) {
        nextList.push(customRole);
      }
      if (rolesInput) rolesInput.value = nextList.join(', ');
      renderPersonRolePresets();
    });
  };
  renderPersonRolePresets();
  if (rolesInput) rolesInput.oninput = renderPersonRolePresets;

  if (industrySelect) {
    refreshAllTaxonomyDropdowns();
    industrySelect.value = person.industry || 'Hollywood';
    industrySelect._glassSync?.();
  }
  const customIndWrap = $('person-industry-custom-wrap');
  if (customIndWrap) { customIndWrap.hidden = true; customIndWrap.innerHTML = ''; }
  if (countryInput) {
    attachSearchableCountryPicker(countryInput, { multi: true, placeholder: 'Select country...' });
    countryInput.value = person.country || '';
    countryInput._countrySync?.();
  }
  if (langInput) langInput.value = person.language || 'English';
  if (bioInput) bioInput.value = person.bio || '';
  if (optMsg) optMsg.style.display = 'none';

  const personOptBtn = $('person-edit-optimize-btn');
  const updateAvatar = () => {
    const url = photoInput?.value.trim() || '';
    syncWebpButtonStatus(personOptBtn, url, {
      doneText: '✓ WebP Ready',
      pendingText: '⚡ Optimize WebP',
      doneTitle: 'Photo is already optimized as WebP',
      pendingTitle: 'Not WebP yet — click to convert & re-host',
    });
    if (url && (url.startsWith('http') || url.startsWith('/'))) {
      if (avatarImg) {
        avatarImg.src = url;
        avatarImg.style.display = 'block';
        avatarImg.onerror = () => {
          avatarImg.style.display = 'none';
          if (avatarFallback) {
            avatarFallback.textContent = (nameInput?.value || '?').charAt(0).toUpperCase();
            avatarFallback.style.display = 'flex';
          }
        };
      }
      if (avatarFallback) avatarFallback.style.display = 'none';
    } else {
      if (avatarImg) avatarImg.style.display = 'none';
      if (avatarFallback) {
        avatarFallback.textContent = (nameInput?.value || '?').charAt(0).toUpperCase();
        avatarFallback.style.display = 'flex';
      }
    }
  };

  updateAvatar();
  if (photoInput) photoInput.oninput = updateAvatar;

  modal.showModal();
}

function initPersonModal() {
  const modal = $('admin-person-modal');
  if (!modal) return;

  attachSearchableCountryPicker($('person-edit-country-input'), {
    multi: true,
    placeholder: 'Select country...',
  });

  $('person-modal-close')?.addEventListener('click', () => modal.close());
  $('person-modal-cancel')?.addEventListener('click', () => modal.close());
  bindDialogBackdropClose(modal, () => modal.close());

  $('person-industry-custom-btn')?.addEventListener('click', () => {
    toggleInlineCustomWrap($('person-industry-custom-btn'), $('person-industry-custom-wrap'), 'Custom industry / origin...', (val) => {
      const sel = $('person-edit-industry-select');
      if (sel) {
        if (!Array.from(sel.options).some((o) => o.value.toLowerCase() === val.toLowerCase())) {
          const opt = document.createElement('option');
          opt.value = val;
          opt.textContent = val;
          sel.appendChild(opt);
        }
        sel.value = val;
        sel._glassSync?.();
      }
    });
  });

  // Optimize & Re-host Button in Person Edit Modal
  $('person-edit-optimize-btn')?.addEventListener('click', async () => {
    const photoInput = $('person-edit-photo-input');
    const url = photoInput?.value.trim();
    if (!url) {
      showToast('Please enter a photo URL to optimize.', true);
      return;
    }
    const btn = $('person-edit-optimize-btn');
    btn.disabled = true;
    btn.textContent = '⏳ Optimizing...';
    const optMsg = $('person-edit-opt-msg');
    if (optMsg) optMsg.style.display = 'none';

    try {
      const res = await adminFetch('/api/v1/images/optimize-rehost', {
        method: 'POST',
        body: JSON.stringify({
          url,
          type: 'person',
          targetId: currentEditingPerson?.slug,
          targetField: 'profileUrl',
          entityType: 'person',
        }),
      });

      if (res.optimizedUrl) {
        photoInput.value = res.optimizedUrl;
        if (currentEditingPerson) currentEditingPerson.profileUrl = res.optimizedUrl;
        const avatarImg = $('person-edit-avatar-img');
        if (avatarImg) {
          avatarImg.src = res.optimizedUrl;
          avatarImg.style.display = 'block';
        }
        if (optMsg) {
          optMsg.textContent = `⚡ Optimized to WebP! Saved ${res.savingsPercent}% (${Math.round((res.sizeBytes || 0)/1024)} KB on ${res.storage.toUpperCase()})`;
          optMsg.style.display = 'block';
        }
        showToast(`Photo optimized to WebP (${res.savingsPercent}% smaller)!`);
      }
    } catch (err) {
      showToast(`Optimization failed: ${err.message}`, true);
    } finally {
      btn.disabled = false;
      syncWebpButtonStatus(btn, photoInput?.value.trim() || '', {
        doneText: '✓ WebP Ready',
        pendingText: '⚡ Optimize WebP',
        doneTitle: 'Photo is already optimized as WebP',
        pendingTitle: 'Not WebP yet — click to convert & re-host',
      });
    }
  });

  // Save Person Changes
  $('person-modal-save')?.addEventListener('click', async () => {
    if (!currentEditingPerson) return;
    const name = $('person-edit-name-input')?.value.trim();
    if (!name) {
      showToast('Name is required.', true);
      return;
    }

    const payload = {
      name,
      profileUrl: $('person-edit-photo-input')?.value.trim() || '',
      roles: $('person-edit-roles-input')?.value.split(',').map((r) => r.trim()).filter(Boolean),
      industry: $('person-edit-industry-select')?.value || 'Hollywood',
      country: $('person-edit-country-input')?.value.trim() || '',
      language: $('person-edit-lang-input')?.value.trim() || 'English',
      bio: $('person-edit-bio-input')?.value.trim() || '',
    };

    const saveBtn = $('person-modal-save');
    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving...';

    try {
      await adminFetch(`/api/v1/people/${encodeURIComponent(currentEditingPerson.slug || currentEditingPerson._id)}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });

      showToast(`Updated profile for ${name}.`);
      modal.close();
      await loadPeople();
      await refreshAdminAllPeoplePool();
      if (!hpHasUnsaved) await loadHomePageConfigAdmin();
    } catch (err) {
      showToast(`Save failed: ${err.message}`, true);
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = 'Save Person Changes';
    }
  });
}

function initWelcomePopupEditor() {
  const openBtn = $('admin-welcome-popup-btn');
  const modal = $('admin-welcome-modal');
  const card = $('wp-wysiwyg-card');
  if (!modal || !card) return;

  let draft = normalizeWelcomePopupConfig(DEFAULT_WELCOME_POPUP);
  let activeInlineCommit = null;

  const syncPreview = () => {
    const enabledToggle = $('wp-enabled-toggle');
    const enabledLabel = $('wp-enabled-label');
    if (enabledToggle) {
      enabledToggle.classList.toggle('is-on', Boolean(draft.enabled));
      enabledToggle.setAttribute('aria-pressed', String(Boolean(draft.enabled)));
    }
    if (enabledLabel) enabledLabel.textContent = draft.enabled ? 'Popup: ON' : 'Popup: OFF';

    const bindVisBtn = (id, key) => {
      const b = $(id);
      if (!b) return;
      b.classList.toggle('is-on', Boolean(draft[key]));
      b.setAttribute('aria-pressed', String(Boolean(draft[key])));
    };
    bindVisBtn('wp-graphic-toggle', 'showGraphic');
    bindVisBtn('wp-protip-toggle', 'showProTip');
    bindVisBtn('wp-never-toggle', 'showNeverAgain');

    const vBadge = $('wp-version-badge');
    if (vBadge) vBadge.textContent = `v${draft.version || 1}`;

    $('wp-preview-graphic')?.classList.toggle('wp-section-hidden-preview', !draft.showGraphic);
    $('wp-preview-protip')?.classList.toggle('wp-section-hidden-preview', !draft.showProTip);
    $('wp-preview-never-wrap')?.classList.toggle('wp-section-hidden-preview', !draft.showNeverAgain);

    const setField = (field, val) => {
      const el = card.querySelector(`[data-wp-field="${field}"]`);
      if (!el || el.querySelector('input, textarea')) return;
      if (field === 'messageHtml') {
        el.innerHTML = formatWelcomeMessageHtml(val);
      } else {
        el.textContent = val;
      }
    };
    setField('icon', draft.icon);
    setField('titlePrefix', draft.titlePrefix);
    setField('titleHighlight', draft.titleHighlight);
    setField('messageHtml', draft.messageHtml);
    setField('proTipTitle', draft.proTipTitle);
    setField('proTipText', draft.proTipText);
    setField('ctaText', draft.ctaText);
    setField('neverAgainLabel', draft.neverAgainLabel);
  };

  card.querySelectorAll('[data-wp-field]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (el.querySelector('input, textarea')) return;
      if (activeInlineCommit) activeInlineCommit();

      const field = el.dataset.wpField;
      const isMulti = field === 'messageHtml' || field === 'proTipText';
      const input = document.createElement(isMulti ? 'textarea' : 'input');
      if (!isMulti) input.type = 'text';
      input.className = isMulti ? 'wp-inline-textarea' : 'wp-inline-input';
      input.value = draft[field] || '';

      el.innerHTML = '';
      el.appendChild(input);
      input.focus();
      input.select?.();

      let done = false;
      const commit = () => {
        if (done) return;
        done = true;
        if (activeInlineCommit === commit) activeInlineCommit = null;
        const clean = String(input.value || '').trim();
        if (clean) draft[field] = clean;
        syncPreview();
      };
      activeInlineCommit = commit;

      input.addEventListener('blur', commit);
      input.addEventListener('keydown', (ke) => {
        if (ke.key === 'Escape') {
          ke.stopPropagation();
          done = true;
          if (activeInlineCommit === commit) activeInlineCommit = null;
          syncPreview();
        } else if (ke.key === 'Enter' && (!isMulti || ke.ctrlKey || ke.metaKey)) {
          ke.preventDefault();
          commit();
        }
      });
    });
  });

  $('wp-enabled-toggle')?.addEventListener('click', () => {
    draft.enabled = !draft.enabled;
    syncPreview();
  });
  $('wp-graphic-toggle')?.addEventListener('click', () => {
    draft.showGraphic = !draft.showGraphic;
    syncPreview();
  });
  $('wp-protip-toggle')?.addEventListener('click', () => {
    draft.showProTip = !draft.showProTip;
    syncPreview();
  });
  $('wp-never-toggle')?.addEventListener('click', () => {
    draft.showNeverAgain = !draft.showNeverAgain;
    syncPreview();
  });

  const openEditor = () => {
    draft = normalizeWelcomePopupConfig(hpConfig?.welcomePopup || DEFAULT_WELCOME_POPUP);
    setInlineStatus($('wp-modal-status'), '');
    syncPreview();
    if (!modal.open) modal.showModal();
  };

  openBtn?.addEventListener('click', openEditor);
  $('wp-modal-close')?.addEventListener('click', () => modal.close());
  $('wp-modal-cancel')?.addEventListener('click', () => modal.close());
  bindDialogBackdropClose(modal, () => modal.close());

  $('wp-modal-save')?.addEventListener('click', async () => {
    if (activeInlineCommit) activeInlineCommit();
    const saveBtn = $('wp-modal-save');
    const prevText = saveBtn?.textContent || 'Save & Publish Popup';
    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving...';
    }
    setInlineStatus($('wp-modal-status'), '');

    const prevVer = Number(hpConfig?.welcomePopup?.version) || 1;
    const nextPopup = normalizeWelcomePopupConfig({ ...draft, version: prevVer + 1 });
    const prevPopup = hpConfig.welcomePopup;
    hpConfig.welcomePopup = nextPopup;

    try {
      const payload = normalizeHomePageConfig(hpConfig);
      const res = await adminFetch('/api/v1/homepage-config', {
        method: 'PUT',
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      if (!res || !res.data) throw new Error(res?.error || 'Failed to save Welcome Popup.');
      hpConfig = normalizeHomePageConfig(res.data);
      renderAdminWelcomeBtn();
      showToast(`Welcome Popup saved (v${hpConfig.welcomePopup.version}) — ${hpConfig.welcomePopup.enabled ? 'ON' : 'OFF'}.`);
      modal.close();
    } catch (err) {
      hpConfig.welcomePopup = prevPopup;
      renderAdminWelcomeBtn();
      setInlineStatus($('wp-modal-status'), `Save failed: ${err.message}`, 'error');
    } finally {
      if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.textContent = prevText;
      }
    }
  });
}

function initBackupModal() {
  const openBtn = $('admin-backup-btn');
  const modal = $('admin-backup-modal');
  if (!modal) return;

  let backupEnabled = false;
  const formatBytes = (b) => {
    const n = Number(b) || 0;
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  };

  const syncToggleUi = () => {
    const t = $('backup-enabled-toggle');
    const lbl = $('backup-enabled-label');
    if (t) {
      t.classList.toggle('is-on', backupEnabled);
      t.setAttribute('aria-pressed', String(backupEnabled));
    }
    if (lbl) lbl.textContent = backupEnabled ? 'Auto-Backup: ON' : 'Auto-Backup: OFF';
  };

  const renderBackupState = (data) => {
    const s = data?.settings || {};
    const list = Array.isArray(data?.backups) ? data.backups : [];
    backupEnabled = Boolean(s.enabled);
    syncToggleUi();

    if ($('backup-path-input')) $('backup-path-input').value = s.backupPath || '';
    if ($('backup-retention-input')) $('backup-retention-input').value = String(s.retentionCount || 5);
    if ($('backup-interval-input')) $('backup-interval-input').value = String(s.intervalHours || 24);

    const statusBox = $('backup-last-status');
    if (statusBox) {
      const when = s.lastBackupAt ? new Date(s.lastBackupAt).toLocaleString() : 'Never';
      const fileTxt = s.lastBackupFile ? ` • ${s.lastBackupFile} (${formatBytes(s.lastBackupSizeBytes)})` : '';
      statusBox.textContent = `Last run: ${s.lastBackupStatus || 'Never run'} • ${when}${fileTxt}`;
    }

    const listEl = $('backup-files-list');
    if (listEl) {
      listEl.innerHTML = '';
      if (!list.length) {
        const empty = document.createElement('div');
        empty.className = 'backup-file-sub';
        empty.textContent = 'No .zip backups found in configured backup directory yet.';
        listEl.appendChild(empty);
      } else {
        list.forEach((item) => {
          const row = document.createElement('div');
          row.className = 'backup-file-row';
          row.innerHTML = `
            <div class="backup-file-meta">
              <span class="backup-file-name"></span>
              <span class="backup-file-sub"></span>
            </div>
            <button type="button" class="btn btn--glass btn--xs backup-restore-item-btn">Restore</button>
          `;
          row.querySelector('.backup-file-name').textContent = item.name;
          row.querySelector('.backup-file-sub').textContent = `${formatBytes(item.sizeBytes)} • ${new Date(item.modifiedAt).toLocaleString()}`;
          row.querySelector('.backup-restore-item-btn').addEventListener('click', async () => {
            const ok = await confirmAction('Restore Site From Backup', `Replace current catalog, people, homepage config, and uploads using "${item.name}"?`);
            if (!ok) return;
            await runRestoreRequest({ filename: item.name });
          });
          listEl.appendChild(row);
        });
      }
    }
  };

  const loadBackupStatus = async () => {
    try {
      const res = await adminFetch('/api/v1/backup/status');
      renderBackupState(res.data || {});
    } catch (err) {
      setInlineStatus($('backup-modal-status'), `Failed to load backup status: ${err.message}`, 'error');
    }
  };

  const runRestoreRequest = async ({ file = null, filename = '' } = {}) => {
    const statusEl = $('backup-modal-status');
    setInlineStatus(statusEl, 'Restoring site from archive...', 'success');
    try {
      let res;
      if (file) {
        const fd = new FormData();
        fd.append('backup', file);
        res = await fetch(`${API_BASE}/api/v1/backup/restore`, {
          method: 'POST',
          credentials: 'include',
          body: fd,
        });
      } else {
        res = await fetch(`${API_BASE}/api/v1/backup/restore`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ filename }),
        });
      }
      const json = await res.json().catch(() => ({}));
      if (res.status === 401) {
        handleUnauthorizedSession(json.error || 'Authentication required.');
        return;
      }
      if (!res.ok) throw new Error(json.error || `Restore failed (${res.status})`);
      setInlineStatus(statusEl, json.message || 'Site restored successfully!', 'success');
      showToast(json.message || 'Site restored successfully!');
      await Promise.all([loadCatalog(), loadPeople(), loadHomePageConfigAdmin()]);
      await loadBackupStatus();
    } catch (err) {
      setInlineStatus(statusEl, err.message, 'error');
      showToast(err.message, true);
    }
  };

  openBtn?.addEventListener('click', async () => {
    setInlineStatus($('backup-modal-status'), '');
    if (!modal.open) modal.showModal();
    await loadBackupStatus();
  });
  $('backup-modal-close')?.addEventListener('click', () => modal.close());
  bindDialogBackdropClose(modal, () => modal.close());

  $('backup-enabled-toggle')?.addEventListener('click', () => {
    backupEnabled = !backupEnabled;
    syncToggleUi();
  });

  $('backup-save-settings-btn')?.addEventListener('click', async () => {
    const btn = $('backup-save-settings-btn');
    if (btn) btn.disabled = true;
    try {
      const payload = {
        enabled: backupEnabled,
        backupPath: $('backup-path-input')?.value.trim() || '',
        retentionCount: Number($('backup-retention-input')?.value) || 5,
        intervalHours: Number($('backup-interval-input')?.value) || 24,
      };
      const res = await adminFetch('/api/v1/backup/settings', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      renderBackupState(res.data || {});
      setInlineStatus($('backup-modal-status'), 'Backup settings saved.', 'success');
      showToast('Backup settings saved.');
    } catch (err) {
      setInlineStatus($('backup-modal-status'), err.message, 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  $('backup-run-now-btn')?.addEventListener('click', async () => {
    const btn = $('backup-run-now-btn');
    const prev = btn?.textContent || '⚡ Run Server Backup Now';
    if (btn) { btn.disabled = true; btn.textContent = 'Running...'; }
    setInlineStatus($('backup-modal-status'), '');
    try {
      const res = await adminFetch('/api/v1/backup/run', { method: 'POST' });
      renderBackupState(res.data || {});
      setInlineStatus($('backup-modal-status'), res.message || 'Backup completed.', 'success');
      showToast(res.message || 'Server backup completed.');
    } catch (err) {
      setInlineStatus($('backup-modal-status'), err.message, 'error');
      showToast(err.message, true);
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = prev; }
    }
  });

  $('backup-download-btn')?.addEventListener('click', async () => {
    const btn = $('backup-download-btn');
    const prev = btn?.textContent || '⬇ Download Full Backup (.zip)';
    if (btn) { btn.disabled = true; btn.textContent = 'Preparing .zip...'; }
    try {
      const res = await fetch(`${API_BASE}/api/v1/backup/download`, { credentials: 'include' });
      if (res.status === 401) {
        handleUnauthorizedSession('Authentication required.');
        return;
      }
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || `Download failed (${res.status})`);
      }
      const blob = await res.blob();
      const disp = res.headers.get('content-disposition') || '';
      const nameMatch = disp.match(/filename="([^"]+)"/i);
      const fname = nameMatch ? nameMatch[1] : `cinehub-backup-${Date.now()}.zip`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fname;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      showToast(`Downloading ${fname}`);
    } catch (err) {
      showToast(err.message, true);
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = prev; }
    }
  });

  $('backup-restore-upload-btn')?.addEventListener('click', async () => {
    const fileInput = $('backup-restore-file');
    const file = fileInput?.files?.[0];
    if (!file) {
      showToast('Select a .zip backup file first.', true);
      return;
    }
    const ok = await confirmAction('Restore Site From Backup', `Replace current catalog titles, people, homepage config, and uploads using "${file.name}"?`);
    if (!ok) return;
    await runRestoreRequest({ file });
    if (fileInput) fileInput.value = '';
  });
}

// ─── Bootstrap ───────────────────────────────────────────────────────────────
function initAdmin() {
  initLoginGate();
  loadCatalog();
  loadCustomTaxonomyAdmin();

  // Initialize Navigation Tabs, Home Page Builder & People Manager
  initAdminTabs();
  initHomePageBuilder();
  initPersonModal();
  initWelcomePopupEditor();
  initBackupModal();

  // Header AdBlock & Brave Shields Hard Wall Toggle
  renderAdminWelcomeBtn();
  renderAdminAdblockToggle();
  $('admin-adblock-toggle-btn')?.addEventListener('click', async () => {
    const btn = $('admin-adblock-toggle-btn');
    if (!btn || btn.disabled) return;
    const prevEnabled = Boolean(hpConfig?.adBlockWallEnabled);
    const nextEnabled = !prevEnabled;
    hpConfig.adBlockWallEnabled = nextEnabled;
    renderAdminAdblockToggle();
    btn.disabled = true;
    try {
      const payload = normalizeHomePageConfig(hpConfig);
      const res = await adminFetch('/api/v1/homepage-config', {
        method: 'PUT',
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      if (!res || !res.data) {
        throw new Error(res?.error || 'Failed to save AdBlock Wall setting.');
      }
      hpConfig = normalizeHomePageConfig(res.data);
      renderAdminAdblockToggle();
      showToast(
        hpConfig.adBlockWallEnabled
          ? 'AdBlock & Brave Shields Hard Wall turned ON.'
          : 'AdBlock Wall turned OFF.'
      );
    } catch (err) {
      hpConfig.adBlockWallEnabled = prevEnabled;
      renderAdminAdblockToggle();
      showToast(`Could not update AdBlock Wall: ${err.message}`, true);
    } finally {
      btn.disabled = false;
    }
  });

  // Import to Movie Catalog Button
  $('import-movie-btn')?.addEventListener('click', () => {
    openVisualEditor(null);
  });

  // Initialize Visual Editor Components
  initInlineEditing();
  initBadgeDropdowns();
  initUrlModal();
  initStreamModal();
  initVisualEditorTopbar();
  initAdminTaxonomyControls();
  initAdminFiltersPopover();
  enhanceAllGlassSelects(document);
  enableVerticalEdgeAutoScroll({
    guardKey: '_adminVerticalEdgeScrollEnabled',
    dragOrModalSelector: '.is-dragging, dialog[open], .country-picker__menu',
    extraInteractiveSelectors: [
      '.is-editing',
      '.skeleton-dropdown-badge',
      '.skeleton-dropdown-menu',
      '.editor-lookup',
      '.editor-toggle-switch',
      '#admin-filters-popover',
      '#admin-filters-wrap',
    ],
    getScrollContainer: () => {
      if (document.body.classList.contains('editor-open')) {
        const overlay = $('skeleton-editor-overlay');
        if (overlay && !overlay.hidden) return overlay;
      }
      return null;
    },
    pauseWhen: () => {
      const loginOverlay = $('admin-login-overlay');
      return Boolean(loginOverlay && !loginOverlay.classList.contains('is-hidden') && !loginOverlay.hidden);
    },
  });

  // Browser Back / Forward navigation inside Admin CMS (stays on Admin Dashboard)
  window.addEventListener('popstate', () => {
    const params = new URLSearchParams(window.location.search);
    const editId = params.get('edit');
    if (!editId) {
      editorPushedHistory = false;
      if (!$('skeleton-editor-overlay')?.hidden) {
        closeVisualEditor(false);
      }
      return;
    }
    if (editId === 'new') {
      openVisualEditor(null, true);
      return;
    }
    const matched = catalogMovies.find((m) => m._id === editId || m.slug === editId);
    if (matched) openVisualEditor(matched, true);
  });

  // Catalog Table Controls
  $('table-filter-input')?.addEventListener('input', renderCatalogTable);
  $('clear-all-btn')?.addEventListener('click', clearAllMovies);

  // People Table Controls
  $('people-search-input')?.addEventListener('input', () => loadPeople());
  $('people-role-select')?.addEventListener('change', () => loadPeople());
  $('people-industry-select')?.addEventListener('change', () => loadPeople());
  $('people-photo-select')?.addEventListener('change', () => loadPeople());
  $('people-sort-select')?.addEventListener('change', () => loadPeople());
  $('people-sync-btn')?.addEventListener('click', async () => {
    const btn = $('people-sync-btn');
    btn.disabled = true;
    btn.textContent = '↻ Syncing...';
    try {
      const res = await adminFetch('/api/v1/people/sync', { method: 'POST' });
      showToast(`Database synced: ${res.count} people indexed.`);
      await loadPeople();
      await refreshAdminAllPeoplePool();
      if (!hpHasUnsaved) await loadHomePageConfigAdmin();
    } catch (err) {
      showToast(`Sync failed: ${err.message}`, true);
    } finally {
      btn.disabled = false;
      btn.textContent = '↻ Re-Sync Database';
    }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initAdmin);
} else {
  initAdmin();
}

