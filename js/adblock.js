/**
 * Cinehub Dual-Vector Adblock Detection & First-Party Proxy Abstraction
 * Rules 1, 2, 5 & 6 Compliant
 * Combines DOM bait element inspection with network probing,
 * graceful non-intrusive modal handling, and proxy routing hooks.
 */

const SESSION_DISMISSED_KEY = 'cinehub_adblock_dismissed';
let proxyRoutingActive = false;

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
  // Internal API endpoints should always communicate direct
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
  const resolvedUrl = proxyUrl(url);
  return fetch(resolvedUrl, options);
}

/**
 * Vector 1: DOM Bait Check
 * Inspects off-screen dummy element with known ad selectors
 * @returns {boolean}
 */
export function checkDomBait() {
  let bait = document.getElementById('ad-bait-slot');
  let dynamicallyCreated = false;

  if (!bait) {
    bait = document.createElement('div');
    bait.id = 'ad-bait-slot';
    bait.className = 'adsbox pub_300x250 ad-banner doubleclick';
    bait.style.cssText =
      'position:absolute!important;left:-9999px!important;top:-9999px!important;width:1px!important;height:1px!important;pointer-events:none!important;opacity:0.01!important;';
    bait.setAttribute('aria-hidden', 'true');
    document.body.appendChild(bait);
    dynamicallyCreated = true;
  }

  const style = window.getComputedStyle(bait);
  const isBlocked =
    style.display === 'none' ||
    style.visibility === 'hidden' ||
    bait.offsetHeight === 0 ||
    bait.offsetParent === null;

  if (dynamicallyCreated && bait.parentNode) {
    bait.parentNode.removeChild(bait);
  }

  return isBlocked;
}

/**
 * Vector 2: Network Probe (with Offline Guard)
 * Probes a standard ad route to verify network-level blocking
 * @returns {Promise<boolean>}
 */
export async function checkNetworkProbe() {
  // Offline guard: never trigger false positives during offline testing
  if (!navigator.onLine) return false;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 2500);

  try {
    await fetch('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js', {
      method: 'HEAD',
      mode: 'no-cors',
      cache: 'no-store',
      signal: controller.signal
    });
    clearTimeout(timeoutId);
    return false;
  } catch (err) {
    clearTimeout(timeoutId);
    if (err.name === 'AbortError') {
      // Timeout is inconclusive; do not trigger false positive
      return false;
    }
    return true;
  }
}

/**
 * Shows the non-intrusive adblock advisory dialog
 */
function showAdblockAdvisory() {
  const modal = document.getElementById('adblock-modal');
  if (!modal || typeof modal.showModal !== 'function') return;

  modal.showModal();

  const dismissBtn = document.getElementById('adblock-dismiss-btn');
  const handleDismiss = () => {
    try {
      sessionStorage.setItem(SESSION_DISMISSED_KEY, 'true');
    } catch {
      // Handle private browsing limitations
    }
    modal.close();
  };

  if (dismissBtn) {
    dismissBtn.addEventListener('click', handleDismiss, { once: true });
  }

  // Dismiss when clicking the modal backdrop
  modal.addEventListener(
    'click',
    (e) => {
      if (e.target === modal) {
        handleDismiss();
      }
    },
    { once: true }
  );
}

/**
 * Initializes dual-vector adblock detection and activates proxy readiness if blocked
 */
export async function initAdblockDetection() {
  try {
    if (sessionStorage.getItem(SESSION_DISMISSED_KEY) === 'true') {
      return;
    }
  } catch {
    // Continue
  }

  // Execute Vector 1 (DOM inspection)
  const domBlocked = checkDomBait();

  // Execute Vector 2 (Network probe)
  const netBlocked = await checkNetworkProbe();

  if (domBlocked || netBlocked) {
    console.info(
      '%c[Cinehub Proxy]%c Adblocker detected (DOM: ' +
        domBlocked +
        ', Net: ' +
        netBlocked +
        '). First-party streaming proxy fallback armed.',
      'color: #fb9202; font-weight: bold;',
      'color: #f3f4f6;'
    );

    // Arm proxy readiness
    setProxyMode(true);

    // Show non-intrusive advisory dialog
    showAdblockAdvisory();
  }
}

