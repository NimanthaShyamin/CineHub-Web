/**
 * Cinehub Low Data & GPU Optimization Engine
 * Rules 1, 5 & 6 Compliant
 * Manages Low Data Mode, localStorage persistence, Network Information API detection,
 * image poster resolution swapping, and CSS backdrop-filter GPU shedding.
 */

import { syncImageDecodedState } from './ui-utils.js';
import { getCanonicalMoviePoster } from './catalog.js';

const STORAGE_KEY = 'cinehub_low_data_mode';
let currentLowDataState = false;

/**
 * Returns current Low Data Mode status.
 * @returns {boolean}
 */
export function isLowDataMode() {
  return currentLowDataState;
}

/**
 * Swaps poster image sources between high-res and low-res / SVG placeholders
 * using the canonical poster helper while syncing decodedImageCache state.
 * @param {Document|HTMLElement} root
 */
export function applyDataModeToImages(root = document) {
  const images = root.querySelectorAll('img[data-src-normal][data-src-low]');
  images.forEach((img) => {
    if (img.classList.contains('hero__backdrop') && img.hidden) return;
    const targetSrc = getCanonicalMoviePoster(
      {
        posterNormal: img.getAttribute('data-src-normal'),
        posterLow: img.getAttribute('data-src-low'),
      },
      currentLowDataState
    );

    if (targetSrc && img.getAttribute('src') !== targetSrc) {
      img.src = targetSrc;
    }
    syncImageDecodedState(img);
  });
}

/**
 * Synchronizes UI controls, body GPU classes, image assets, and dispatches custom event.
 * @param {boolean} isLow
 * @param {boolean} persist
 */
export function setLowDataMode(isLow, persist = true) {
  currentLowDataState = Boolean(isLow);

  if (persist) {
    try {
      localStorage.setItem(STORAGE_KEY, currentLowDataState ? 'true' : 'false');
    } catch {
      // localStorage may fail in private browsing mode; handle gracefully
    }
  }

  // GPU Optimization: toggle class & data attribute cleanly across html and body
  document.documentElement.classList.toggle('low-data-mode', currentLowDataState);
  document.documentElement.dataset.lowData = currentLowDataState ? 'true' : 'false';
  document.body.classList.toggle('low-data-mode', currentLowDataState);

  // Update header toggle switch state & label
  const toggleBtn = document.getElementById('data-mode-toggle');
  const stateLabel = document.getElementById('data-mode-state');

  if (toggleBtn) {
    toggleBtn.setAttribute('aria-checked', currentLowDataState ? 'true' : 'false');
  }

  if (stateLabel) {
    stateLabel.textContent = currentLowDataState ? 'ON' : 'OFF';
  }

  // Swap poster resolutions
  applyDataModeToImages(document);

  // Notify other modules (e.g., player.js for HLS bitrate caps)
  window.dispatchEvent(
    new CustomEvent('cinehub:datamodechange', {
      detail: { lowData: currentLowDataState }
    })
  );
}

/**
 * Detects network constraints using Network Information API (saveData or 2G)
 * @returns {boolean}
 */
function detectSlowConnection() {
  const connection =
    navigator.connection ||
    navigator.mozConnection ||
    navigator.webkitConnection;

  if (!connection) return false;

  if (connection.saveData === true) return true;

  const effectiveType = connection.effectiveType;
  if (effectiveType === 'slow-2g' || effectiveType === '2g') return true;

  return false;
}

/**
 * Initializes the Low Data Mode engine on page load.
 */
export function initDataMode() {
  let initialMode = false;

  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved !== null) {
      initialMode = saved === 'true';
    } else {
      // Auto-detect based on client connection constraints
      initialMode = detectSlowConnection();
    }
  } catch {
    initialMode = detectSlowConnection();
  }

  setLowDataMode(initialMode, false);

  // Attach click listener to the accessible toggle button
  const toggleBtn = document.getElementById('data-mode-toggle');
  if (toggleBtn) {
    toggleBtn.addEventListener('click', () => {
      setLowDataMode(!currentLowDataState, true);
    });
  }

  // Listen to network connection changes dynamically if supported
  const connection =
    navigator.connection ||
    navigator.mozConnection ||
    navigator.webkitConnection;

  if (connection && typeof connection.addEventListener === 'function') {
    connection.addEventListener('change', () => {
      // Only auto-switch if user hasn't manually set a preference in localStorage
      try {
        if (localStorage.getItem(STORAGE_KEY) === null) {
          setLowDataMode(detectSlowConnection(), false);
        }
      } catch {
        // Ignored
      }
    });
  }
}

