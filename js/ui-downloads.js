/**
 * Cinehub Multi-Platform Download Modal & Card Renderer
 * Renders Telegram, Google Drive, Mega, UsersDrive, MediaFire & Direct/Custom links cleanly.
 */

import { inferDownloadPlatform } from './catalog.js';
import { escapeHtml } from './ui-utils.js';

export const PLATFORM_META = Object.freeze({
  telegram: {
    key: 'telegram',
    label: 'Telegram',
    subtitle: 'Instant Channel / Bot Mirror',
    badgeClass: 'dl-plat--telegram',
    iconSvg: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 2L11 13"></path><path d="M22 2L15 22l-4-9-9-4 20-7z"></path></svg>',
  },
  gdrive: {
    key: 'gdrive',
    label: 'Google Drive',
    subtitle: 'High-Speed Cloud Mirror',
    badgeClass: 'dl-plat--gdrive',
    iconSvg: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 3 20 17 16 20 8 20 4 17 12 3"></polygon><line x1="8.5" y1="14" x2="19" y2="14"></line></svg>',
  },
  mega: {
    key: 'mega',
    label: 'Mega',
    subtitle: 'Encrypted NZ Storage',
    badgeClass: 'dl-plat--mega',
    iconSvg: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"></circle><path d="M7.5 15.5V8.5l4.5 4.2 4.5-4.2v7"></path></svg>',
  },
  usersdrive: {
    key: 'usersdrive',
    label: 'UsersDrive',
    subtitle: 'Fast Cloud Hosting',
    badgeClass: 'dl-plat--usersdrive',
    iconSvg: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"></path></svg>',
  },
  mediafire: {
    key: 'mediafire',
    label: 'MediaFire',
    subtitle: 'Direct File Host',
    badgeClass: 'dl-plat--mediafire',
    iconSvg: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"></path></svg>',
  },
  direct: {
    key: 'direct',
    label: 'Direct Download',
    subtitle: 'Direct HTTP Mirror',
    badgeClass: 'dl-plat--direct',
    iconSvg: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>',
  },
  custom: {
    key: 'custom',
    label: 'Custom Mirror',
    subtitle: 'External Mirror Link',
    badgeClass: 'dl-plat--custom',
    iconSvg: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path></svg>',
  },
});

export function normalizeSafeDownloadUrl(rawUrl = '') {
  const clean = String(rawUrl || '').trim();
  if (!clean) return '';
  if (clean.startsWith('/') && !clean.startsWith('//')) return clean;
  try {
    const parsed = new URL(clean);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
  } catch {
    return '';
  }
  return '';
}

export function getDownloadPlatformMeta(entry) {
  const key = inferDownloadPlatform(entry?.platform, entry?.url);
  const meta = PLATFORM_META[key] || PLATFORM_META.direct;
  const displayLabel = String(entry?.label || '').trim() || meta.label;
  return { ...meta, displayLabel };
}

export function buildDownloadOptionAnchor(entry) {
  const safeUrl = normalizeSafeDownloadUrl(entry?.url);
  if (!safeUrl) return null;

  const meta = getDownloadPlatformMeta(entry);
  const quality = String(entry?.quality || '1080p').trim() || '1080p';
  const size = String(entry?.size || '').trim();

  const a = document.createElement('a');
  a.href = safeUrl;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.className = `download-platform-card ${meta.badgeClass}`;
  a.setAttribute('aria-label', `${meta.displayLabel} — ${quality}${size ? ` (${size})` : ''}`);

  a.innerHTML = `
    <div class="download-platform-card__icon">${meta.iconSvg}</div>
    <div class="download-platform-card__body">
      <div class="download-platform-card__name">${escapeHtml(meta.displayLabel)}</div>
      <div class="download-platform-card__meta">
        <span class="dl-pill dl-pill--quality">${escapeHtml(quality)}</span>
        ${size ? `<span class="dl-pill dl-pill--size">${escapeHtml(size)}</span>` : `<span class="dl-pill dl-pill--sub">${escapeHtml(meta.subtitle)}</span>`}
      </div>
    </div>
    <span class="download-platform-card__cta" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
        <polyline points="7 10 12 15 17 10"></polyline>
        <line x1="12" y1="15" x2="12" y2="3"></line>
      </svg>
    </span>
  `;
  return a;
}

let downloadModalInitialized = false;

export function initDownloadModal() {
  if (downloadModalInitialized || typeof document === 'undefined') return;
  const dialog = document.getElementById('download-options-modal');
  if (!dialog) return;
  downloadModalInitialized = true;

  const closeBtn = document.getElementById('download-modal-close');
  closeBtn?.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });
}

export function openDownloadModal(title = 'Download Options', downloads = [], subtitle = '') {
  if (typeof document === 'undefined') return;
  initDownloadModal();

  const dialog = document.getElementById('download-options-modal');
  const titleEl = document.getElementById('download-modal-title');
  const subEl = document.getElementById('download-modal-subtitle');
  const listEl = document.getElementById('download-modal-list');
  if (!dialog || !listEl) return;

  const rawTitle = String(title || 'Download Options').trim();
  let resolvedHeading = rawTitle;
  let resolvedSub = String(subtitle || '').trim();
  if (!resolvedSub && rawTitle.includes(' — ')) {
    const parts = rawTitle.split(' — ');
    resolvedHeading = parts[0].trim();
    resolvedSub = parts.slice(1).join(' — ').trim();
  }

  if (titleEl) titleEl.textContent = resolvedHeading;
  if (subEl) {
    subEl.textContent = resolvedSub || 'Select a download mirror below';
    subEl.hidden = false;
  }

  const validDownloads = (Array.isArray(downloads) ? downloads : [])
    .map(buildDownloadOptionAnchor)
    .filter(Boolean);

  if (!validDownloads.length) {
    const empty = document.createElement('div');
    empty.className = 'download-modal__empty';
    empty.textContent = 'No download mirrors available for this selection yet.';
    listEl.replaceChildren(empty);
  } else {
    const frag = document.createDocumentFragment();
    validDownloads.forEach((node) => frag.appendChild(node));
    listEl.replaceChildren(frag);
  }

  if (!dialog.open && typeof dialog.showModal === 'function') {
    dialog.showModal();
  }
}
