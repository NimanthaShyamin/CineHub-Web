/**
 * Cinehub Client Guard (AdBlock & Brave Shields Hard Wall) + First-Party Proxy Abstraction
 * Rules 1, 2, 5 & 6 Compliant
 * Features:
 *   - Strictly controlled by DB-persisted `adBlockWallEnabled` (default false)
 *   - Admin dashboard is never blocked
 *   - 4 independent real-blocking probes (network probes only when navigator.onLine === true):
 *       1) Local EasyList Bait Script Probe (`/ads/prebid-ads.js`)
 *       2) Non-surrogated Third-Party Ad Network Probes (Google AdService, PubMatic, Advertising.com)
 *       3) Surrogate / Fake `200 OK` Script Detection (`adsbygoogle.js` timing + API signature)
 *       4) Cosmetic DOM Bait Check (`adsbox pub_300x250 text-ad banner_ad ad-unit`)
 *   - Brave Browser (`navigator.brave.isBrave()`) tailored Lion instructions ONLY when blocked
 *   - True non-dismissible full-screen wall + MutationObserver tamper guard + scroll/playback lock
 */

const WALL_ID = 'cinehub-adblock-wall';
const BAIT_CLASSES = 'adsbox pub_300x250 text-ad banner_ad ad-unit';

const THIRD_PARTY_AD_ENDPOINTS = [
  'https://adservice.google.com/adsid/integrator.js',
  'https://ads.pubmatic.com/AdServer/js/pwt/156011/prebid.js',
  'https://pixel.advertising.com/ups/55953/sync',
];

let proxyRoutingActive = false;
let wallRequired = false;
let wallMounted = false;
let lastIsBrave = false;
let mutationObserver = null;
let keyGuardBound = false;
let observerPauseGuard = false;

/**
 * Enables or disables first-party reverse-proxy routing for external assets/streams
 * @param {boolean} enabled
 */
export function setProxyMode(enabled) {
  proxyRoutingActive = Boolean(enabled);
}

/**
 * Returns whether proxy routing mode is active
 * @returns {boolean}
 */
export function isProxyEnabled() {
  return proxyRoutingActive;
}

/**
 * Rewrites URLs to route through first-party proxy when active
 * @param {string} targetUrl
 * @param {boolean} forceProxy
 * @returns {string}
 */
export function proxyUrl(targetUrl, forceProxy = false) {
  if (!targetUrl) return '';
  if (targetUrl.includes('/api/v1/movies') || targetUrl.includes('/api/v1/admin')) {
    return targetUrl;
  }
  if (targetUrl.startsWith('/') && !forceProxy) {
    return targetUrl;
  }
  if (forceProxy || proxyRoutingActive) {
    return `/api/v1/proxy?url=${encodeURIComponent(targetUrl)}`;
  }
  return targetUrl;
}

/**
 * High-performance fetch wrapper ready for first-party domain proxying
 * @param {string} url
 * @param {RequestInit} options
 * @returns {Promise<Response>}
 */
export async function proxyFetch(url, options = {}) {
  return fetch(proxyUrl(url), options);
}

/**
 * Probe 4: EasyList Multi-Class Cosmetic DOM Bait Check
 * @returns {boolean}
 */
export function checkDomBait() {
  if (!document.body) return false;

  const inspectBait = (node) => {
    const style = window.getComputedStyle(node);
    return (
      !document.body.contains(node) ||
      style.display === 'none' ||
      style.visibility === 'hidden' ||
      parseFloat(style.opacity || '1') === 0 ||
      node.offsetHeight === 0 ||
      node.offsetWidth === 0 ||
      node.offsetParent === null
    );
  };

  let existingBlocked = false;
  const existingBait = document.getElementById('ad-bait-slot');
  if (existingBait) {
    existingBlocked = inspectBait(existingBait);
  }

  const probe = document.createElement('div');
  probe.className = BAIT_CLASSES;
  probe.setAttribute('aria-hidden', 'true');
  probe.innerHTML = '&nbsp;';
  probe.style.cssText =
    'position:absolute!important;left:-9999px!important;top:-9999px!important;width:2px!important;height:2px!important;pointer-events:none!important;opacity:0.05!important;';
  document.body.appendChild(probe);

  const probeBlocked = inspectBait(probe);
  if (probe.parentNode) probe.parentNode.removeChild(probe);

  return existingBlocked || probeBlocked;
}

/**
 * Probe 1: Local First-Party EasyList Script Bait (`/ads/prebid-ads.js`)
 * @returns {Promise<boolean>}
 */
export async function checkLocalBaitScript() {
  if (navigator.onLine === false || !document.head) return false;
  try {
    window.__cinehubAdBaitLoaded = false;
  } catch {}

  return new Promise((resolve) => {
    let settled = false;
    const script = document.createElement('script');
    script.async = true;
    script.src = `/ads/prebid-ads.js?t=${Date.now()}`;

    const cleanup = (blocked) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      if (script.parentNode) script.parentNode.removeChild(script);
      resolve(blocked);
    };

    const timeoutId = setTimeout(() => cleanup(false), 2500);
    script.onerror = () => cleanup(true);
    script.onload = () => cleanup(window.__cinehubAdBaitLoaded !== true);

    document.head.appendChild(script);
  });
}

async function isHomepageConfigReachable() {
  try {
    const controller = new AbortController();
    const tid = setTimeout(() => controller.abort(), 2000);
    const res = await fetch(`/api/v1/homepage-config?_ping=${Date.now()}`, {
      cache: 'no-store',
      signal: controller.signal,
    });
    clearTimeout(tid);
    return Boolean(res && res.ok);
  } catch {
    return false;
  }
}

/**
 * Probe 2: Non-Surrogated Third-Party Ad Network Probes (with Online + Backend Reachability Guard)
 * Returns the array of blocked endpoint URLs (empty if unblocked or offline).
 * @returns {Promise<string[]>}
 */
export async function checkNetworkProbe() {
  if (navigator.onLine === false) return [];

  const probeEndpoint = async (baseUrl) => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 2500);
    try {
      await fetch(`${baseUrl}?_ch=${Date.now()}`, {
        method: 'HEAD',
        mode: 'no-cors',
        cache: 'no-store',
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      return null;
    } catch (err) {
      clearTimeout(timeoutId);
      if (err && err.name === 'AbortError') return null;
      return baseUrl;
    }
  };

  const results = await Promise.all(THIRD_PARTY_AD_ENDPOINTS.map(probeEndpoint));
  const rawBlocked = results.filter(Boolean);
  if (!rawBlocked.length) return [];

  // Confirm internet/backend reachability before flagging third-party errors as blocker activity
  const backendUp = await isHomepageConfigReachable();
  return backendUp ? rawBlocked : [];
}

/**
 * Probe 3: Surrogate / Fake `200 OK` Script Detection (`adsbygoogle.js`)
 * Inspects Resource Timing payload sizes (`Timing-Allow-Origin: *` on AdSense) + API signature
 * to catch Brave Shields' silent `200 OK` / `data:` URI surrogate replacements.
 * @returns {Promise<boolean>}
 */
export async function checkSurrogateScriptProbe() {
  if (navigator.onLine === false || !document.head) return false;

  let prevVal;
  let hadPrev = false;
  try {
    if ('adsbygoogle' in window) {
      hadPrev = true;
      prevVal = window.adsbygoogle;
    }
    delete window.adsbygoogle;
  } catch {
    window.adsbygoogle = undefined;
  }

  return new Promise((resolve) => {
    let settled = false;
    const script = document.createElement('script');
    script.async = true;
    const probeSrc = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?_ch=${Date.now()}`;
    script.src = probeSrc;

    const cleanup = (blocked) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      if (script.parentNode) script.parentNode.removeChild(script);
      if (blocked && hadPrev && prevVal !== undefined && window.adsbygoogle === undefined) {
        try { window.adsbygoogle = prevVal; } catch {}
      }
      resolve(blocked);
    };

    const timeoutId = setTimeout(() => cleanup(false), 2500);
    script.onerror = () => cleanup(true);
    script.onload = () => {
      const ag = window.adsbygoogle;
      const missingApi = !ag || typeof ag.push !== 'function';
      let isEmptyNoop = false;
      try {
        if (ag && typeof ag.push === 'function') {
          const compactPush = Function.prototype.toString.call(ag.push).replace(/\s+/g, '');
          isEmptyNoop = !Array.isArray(ag) && (compactPush === 'function(){}' || compactPush === '()=>{}');
        }
      } catch {}

      let tinySurrogateTiming = false;
      try {
        if (typeof performance !== 'undefined' && typeof performance.getEntriesByName === 'function') {
          const entry = performance.getEntriesByName(script.src).pop();
          if (entry && entry.encodedBodySize < 1500 && entry.decodedBodySize < 1500) {
            tinySurrogateTiming = true;
          }
        }
      } catch {}

      cleanup(Boolean(missingApi || isEmptyNoop || tinySurrogateTiming));
    };

    document.head.appendChild(script);
  });
}

async function detectBraveBrowser() {
  try {
    if (navigator.brave && typeof navigator.brave.isBrave === 'function') {
      return Boolean(await navigator.brave.isBrave());
    }
  } catch {
    // Ignore unsupported navigator.brave calls
  }
  return false;
}

function pauseActiveMediaPlayback() {
  try {
    document.querySelectorAll('video, audio').forEach((media) => {
      if (typeof media.pause === 'function' && !media.paused) {
        media.pause();
      }
    });
  } catch {
    // Ignore media pause failures
  }
}

function lockPageScroll(locked) {
  const root = document.documentElement;
  const body = document.body;
  if (locked) {
    root?.classList.add('adblock-wall-locked');
    body?.classList.add('adblock-wall-locked');
  } else {
    root?.classList.remove('adblock-wall-locked');
    body?.classList.remove('adblock-wall-locked');
  }
}

function buildWallInstructions(isBrave) {
  if (isBrave) {
    return {
      badge: 'Brave Shields Active',
      title: 'Turn Off Brave Shields to Continue',
      subtitle: 'Brave Shields is currently blocking required ad-network checks on CineHub.',
      steps: [
        'Click the Brave Lion icon in the top-right corner of your address bar.',
        'Toggle the main Shields switch DOWN (Off) for this site.',
        'Click the Re-check button below once Shields is turned off.',
      ],
    };
  }
  return {
    badge: 'AdBlocker Detected',
    title: 'Disable Your AdBlocker to Continue',
    subtitle: 'CineHub requires your AdBlocker or content filter to be paused for this site.',
    steps: [
      'Open your AdBlock, uBlock Origin, or AdGuard extension in the browser toolbar.',
      'Pause blocking or allowlist CineHub for this domain (and disable private DNS ad filters if enabled).',
      'Click the Re-check button below once blocking is turned off.',
    ],
  };
}

async function runAllBlockingProbes(isBrave) {
  const domBaitBlocked = checkDomBait();
  const [localBaitBlocked, networkBlockedUrls, surrogateDetected] = await Promise.all([
    checkLocalBaitScript(),
    checkNetworkProbe(),
    checkSurrogateScriptProbe(),
  ]);

  const wallTriggered = Boolean(
    domBaitBlocked ||
    localBaitBlocked ||
    networkBlockedUrls.length > 0 ||
    surrogateDetected
  );

  console.info('[Cinehub Guard] Probe results:', {
    isBrave,
    domBaitBlocked,
    localBaitBlocked,
    networkBlockedUrls,
    surrogateDetected,
    wallTriggered,
  });

  return wallTriggered;
}

function buildWallElement(isBrave) {
  const copy = buildWallInstructions(isBrave);
  const overlay = document.createElement('div');
  overlay.id = WALL_ID;
  overlay.className = 'adblock-wall';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', 'adblock-wall-title');

  const stepsHtml = copy.steps.map((step, i) => `<li><span>${i + 1}</span>${step}</li>`).join('');

  overlay.innerHTML = `
    <div class="adblock-wall__card">
      <div class="adblock-wall__badge">${copy.badge}</div>
      <div class="adblock-wall__icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="38" height="38" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
          <line x1="12" y1="8" x2="12" y2="12"></line>
          <line x1="12" y1="16" x2="12.01" y2="16"></line>
        </svg>
      </div>
      <h2 id="adblock-wall-title" class="adblock-wall__title">${copy.title}</h2>
      <p class="adblock-wall__desc">${copy.subtitle}</p>
      <ol class="adblock-wall__steps">${stepsHtml}</ol>
      <p id="adblock-wall-status" class="adblock-wall__status" role="status" hidden></p>
      <div class="adblock-wall__actions">
        <button type="button" id="adblock-recheck-btn" class="btn btn--primary adblock-wall__btn">
          I've Disabled AdBlock — Re-check
        </button>
      </div>
    </div>
  `;

  const recheckBtn = overlay.querySelector('#adblock-recheck-btn');
  const statusEl = overlay.querySelector('#adblock-wall-status');
  recheckBtn?.addEventListener('click', async () => {
    if (!recheckBtn || recheckBtn.disabled) return;
    recheckBtn.disabled = true;
    const prevText = recheckBtn.textContent;
    recheckBtn.textContent = 'Checking blockers...';
    if (statusEl) {
      statusEl.hidden = true;
      statusEl.textContent = '';
    }

    const stillBlocked = await runAllBlockingProbes(lastIsBrave);
    if (!stillBlocked) {
      wallRequired = false;
      setProxyMode(false);
      unmountHardWall();
      return;
    }

    recheckBtn.disabled = false;
    recheckBtn.textContent = prevText;
    if (statusEl) {
      statusEl.textContent = isBrave
        ? 'Brave Shields is still blocking requests. Toggle Shields DOWN for this site, then click Re-check.'
        : 'Blocking is still active. Please pause or whitelist CineHub, then click Re-check.';
      statusEl.hidden = false;
    }
  });

  return overlay;
}

function handleEscapeKeyGuard(e) {
  if (!wallRequired || !wallMounted) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    e.stopImmediatePropagation();
  }
}

function attachTamperGuard() {
  if (mutationObserver || !document.body) return;
  mutationObserver = new MutationObserver(() => {
    if (observerPauseGuard || !wallRequired) return;
    const existing = document.getElementById(WALL_ID);
    const bodyLocked = document.body?.classList.contains('adblock-wall-locked');
    const hiddenByTamper =
      existing &&
      (existing.hidden ||
        existing.style.display === 'none' ||
        existing.style.visibility === 'hidden' ||
        existing.style.opacity === '0' ||
        existing.parentElement !== document.body);

    if (!existing || hiddenByTamper || !bodyLocked) {
      observerPauseGuard = true;
      try {
        mountHardWall(lastIsBrave);
      } finally {
        observerPauseGuard = false;
      }
    }
  });

  mutationObserver.observe(document.body, {
    childList: true,
    subtree: false,
    attributes: true,
    attributeFilter: ['class', 'style'],
  });
}

function detachTamperGuard() {
  if (mutationObserver) {
    mutationObserver.disconnect();
    mutationObserver = null;
  }
}

function mountHardWall(isBrave) {
  if (!document.body) return;
  observerPauseGuard = true;
  try {
    const existing = document.getElementById(WALL_ID);
    if (existing) existing.remove();
    const wallEl = buildWallElement(isBrave);
    document.body.appendChild(wallEl);
    lockPageScroll(true);
    pauseActiveMediaPlayback();
    wallMounted = true;
  } finally {
    observerPauseGuard = false;
  }

  if (!keyGuardBound) {
    document.addEventListener('keydown', handleEscapeKeyGuard, true);
    keyGuardBound = true;
  }
  attachTamperGuard();
}

export function unmountHardWall() {
  wallMounted = false;
  detachTamperGuard();
  if (keyGuardBound) {
    document.removeEventListener('keydown', handleEscapeKeyGuard, true);
    keyGuardBound = false;
  }
  document.getElementById(WALL_ID)?.remove();
  lockPageScroll(false);
}

/**
 * Initializes 4-probe AdBlock & Brave Shields Hard Wall when enabled by Admin CMS config.
 * Never executes on Admin CMS pages or when `wallEnabled !== true`.
 * @param {{ wallEnabled?: boolean }} options
 */
export async function initClientGuard(options = {}) {
  const pathLower = String(window.location?.pathname || '').toLowerCase();
  if (pathLower.includes('admin')) {
    wallRequired = false;
    unmountHardWall();
    return false;
  }

  const wallEnabled = options?.wallEnabled === true;
  if (!wallEnabled) {
    wallRequired = false;
    setProxyMode(false);
    unmountHardWall();
    return false;
  }

  const isBrave = await detectBraveBrowser();
  lastIsBrave = isBrave;

  const isBlocked = await runAllBlockingProbes(isBrave);

  if (isBlocked) {
    wallRequired = true;
    setProxyMode(true);
    mountHardWall(isBrave);
    return true;
  }

  wallRequired = false;
  setProxyMode(false);
  unmountHardWall();
  return false;
}

export const initAdblockDetection = initClientGuard;
