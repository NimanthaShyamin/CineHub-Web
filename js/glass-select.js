/**
 * Cinehub Futuristic Dark Glassmorphic Custom Select Enhancer
 * Transparently upgrades native <select> elements into rounded glass dropdowns
 * while keeping underlying <select>.value and change events 100% intact and
 * making native OS <select> popup menus impossible (including via <label> clicks).
 */

const CHEVRON_SVG = `<svg class="glass-select__chevron" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"></polyline></svg>`;

const activeInstances = new Set();
let openInstance = null;
let globalEventsBound = false;
let globalDomObserver = null;
let lastViewportWidth = typeof window !== 'undefined' ? window.innerWidth : 0;

function closeOpenMenu(restoreFocus = false) {
  if (!openInstance) return;
  const inst = openInstance;
  openInstance = null;
  inst.menu.hidden = true;
  inst.wrapper.classList.remove('is-open');
  inst.trigger.setAttribute('aria-expanded', 'false');
  const playerRoot = inst.selectEl.closest('#cinehub-floating-player');
  if (playerRoot) {
    playerRoot.classList.remove('is-menu-open');
    window.dispatchEvent(new CustomEvent('cinehub:playermenu', { detail: { open: false } }));
  }
  if (restoreFocus && typeof inst.trigger.focus === 'function') {
    inst.trigger.focus({ preventScroll: true });
  }
}

function resolveLabelTargetSelect(labelEl) {
  if (!labelEl) return null;
  const forId = labelEl.getAttribute('for');
  if (forId) {
    const candidate = document.getElementById(forId);
    if (candidate && candidate.tagName === 'SELECT') return candidate;
    return null;
  }
  return labelEl.querySelector('select');
}

function initGlobalGlassSelectObserver() {
  if (globalDomObserver || typeof MutationObserver !== 'function') return;
  const target = document.body || document.documentElement;
  if (!target) return;

  globalDomObserver = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type !== 'childList' || !m.addedNodes.length) continue;
      for (const node of m.addedNodes) {
        if (!node || node.nodeType !== 1) continue;
        if (node.tagName === 'SELECT') {
          if (node.dataset.glassEnhanced !== '1' && node.dataset.nativeSelect !== 'true') {
            enhanceGlassSelect(node);
          }
          continue;
        }
        if (typeof node.querySelectorAll === 'function') {
          node.querySelectorAll('select:not([data-glass-enhanced="1"]):not([data-native-select="true"])').forEach((sel) => {
            enhanceGlassSelect(sel);
          });
        }
      }
    }
  });

  globalDomObserver.observe(target, { childList: true, subtree: true });
}

function bindGlobalEvents() {
  initGlobalGlassSelectObserver();
  if (globalEventsBound) return;
  globalEventsBound = true;

  // Route ALL <label> clicks (explicit `for` or wrapping `<label><select>`) to the custom glass trigger
  document.addEventListener('click', (e) => {
    const target = e.target instanceof Element ? e.target : null;
    if (!target) return;
    if (target.closest('.glass-select__trigger, .glass-select__menu')) return;

    const label = target.closest('label');
    if (!label) return;
    const selectEl = resolveLabelTargetSelect(label);
    if (!selectEl || selectEl.dataset.nativeSelect === 'true') return;

    if (selectEl.dataset.glassEnhanced !== '1') {
      enhanceGlassSelect(selectEl);
    }
    const inst = selectEl._glassInst;
    if (!inst || !inst.trigger) return;

    e.preventDefault();
    e.stopPropagation();
    if (!selectEl.disabled) {
      inst.trigger.focus({ preventScroll: true });
      inst.trigger.click();
    }
  }, true);

  document.addEventListener('pointerdown', (e) => {
    if (!openInstance) return;
    const target = e.target;
    if (
      target instanceof Element &&
      (openInstance.wrapper.contains(target) || openInstance.menu.contains(target))
    ) {
      return;
    }
    closeOpenMenu(false);
  }, true);

  document.addEventListener('keydown', (e) => {
    if (!openInstance) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeOpenMenu(true);
    }
  });

  // Validate required custom selects cleanly without browser "invalid control is not focusable" errors
  document.addEventListener('submit', (e) => {
    const form = e.target instanceof HTMLFormElement ? e.target : null;
    if (!form || form.noValidate) return;
    const requiredSelects = form.querySelectorAll('select[data-glass-required="1"]:not(:disabled)');
    for (const sel of requiredSelects) {
      if (!sel.value) {
        e.preventDefault();
        e.stopPropagation();
        const inst = sel._glassInst;
        if (inst?.trigger) {
          inst.trigger.focus();
          inst.trigger.click();
        }
        break;
      }
    }
  }, true);

  window.addEventListener('resize', () => {
    const vw = window.innerWidth || 0;
    const widthChanged = Math.abs(vw - lastViewportWidth) >= 4;
    lastViewportWidth = vw;
    if (!openInstance) return;
    if (!widthChanged) {
      positionMenu(openInstance);
      return;
    }
    closeOpenMenu(false);
  }, { passive: true });
  window.addEventListener('blur', () => {
    const active = document.activeElement;
    if (openInstance && active && (openInstance.wrapper.contains(active) || openInstance.menu.contains(active))) {
      return;
    }
    closeOpenMenu(false);
  });
  window.addEventListener(
    'scroll',
    (e) => {
      if (!openInstance) return;
      if (e.target instanceof Node && openInstance.menu.contains(e.target)) return;
      const active = document.activeElement;
      if (active && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)) return;
      closeOpenMenu(false);
    },
    { capture: true, passive: true }
  );
}

function positionMenu(inst) {
  const { trigger, menu, isMini } = inst;
  const rect = trigger.getBoundingClientRect();
  const vv = window.visualViewport;
  const vh = vv ? vv.height : (window.innerHeight || document.documentElement.clientHeight);
  const vw = window.innerWidth || document.documentElement.clientWidth;

  const minWidth = isMini ? Math.max(rect.width, 96) : Math.max(rect.width, 170);
  const maxWidth = Math.min(340, vw - 16);
  const menuWidth = Math.min(Math.max(rect.width, minWidth), maxWidth);

  menu.style.minWidth = `${menuWidth}px`;
  menu.style.maxWidth = `${maxWidth}px`;
  menu.style.zIndex = '2147483647';

  // Measure actual fixed containing-block origin (compensates for dialog transform / backdrop-filter)
  menu.style.visibility = 'hidden';
  menu.style.top = '0px';
  menu.style.left = '0px';
  menu.hidden = false;
  const fixedOrigin = menu.getBoundingClientRect();
  const naturalHeight = Math.min(260, menu.scrollHeight || 220);

  const spaceBelow = vh - rect.bottom - 10;
  const spaceAbove = rect.top - 10;
  const isInsidePlayer = Boolean(inst.selectEl.closest('#cinehub-floating-player'));
  const openUpward = isInsidePlayer ? spaceAbove >= 80 : (spaceBelow < naturalHeight && spaceAbove > spaceBelow);

  const maxH = Math.max(96, Math.min(260, openUpward ? spaceAbove - 8 : spaceBelow - 8));
  menu.style.maxHeight = `${maxH}px`;

  const vpTop = openUpward
    ? Math.max(8, rect.top - Math.min(naturalHeight, maxH) - 6)
    : Math.min(vh - Math.min(naturalHeight, maxH) - 8, rect.bottom + 6);

  const vpLeft = Math.min(Math.max(8, rect.left), Math.max(8, vw - menuWidth - 8));

  menu.style.top = `${Math.round(vpTop - fixedOrigin.top)}px`;
  menu.style.left = `${Math.round(vpLeft - fixedOrigin.left)}px`;
  menu.classList.toggle('is-upward', openUpward);
  menu.style.visibility = '';
}

function getSelectedLabel(selectEl) {
  const idx = selectEl.selectedIndex;
  if (idx >= 0 && selectEl.options[idx]) {
    return selectEl.options[idx].textContent.trim();
  }
  const byValue = Array.from(selectEl.options).find((o) => o.value === selectEl.value);
  return byValue ? byValue.textContent.trim() : '';
}

export function enhanceGlassSelect(selectEl) {
  if (!selectEl || selectEl.tagName !== 'SELECT') return null;
  if (selectEl.dataset.nativeSelect === 'true') return null;
  if (selectEl.dataset.glassEnhanced === '1') {
    selectEl._glassSync?.();
    return selectEl._glassWrapper || null;
  }

  bindGlobalEvents();
  selectEl.dataset.glassEnhanced = '1';

  const isMini = selectEl.classList.contains('ctrl-select');
  const isFilter = selectEl.classList.contains('filter-select');
  const isFullWidth =
    isFilter ||
    selectEl.style.width === '100%' ||
    selectEl.id === 'editor-film-industry' ||
    selectEl.id === 'editor-audience-rating' ||
    selectEl.id === 'editor-taxonomy-genre-add' ||
    selectEl.id === 'editor-stream-preset';
  const isPill =
    !isMini &&
    (selectEl.classList.contains('directory-select') ||
      selectEl.classList.contains('editor-select') ||
      selectEl.classList.contains('admin-select')) &&
    !isFullWidth &&
    selectEl.style.width !== '90px';

  const wrapper = document.createElement('div');
  wrapper.className = [
    'glass-select',
    isMini ? 'glass-select--mini' : '',
    isPill ? 'glass-select--pill' : '',
    !isMini && !isPill ? 'glass-select--soft' : '',
    isFullWidth ? 'glass-select--full' : '',
  ]
    .filter(Boolean)
    .join(' ');

  if (selectEl.style.width && selectEl.style.width !== '100%') {
    wrapper.style.width = selectEl.style.width;
  }

  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'glass-select__trigger';
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');
  const ariaLabel = selectEl.getAttribute('aria-label');
  if (ariaLabel) trigger.setAttribute('aria-label', ariaLabel);

  const labelSpan = document.createElement('span');
  labelSpan.className = 'glass-select__value';
  trigger.appendChild(labelSpan);
  trigger.insertAdjacentHTML('beforeend', CHEVRON_SVG);

  const menu = document.createElement('div');
  menu.className = `glass-select__menu glass-dropdown${isMini ? ' glass-select__menu--mini' : ''}`;
  menu.setAttribute('role', 'listbox');
  menu.hidden = true;
  menu.addEventListener('pointerdown', (e) => e.stopPropagation());
  menu.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });

  // Insert wrapper around native select
  const parent = selectEl.parentNode;
  if (!parent) return null;
  parent.insertBefore(wrapper, selectEl);
  wrapper.appendChild(trigger);
  wrapper.appendChild(selectEl);

  if (selectEl.hasAttribute('required')) {
    selectEl.dataset.glassRequired = '1';
    selectEl.removeAttribute('required');
  }
  selectEl.classList.add('glass-select__native');
  selectEl.style.display = 'none';
  selectEl.setAttribute('tabindex', '-1');
  selectEl.setAttribute('aria-hidden', 'true');

  const mountTarget = selectEl.closest('#cinehub-floating-player, dialog') || document.body;
  mountTarget.appendChild(menu);

  const playerParent = selectEl.closest('#cinehub-floating-player');
  if (playerParent) {
    menu.addEventListener('pointerenter', () => {
      window.dispatchEvent(new CustomEvent('cinehub:playermenu', { detail: { open: true } }));
    });
  }

  const inst = { selectEl, wrapper, trigger, labelSpan, menu, isMini };
  activeInstances.add(inst);
  selectEl._glassInst = inst;

  // Guard against programmatic .focus() calls ever activating a native control
  selectEl.addEventListener('focus', () => {
    trigger.focus({ preventScroll: true });
  });

  const buildMenuOptions = () => {
    menu.innerHTML = '';
    const options = Array.from(selectEl.options);
    options.forEach((opt, index) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'glass-select__option';
      item.setAttribute('role', 'option');
      const isSelected = index === selectEl.selectedIndex || opt.value === selectEl.value;
      item.classList.toggle('is-selected', isSelected);
      item.setAttribute('aria-selected', String(isSelected));
      item.dataset.value = opt.value;
      if (opt.disabled) item.disabled = true;

      const textSpan = document.createElement('span');
      textSpan.className = 'glass-select__option-label';
      textSpan.textContent = opt.textContent.trim();

      const checkSpan = document.createElement('span');
      checkSpan.className = 'glass-select__check';
      checkSpan.setAttribute('aria-hidden', 'true');
      checkSpan.textContent = isSelected ? '✓' : '';

      item.append(textSpan, checkSpan);
      item.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (opt.disabled) return;
        selectEl.selectedIndex = index;
        if (selectEl.value !== opt.value) {
          selectEl.value = opt.value;
        }
        syncFromSelect();
        closeOpenMenu(true);
        selectEl.dispatchEvent(new Event('change', { bubbles: true }));
        queueMicrotask(syncFromSelect);
      });

      menu.appendChild(item);
    });
  };

  const syncFromSelect = () => {
    labelSpan.textContent = getSelectedLabel(selectEl);
    trigger.disabled = selectEl.disabled;
    const isFilteredActive =
      Boolean(selectEl.value) &&
      selectEl.value !== 'all' &&
      !isMini;
    wrapper.classList.toggle('has-selection', isFilteredActive);

    if (!menu.hidden) {
      buildMenuOptions();
    }
  };

  // Preserve programmatic .value = '...' assignments so UI stays synced automatically
  const nativeValDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  if (nativeValDesc && nativeValDesc.configurable) {
    Object.defineProperty(selectEl, 'value', {
      configurable: true,
      get() {
        return nativeValDesc.get.call(this);
      },
      set(val) {
        nativeValDesc.set.call(this, val);
        syncFromSelect();
      },
    });
  }

  const nativeIdxDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'selectedIndex');
  if (nativeIdxDesc && nativeIdxDesc.configurable) {
    Object.defineProperty(selectEl, 'selectedIndex', {
      configurable: true,
      get() {
        return nativeIdxDesc.get.call(this);
      },
      set(idx) {
        nativeIdxDesc.set.call(this, idx);
        syncFromSelect();
      },
    });
  }

  const observer = new MutationObserver(() => {
    syncFromSelect();
    if (!menu.hidden) {
      buildMenuOptions();
      positionMenu(inst);
    }
  });
  observer.observe(selectEl, { childList: true, subtree: true, attributes: true, characterData: true });

  selectEl.addEventListener('change', syncFromSelect);

  trigger.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (selectEl.disabled) return;

    const currentMount = selectEl.closest('#cinehub-floating-player, dialog') || document.body;
    if (menu.parentNode !== currentMount) {
      currentMount.appendChild(menu);
    }

    if (openInstance === inst) {
      closeOpenMenu(false);
      return;
    }

    closeOpenMenu(false);
    buildMenuOptions();
    openInstance = inst;
    wrapper.classList.add('is-open');
    trigger.setAttribute('aria-expanded', 'true');
    const playerRoot = selectEl.closest('#cinehub-floating-player');
    if (playerRoot) {
      playerRoot.classList.add('is-menu-open');
      window.dispatchEvent(new CustomEvent('cinehub:playermenu', { detail: { open: true } }));
    }
    positionMenu(inst);

    const activeOpt = menu.querySelector('.glass-select__option.is-selected') || menu.querySelector('.glass-select__option');
    activeOpt?.scrollIntoView({ block: 'nearest' });
  });

  trigger.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === ' ' || e.key === 'Enter') {
      if (openInstance !== inst) {
        e.preventDefault();
        trigger.click();
        const first = menu.querySelector('.glass-select__option:not(:disabled)');
        first?.focus();
      }
    }
  });

  menu.addEventListener('keydown', (e) => {
    const items = Array.from(menu.querySelectorAll('.glass-select__option:not(:disabled)'));
    if (!items.length) return;
    const curIdx = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(curIdx + 1) % items.length].focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(curIdx - 1 + items.length) % items.length].focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0].focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1].focus();
    }
  });

  selectEl._glassSync = syncFromSelect;
  selectEl._glassWrapper = wrapper;
  syncFromSelect();
  return wrapper;
}

export function enhanceAllGlassSelects(root = document) {
  bindGlobalEvents();
  if (!root || typeof root.querySelectorAll !== 'function') return;
  root.querySelectorAll('select:not([data-native-select="true"])').forEach((sel) => {
    enhanceGlassSelect(sel);
  });
}
