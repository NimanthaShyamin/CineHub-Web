/**
 * Cinehub Shared Pure UI Utilities (Node + Browser ESM Safe)
 * Phase 11 — Step 11.2A: Zero top-level window/document access so server routes
 * importing homepage-defaults.js run cleanly in Node.js.
 */

/**
 * Escapes HTML special characters to prevent XSS in template strings.
 */
export function escapeHtml(str = '') {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Formats an ISO/date input into a short localized date label.
 */
export function formatDate(dateInput) {
  try {
    const d = new Date(dateInput);
    if (Number.isNaN(d.getTime())) return 'Recently';
    return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  } catch {
    return 'Recently';
  }
}

/**
 * Converts text into a URL-safe lowercase hyphenated slug.
 */
export function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

/**
 * Zero-CLS Atomic Container Swap: locks rendered height before swapping
 * off-DOM DocumentFragment/Node children via replaceChildren(), releasing on next frames.
 */
export function atomicSwapChildren(container, nodesOrFragment, { preserveHeight = true, fade = false } = {}) {
  if (!container) return;
  if (container._clsRaf1) cancelAnimationFrame(container._clsRaf1);
  if (container._clsRaf2) cancelAnimationFrame(container._clsRaf2);
  container._clsRaf1 = null;
  container._clsRaf2 = null;

  if (preserveHeight && container.isConnected) {
    const currentH = container.offsetHeight;
    container.style.minHeight = currentH > 0 ? `${currentH}px` : '';
  } else {
    container.style.minHeight = '';
  }

  const nodes = [];
  if (typeof DocumentFragment !== 'undefined' && nodesOrFragment instanceof DocumentFragment) {
    nodes.push(...Array.from(nodesOrFragment.childNodes));
    container.replaceChildren(nodesOrFragment);
  } else if (Array.isArray(nodesOrFragment)) {
    nodes.push(...nodesOrFragment);
    container.replaceChildren(...nodesOrFragment);
  } else if (nodesOrFragment) {
    nodes.push(nodesOrFragment);
    container.replaceChildren(nodesOrFragment);
  } else {
    container.replaceChildren();
  }

  const isLowData =
    typeof document !== 'undefined' &&
    Boolean(
      document.body?.classList?.contains('low-data-mode') ||
      document.documentElement?.classList?.contains('low-data-mode') ||
      document.body?.dataset?.lowData === 'true'
    );

  if (fade && !isLowData) {
    nodes.forEach((n) => {
      if (n && n.nodeType === 1) n.classList.add('cls-swap-enter');
    });
  }

  if (preserveHeight && container.style.minHeight && typeof requestAnimationFrame === 'function') {
    container._clsRaf1 = requestAnimationFrame(() => {
      container._clsRaf1 = null;
      container._clsRaf2 = requestAnimationFrame(() => {
        container._clsRaf2 = null;
        container.style.minHeight = '';
      });
    });
  } else {
    container.style.minHeight = '';
  }
}

/**
 * Rebuilds <select> options cleanly while preserving current or specified selection
 * and syncing enhanced GlassSelect UI state. Supports plain string arrays or { value, label } items.
 */
export function populateSelectWithOptions(
  selectEl,
  options = [],
  allLabel = 'All',
  selectedValue = undefined,
  { defaultValue = '', labelFormatter = null, createLabel = '' } = {}
) {
  if (!selectEl) return;
  const targetVal = selectedValue !== undefined && selectedValue !== null
    ? String(selectedValue)
    : selectEl.value;

  const frag = document.createDocumentFragment();
  const defOpt = document.createElement('option');
  defOpt.value = defaultValue;
  defOpt.textContent = allLabel;
  frag.appendChild(defOpt);

  if (createLabel) {
    const createOpt = document.createElement('option');
    createOpt.value = '__create_new__';
    createOpt.textContent = createLabel;
    frag.appendChild(createOpt);
  }

  (Array.isArray(options) ? options : []).forEach((entry) => {
    const isObj = entry && typeof entry === 'object';
    const val = isObj ? String(entry.value ?? '') : String(entry ?? '');
    const rawLabel = isObj ? String(entry.label ?? val) : val;
    const opt = document.createElement('option');
    opt.value = val;
    opt.textContent = typeof labelFormatter === 'function' ? labelFormatter(rawLabel) : rawLabel;
    frag.appendChild(opt);
  });

  selectEl.replaceChildren(frag);
  if (targetVal && targetVal !== '__create_new__' && Array.from(selectEl.options).some((o) => o.value === targetVal)) {
    selectEl.value = targetVal;
  }
  selectEl._glassSync?.();
}

// ─── Shared Decoded Image Cache & Cross-Rail Visibility Sync ─────────────────
export const decodedImageCache = new Set();
const failedImageUrls = new Set();
const inFlightImageDecodes = new Map();

/**
 * Marks every matching <img> across all rails/containers as loaded and eager-bound
 * so horizontal overflow-x carousels reuse Chromium's decoded bitmap instantly.
 */
export function markImagesLoadedByUrl(url) {
  const cleanUrl = String(url || '').trim();
  if (!cleanUrl) return;
  failedImageUrls.delete(cleanUrl);
  decodedImageCache.add(cleanUrl);

  if (typeof document === 'undefined') return;
  document.querySelectorAll('img').forEach((img) => {
    const rawAttr = String(img.getAttribute('src') || '').trim();
    if (rawAttr === cleanUrl || img.currentSrc === cleanUrl || img.src === cleanUrl) {
      if (img.loading === 'lazy') img.loading = 'eager';
      img.classList.add('is-loaded');
      img.dataset.imgLoaded = 'true';
      if (img.style.opacity === '0') img.style.opacity = '';
    }
  });
}

function applyImageFallback(img, fallbackUrl = '') {
  if (!img) return;
  const cleanFallback = String(fallbackUrl || '').trim();
  if (cleanFallback && img.getAttribute('src') !== cleanFallback) {
    img.setAttribute('src', cleanFallback);
  }
  img.classList.add('is-loaded');
  img.dataset.imgLoaded = cleanFallback ? 'fallback' : 'error';
  if (img.style.opacity === '0') img.style.opacity = '';
}

/**
 * Pre-fetches and decodes an image URL once, sharing a single in-flight promise
 * and syncing all matching DOM <img> nodes on completion.
 */
export function loadAndDecodeImage(url) {
  const cleanUrl = String(url || '').trim();
  if (!cleanUrl) return Promise.resolve(false);
  if (decodedImageCache.has(cleanUrl)) {
    markImagesLoadedByUrl(cleanUrl);
    return Promise.resolve(true);
  }
  if (failedImageUrls.has(cleanUrl)) return Promise.resolve(false);
  if (typeof Image === 'undefined') return Promise.resolve(false);
  if (inFlightImageDecodes.has(cleanUrl)) return inFlightImageDecodes.get(cleanUrl);

  const task = new Promise((resolve) => {
    const loader = new Image();
    loader.decoding = 'async';
    loader.onload = () => {
      const done = () => {
        markImagesLoadedByUrl(cleanUrl);
        inFlightImageDecodes.delete(cleanUrl);
        resolve(true);
      };
      if (typeof loader.decode === 'function') {
        loader.decode().catch(() => {}).finally(done);
      } else {
        done();
      }
    };
    loader.onerror = () => {
      failedImageUrls.add(cleanUrl);
      inFlightImageDecodes.delete(cleanUrl);
      resolve(false);
    };
    loader.src = cleanUrl;
  });

  inFlightImageDecodes.set(cleanUrl, task);
  return task;
}

/**
 * Synchronizes an <img> element with decodedImageCache and attaches safe
 * load/error handlers so cached or cross-rail URLs never stall or hide at opacity 0.
 */
export function syncImageDecodedState(img, fallbackUrl = '') {
  if (!img || typeof document === 'undefined') return;
  const src = String(img.getAttribute('src') || '').trim();
  if (!src) return;

  if (decodedImageCache.has(src) || (img.complete && img.naturalWidth > 0)) {
    markImagesLoadedByUrl(src);
    return;
  }
  if (failedImageUrls.has(src) || (img.complete && img.naturalWidth === 0 && img.dataset.imgManagedSrc === src)) {
    applyImageFallback(img, fallbackUrl);
    return;
  }

  if (img.dataset.imgManagedSrc === src) return;
  img.dataset.imgManagedSrc = src;

  img.addEventListener('load', () => {
    const currentSrc = String(img.getAttribute('src') || src).trim();
    markImagesLoadedByUrl(currentSrc);
  }, { once: true });

  img.addEventListener('error', () => {
    failedImageUrls.add(src);
    applyImageFallback(img, fallbackUrl);
  }, { once: true });
}
