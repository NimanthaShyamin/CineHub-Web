/**
 * Cinehub Shared Country Data, Zero-Overhead Emoji Flags & Searchable Country Picker
 * Rules 1, 5 & 6 Compliant (Pure ES6, zero image network requests)
 */

export const COUNTRIES = [
  { code: 'AF', name: 'Afghanistan' },
  { code: 'AL', name: 'Albania' },
  { code: 'DZ', name: 'Algeria' },
  { code: 'AD', name: 'Andorra' },
  { code: 'AO', name: 'Angola' },
  { code: 'AR', name: 'Argentina' },
  { code: 'AM', name: 'Armenia' },
  { code: 'AU', name: 'Australia' },
  { code: 'AT', name: 'Austria' },
  { code: 'AZ', name: 'Azerbaijan' },
  { code: 'BS', name: 'Bahamas' },
  { code: 'BH', name: 'Bahrain' },
  { code: 'BD', name: 'Bangladesh' },
  { code: 'BB', name: 'Barbados' },
  { code: 'BY', name: 'Belarus' },
  { code: 'BE', name: 'Belgium' },
  { code: 'BZ', name: 'Belize' },
  { code: 'BJ', name: 'Benin' },
  { code: 'BT', name: 'Bhutan' },
  { code: 'BO', name: 'Bolivia' },
  { code: 'BA', name: 'Bosnia and Herzegovina' },
  { code: 'BW', name: 'Botswana' },
  { code: 'BR', name: 'Brazil' },
  { code: 'BN', name: 'Brunei' },
  { code: 'BG', name: 'Bulgaria' },
  { code: 'BF', name: 'Burkina Faso' },
  { code: 'KH', name: 'Cambodia' },
  { code: 'CM', name: 'Cameroon' },
  { code: 'CA', name: 'Canada' },
  { code: 'CL', name: 'Chile' },
  { code: 'CN', name: 'China' },
  { code: 'CO', name: 'Colombia' },
  { code: 'CR', name: 'Costa Rica' },
  { code: 'HR', name: 'Croatia' },
  { code: 'CU', name: 'Cuba' },
  { code: 'CY', name: 'Cyprus' },
  { code: 'CZ', name: 'Czech Republic' },
  { code: 'DK', name: 'Denmark' },
  { code: 'DO', name: 'Dominican Republic' },
  { code: 'EC', name: 'Ecuador' },
  { code: 'EG', name: 'Egypt' },
  { code: 'SV', name: 'El Salvador' },
  { code: 'EE', name: 'Estonia' },
  { code: 'ET', name: 'Ethiopia' },
  { code: 'FJ', name: 'Fiji' },
  { code: 'FI', name: 'Finland' },
  { code: 'FR', name: 'France' },
  { code: 'GE', name: 'Georgia' },
  { code: 'DE', name: 'Germany' },
  { code: 'GH', name: 'Ghana' },
  { code: 'GR', name: 'Greece' },
  { code: 'GT', name: 'Guatemala' },
  { code: 'HT', name: 'Haiti' },
  { code: 'HN', name: 'Honduras' },
  { code: 'HK', name: 'Hong Kong' },
  { code: 'HU', name: 'Hungary' },
  { code: 'IS', name: 'Iceland' },
  { code: 'IN', name: 'India' },
  { code: 'ID', name: 'Indonesia' },
  { code: 'IR', name: 'Iran' },
  { code: 'IQ', name: 'Iraq' },
  { code: 'IE', name: 'Ireland' },
  { code: 'IL', name: 'Israel' },
  { code: 'IT', name: 'Italy' },
  { code: 'JM', name: 'Jamaica' },
  { code: 'JP', name: 'Japan' },
  { code: 'JO', name: 'Jordan' },
  { code: 'KZ', name: 'Kazakhstan' },
  { code: 'KE', name: 'Kenya' },
  { code: 'KW', name: 'Kuwait' },
  { code: 'KG', name: 'Kyrgyzstan' },
  { code: 'LA', name: 'Laos' },
  { code: 'LV', name: 'Latvia' },
  { code: 'LB', name: 'Lebanon' },
  { code: 'LY', name: 'Libya' },
  { code: 'LT', name: 'Lithuania' },
  { code: 'LU', name: 'Luxembourg' },
  { code: 'MO', name: 'Macau' },
  { code: 'MY', name: 'Malaysia' },
  { code: 'MV', name: 'Maldives' },
  { code: 'MT', name: 'Malta' },
  { code: 'MX', name: 'Mexico' },
  { code: 'MD', name: 'Moldova' },
  { code: 'MC', name: 'Monaco' },
  { code: 'MN', name: 'Mongolia' },
  { code: 'ME', name: 'Montenegro' },
  { code: 'MA', name: 'Morocco' },
  { code: 'MM', name: 'Myanmar' },
  { code: 'NP', name: 'Nepal' },
  { code: 'NL', name: 'Netherlands' },
  { code: 'NZ', name: 'New Zealand' },
  { code: 'NI', name: 'Nicaragua' },
  { code: 'NG', name: 'Nigeria' },
  { code: 'KP', name: 'North Korea' },
  { code: 'MK', name: 'North Macedonia' },
  { code: 'NO', name: 'Norway' },
  { code: 'OM', name: 'Oman' },
  { code: 'PK', name: 'Pakistan' },
  { code: 'PA', name: 'Panama' },
  { code: 'PY', name: 'Paraguay' },
  { code: 'PE', name: 'Peru' },
  { code: 'PH', name: 'Philippines' },
  { code: 'PL', name: 'Poland' },
  { code: 'PT', name: 'Portugal' },
  { code: 'PR', name: 'Puerto Rico' },
  { code: 'QA', name: 'Qatar' },
  { code: 'RO', name: 'Romania' },
  { code: 'RU', name: 'Russia' },
  { code: 'SA', name: 'Saudi Arabia' },
  { code: 'SN', name: 'Senegal' },
  { code: 'RS', name: 'Serbia' },
  { code: 'SG', name: 'Singapore' },
  { code: 'SK', name: 'Slovakia' },
  { code: 'SI', name: 'Slovenia' },
  { code: 'ZA', name: 'South Africa' },
  { code: 'KR', name: 'South Korea' },
  { code: 'ES', name: 'Spain' },
  { code: 'LK', name: 'Sri Lanka' },
  { code: 'SE', name: 'Sweden' },
  { code: 'CH', name: 'Switzerland' },
  { code: 'SY', name: 'Syria' },
  { code: 'TW', name: 'Taiwan' },
  { code: 'TZ', name: 'Tanzania' },
  { code: 'TH', name: 'Thailand' },
  { code: 'TN', name: 'Tunisia' },
  { code: 'TR', name: 'Turkey' },
  { code: 'UG', name: 'Uganda' },
  { code: 'UA', name: 'Ukraine' },
  { code: 'AE', name: 'United Arab Emirates' },
  { code: 'GB', name: 'United Kingdom' },
  { code: 'US', name: 'United States' },
  { code: 'UY', name: 'Uruguay' },
  { code: 'UZ', name: 'Uzbekistan' },
  { code: 'VE', name: 'Venezuela' },
  { code: 'VN', name: 'Vietnam' },
  { code: 'YE', name: 'Yemen' },
  { code: 'ZM', name: 'Zambia' },
  { code: 'ZW', name: 'Zimbabwe' },
];

const ALIAS_TO_CODE = {
  usa: 'US',
  'u.s.': 'US',
  'u.s.a.': 'US',
  'united states of america': 'US',
  america: 'US',
  uk: 'GB',
  'u.k.': 'GB',
  britain: 'GB',
  'great britain': 'GB',
  england: 'GB',
  scotland: 'GB',
  wales: 'GB',
  korea: 'KR',
  'republic of korea': 'KR',
  'south korea': 'KR',
  'russian federation': 'RU',
  'soviet union': 'RU',
  ussr: 'RU',
  uae: 'AE',
  czechia: 'CZ',
  czechoslovakia: 'CZ',
  'viet nam': 'VN',
  'iran, islamic republic of': 'IR',
  'hong kong sar': 'HK',
  'taiwan, province of china': 'TW',
  'sri lanka': 'LK',
  ceylon: 'LK',
  'new zealand': 'NZ',
  turkiye: 'TR',
  burma: 'MM',
};

const NAME_TO_CODE = new Map();
const CODE_TO_NAME = new Map();

COUNTRIES.forEach((c) => {
  NAME_TO_CODE.set(c.name.toLowerCase(), c.code);
  CODE_TO_NAME.set(c.code.toUpperCase(), c.name);
});
Object.entries(ALIAS_TO_CODE).forEach(([alias, code]) => {
  NAME_TO_CODE.set(alias, code);
});

const CHEVRON_SVG = `<svg class="country-picker__chevron" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"></polyline></svg>`;

/**
 * Converts a 2-letter ISO code into its Unicode regional indicator emoji flag.
 */
export function codeToFlagEmoji(code) {
  const clean = String(code || '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(clean)) return '';
  return String.fromCodePoint(127397 + clean.charCodeAt(0), 127397 + clean.charCodeAt(1));
}

/**
 * Resolves a country name or ISO code to a 2-letter ISO code.
 */
export function getCountryCode(nameOrCode) {
  const raw = String(nameOrCode || '').trim();
  if (!raw || raw.toUpperCase() === 'N/A') return '';
  if (/^[A-Za-z]{2}$/.test(raw) && CODE_TO_NAME.has(raw.toUpperCase())) {
    return raw.toUpperCase();
  }
  const lower = raw.toLowerCase();
  if (NAME_TO_CODE.has(lower)) return NAME_TO_CODE.get(lower);
  // Partial / demonym friendly match
  for (const [key, code] of NAME_TO_CODE.entries()) {
    if (lower === key) return code;
  }
  return '';
}

/**
 * Returns the emoji flag for a country name or code (empty string if unknown).
 */
export function getCountryFlag(nameOrCode) {
  const code = getCountryCode(nameOrCode);
  return code ? codeToFlagEmoji(code) : '';
}

/**
 * Normalizes a country string into an array of unique country names.
 */
export function parseCountryList(countryStr) {
  if (!countryStr) return [];
  const rawList = Array.isArray(countryStr)
    ? countryStr
    : String(countryStr).split(/[,;|/]+/);

  const seen = new Set();
  const result = [];
  rawList.forEach((item) => {
    const clean = String(item || '').trim();
    if (!clean) return;
    const upper = clean.toUpperCase();
    if (upper === 'N/A' || upper === 'NULL' || upper === 'UNDEFINED') return;
    // Expand 2-letter ISO code or common aliases cleanly where safe
    const expanded = (/^[A-Za-z]{2}$/.test(clean) && CODE_TO_NAME.get(upper))
      || (upper === 'USA' || upper === 'U.S.A.' || upper === 'U.S.' ? 'United States' : '')
      || (upper === 'UK' || upper === 'U.K.' ? 'United Kingdom' : '')
      || clean;
    const key = expanded.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(expanded);
    }
  });
  return result;
}

/**
 * Formats one or comma-separated countries with leading emoji flags.
 * e.g. "Australia, United States" -> "🇦🇺 Australia, 🇺🇸 United States"
 */
export function formatCountryWithFlags(countryStr) {
  const list = parseCountryList(countryStr);
  if (!list.length) return '';
  return list
    .map((name) => {
      const flag = getCountryFlag(name);
      return flag ? `${flag} ${name}` : name;
    })
    .join(', ');
}

// ─── Shared Floating Searchable Country Dropdown Popover ───────────────────────
let activeCountryPopover = null;
let globalPickerEventsBound = false;
let lastCountryViewportWidth = typeof window !== 'undefined' ? window.innerWidth : 0;
let countryPickerOpenedAt = 0;

export function closeActiveCountryPicker() {
  if (!activeCountryPopover) return;
  const inst = activeCountryPopover;
  activeCountryPopover = null;
  inst.menu.remove();
  if (inst.onClose) inst.onClose();
}

function bindCountryPickerGlobals() {
  if (globalPickerEventsBound) return;
  globalPickerEventsBound = true;

  document.addEventListener('pointerdown', (e) => {
    if (!activeCountryPopover) return;
    if (Date.now() - countryPickerOpenedAt < 180) return;
    const target = e.target;
    if (
      target instanceof Element &&
      (activeCountryPopover.menu.contains(target) || activeCountryPopover.anchor?.contains(target))
    ) {
      return;
    }
    closeActiveCountryPicker();
  }, true);

  document.addEventListener('keydown', (e) => {
    if (!activeCountryPopover) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      const focusTarget = activeCountryPopover.anchor;
      closeActiveCountryPicker();
      if (focusTarget && typeof focusTarget.focus === 'function') focusTarget.focus();
    }
  });

  window.addEventListener('resize', () => {
    const vw = window.innerWidth || 0;
    const widthChanged = Math.abs(vw - lastCountryViewportWidth) >= 4;
    lastCountryViewportWidth = vw;
    if (!activeCountryPopover) return;
    const focusInside = Boolean(document.activeElement && activeCountryPopover.menu.contains(document.activeElement));
    if (focusInside || !widthChanged) {
      positionCountryMenu(activeCountryPopover.anchor, activeCountryPopover.menu);
      return;
    }
    closeActiveCountryPicker();
  }, { passive: true });
  window.visualViewport?.addEventListener('resize', () => {
    if (activeCountryPopover) {
      positionCountryMenu(activeCountryPopover.anchor, activeCountryPopover.menu);
    }
  }, { passive: true });
  window.addEventListener('blur', () => {
    if (activeCountryPopover && document.activeElement && activeCountryPopover.menu.contains(document.activeElement)) {
      return;
    }
    closeActiveCountryPicker();
  });
  window.addEventListener(
    'scroll',
    (e) => {
      if (!activeCountryPopover) return;
      if (e.target instanceof Node && activeCountryPopover.menu.contains(e.target)) return;
      if (document.activeElement && activeCountryPopover.menu.contains(document.activeElement)) return;
      closeActiveCountryPicker();
    },
    { capture: true, passive: true }
  );
}

function positionCountryMenu(anchor, menu) {
  const rect = anchor.getBoundingClientRect();
  const vv = window.visualViewport;
  const vh = vv ? vv.height : (window.innerHeight || document.documentElement.clientHeight);
  const vw = window.innerWidth || document.documentElement.clientWidth;

  if (vw <= 768) {
    const maxH = Math.max(180, Math.min(Math.round(vh * 0.7), Math.round(vh - 20)));
    menu.classList.add('is-mobile-sheet');
    menu.style.left = '12px';
    menu.style.right = '12px';
    menu.style.width = 'auto';
    menu.style.minWidth = '0';
    menu.style.maxWidth = 'none';
    menu.style.maxHeight = `${maxH}px`;
    menu.style.top = `${Math.max(10, Math.round((vv?.offsetTop || 0) + 12))}px`;
    menu.style.zIndex = '2147483647';
    const listEl = menu.querySelector('.country-picker__list');
    if (listEl) listEl.style.maxHeight = `${Math.max(100, maxH - 110)}px`;
    menu.style.visibility = '';
    return;
  }

  menu.classList.remove('is-mobile-sheet');
  menu.style.right = '';
  menu.style.width = '';
  const menuWidth = Math.min(Math.max(rect.width, 250), Math.min(340, vw - 16));
  menu.style.minWidth = `${menuWidth}px`;
  menu.style.maxWidth = `${menuWidth}px`;
  menu.style.zIndex = '2147483647';

  menu.style.visibility = 'hidden';
  menu.style.top = '0px';
  menu.style.left = '0px';
  const fixedOrigin = menu.getBoundingClientRect();

  const desiredHeight = 310;
  const spaceBelow = vh - rect.bottom - 10;
  const spaceAbove = rect.top - 10;
  const openUpward = spaceBelow < 220 && spaceAbove > spaceBelow;
  const maxH = Math.max(180, Math.min(desiredHeight, openUpward ? spaceAbove - 8 : spaceBelow - 8));

  const listEl = menu.querySelector('.country-picker__list');
  if (listEl) listEl.style.maxHeight = `${Math.max(120, maxH - 86)}px`;

  const renderedHeight = Math.min(menu.offsetHeight || maxH, maxH);
  const vpTop = openUpward
    ? Math.max(8, rect.top - renderedHeight - 6)
    : Math.min(vh - renderedHeight - 8, rect.bottom + 6);
  const vpLeft = Math.min(Math.max(8, rect.left), Math.max(8, vw - menuWidth - 8));

  menu.style.top = `${Math.round(vpTop - fixedOrigin.top)}px`;
  menu.style.left = `${Math.round(vpLeft - fixedOrigin.left)}px`;
  menu.style.visibility = '';
}

/**
 * Opens a futuristic searchable glassmorphic Country Picker anchored to `anchorEl`.
 */
export function openFloatingCountryPicker(anchorEl, initialValue = '', { multi = true, onChange, onCommit } = {}) {
  if (!anchorEl) return null;
  bindCountryPickerGlobals();

  if (activeCountryPopover && activeCountryPopover.anchor === anchorEl) {
    closeActiveCountryPicker();
    return null;
  }
  closeActiveCountryPicker();

  let selected = parseCountryList(initialValue);

  const menu = document.createElement('div');
  menu.className = 'country-picker__menu glass-select__menu glass-dropdown';
  menu.setAttribute('role', 'dialog');
  menu.setAttribute('aria-label', 'Select Country');

  const searchWrap = document.createElement('div');
  searchWrap.className = 'country-picker__search-wrap';

  const searchInput = document.createElement('input');
  searchInput.type = 'search';
  searchInput.className = 'country-picker__search';
  searchInput.placeholder = 'Search country...';
  searchInput.autocomplete = 'off';
  searchInput.setAttribute('aria-label', 'Search countries');
  searchWrap.appendChild(searchInput);

  const chipsBar = document.createElement('div');
  chipsBar.className = 'country-picker__selected-bar';

  const listEl = document.createElement('div');
  listEl.className = 'country-picker__list';
  listEl.setAttribute('role', 'listbox');
  if (multi) listEl.setAttribute('aria-multiselectable', 'true');

  const footer = document.createElement('div');
  footer.className = 'country-picker__footer';

  const clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.className = 'country-picker__footer-btn country-picker__clear';
  clearBtn.textContent = 'Clear';

  const doneBtn = document.createElement('button');
  doneBtn.type = 'button';
  doneBtn.className = 'country-picker__footer-btn country-picker__done';
  doneBtn.textContent = 'Done';

  footer.append(clearBtn, doneBtn);
  menu.append(searchWrap, chipsBar, listEl, footer);

  const emitChange = () => {
    const valStr = selected.join(', ');
    if (onChange) onChange(valStr, [...selected]);
  };

  const renderSelectedChips = () => {
    chipsBar.innerHTML = '';
    if (!selected.length) {
      chipsBar.hidden = true;
      return;
    }
    chipsBar.hidden = false;
    selected.forEach((countryName) => {
      const chip = document.createElement('span');
      chip.className = 'country-picker__chip';
      const flag = getCountryFlag(countryName);
      const label = document.createElement('span');
      label.textContent = flag ? `${flag} ${countryName}` : countryName;
      const rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'country-picker__chip-rm';
      rm.textContent = '✕';
      rm.title = `Remove ${countryName}`;
      rm.addEventListener('click', (e) => {
        e.stopPropagation();
        selected = selected.filter((c) => c.toLowerCase() !== countryName.toLowerCase());
        emitChange();
        renderSelectedChips();
        renderList(searchInput.value);
      });
      chip.append(label, rm);
      chipsBar.appendChild(chip);
    });
  };

  const toggleCountry = (countryName) => {
    const lower = countryName.toLowerCase();
    const exists = selected.some((c) => c.toLowerCase() === lower);
    if (multi) {
      selected = exists
        ? selected.filter((c) => c.toLowerCase() !== lower)
        : [...selected, countryName];
      emitChange();
      renderSelectedChips();
      renderList(searchInput.value);
      searchInput.focus();
    } else {
      selected = exists ? [] : [countryName];
      emitChange();
      closeActiveCountryPicker();
    }
  };

  const renderList = (query = '') => {
    listEl.innerHTML = '';
    const q = String(query || '').trim().toLowerCase();
    const selectedSet = new Set(selected.map((c) => c.toLowerCase()));

    const filtered = COUNTRIES.filter((c) =>
      !q ||
      c.name.toLowerCase().includes(q) ||
      c.code.toLowerCase() === q
    );

    // Selected countries appear cleanly at the top when not searching
    const ordered = q
      ? filtered
      : [
          ...filtered.filter((c) => selectedSet.has(c.name.toLowerCase())),
          ...filtered.filter((c) => !selectedSet.has(c.name.toLowerCase())),
        ];

    ordered.forEach((c) => {
      const isSelected = selectedSet.has(c.name.toLowerCase());
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `glass-select__option country-picker__option${isSelected ? ' is-selected' : ''}`;
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', String(isSelected));

      const left = document.createElement('span');
      left.className = 'country-picker__option-text';
      const flag = document.createElement('span');
      flag.className = 'country-flag-emoji';
      flag.textContent = codeToFlagEmoji(c.code);
      const nameSpan = document.createElement('span');
      nameSpan.textContent = c.name;
      left.append(flag, nameSpan);

      const check = document.createElement('span');
      check.className = 'glass-select__check';
      check.setAttribute('aria-hidden', 'true');
      check.textContent = isSelected ? '✓' : '';

      btn.append(left, check);
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleCountry(c.name);
      });
      listEl.appendChild(btn);
    });

    const trimmedQuery = String(query || '').trim();
    const hasExact = trimmedQuery && COUNTRIES.some((c) => c.name.toLowerCase() === trimmedQuery.toLowerCase());
    if (trimmedQuery && !hasExact) {
      const customBtn = document.createElement('button');
      customBtn.type = 'button';
      customBtn.className = 'glass-select__option country-picker__option country-picker__option--custom';
      const customLabel = document.createElement('span');
      customLabel.className = 'country-picker__option-text';
      customLabel.textContent = `+ Add "${trimmedQuery}"`;
      customBtn.appendChild(customLabel);
      customBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleCountry(trimmedQuery);
        searchInput.value = '';
        renderList('');
      });
      listEl.appendChild(customBtn);
    }

    if (!listEl.children.length) {
      const empty = document.createElement('div');
      empty.className = 'country-picker__empty';
      empty.textContent = 'No matching countries';
      listEl.appendChild(empty);
    }
  };

  searchInput.addEventListener('input', () => renderList(searchInput.value));
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const firstBtn = listEl.querySelector('.country-picker__option');
      if (firstBtn) firstBtn.click();
    }
  });

  clearBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    selected = [];
    emitChange();
    renderSelectedChips();
    renderList(searchInput.value);
    searchInput.focus();
  });

  doneBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    closeActiveCountryPicker();
  });

  const mountTarget = (window.innerWidth <= 768) ? document.body : (anchorEl.closest('dialog') || document.body);
  menu.addEventListener('pointerdown', (e) => e.stopPropagation());
  menu.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
  mountTarget.appendChild(menu);

  renderSelectedChips();
  renderList('');
  countryPickerOpenedAt = Date.now();
  lastCountryViewportWidth = window.innerWidth || 0;
  positionCountryMenu(anchorEl, menu);

  activeCountryPopover = {
    anchor: anchorEl,
    menu,
    onClose: () => {
      if (onCommit) onCommit(selected.join(', '), [...selected]);
    },
  };

  requestAnimationFrame(() => searchInput.focus({ preventScroll: true }));
  return activeCountryPopover;
}

/**
 * Replaces a standard text <input> with a sleek rounded glassmorphic searchable
 * Country dropdown trigger while keeping inputEl.value synced transparently.
 */
export function attachSearchableCountryPicker(inputEl, { multi = true, placeholder = 'Select country...', onChange = null } = {}) {
  if (!inputEl || inputEl.dataset.countryEnhanced === '1') {
    inputEl?._countrySync?.();
    return inputEl?._countryWrapper || null;
  }

  inputEl.dataset.countryEnhanced = '1';

  const wrapper = document.createElement('div');
  wrapper.className = 'country-picker';

  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'country-picker__trigger glass-select__trigger';
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.setAttribute('aria-expanded', 'false');

  const valueSpan = document.createElement('span');
  valueSpan.className = 'country-picker__value glass-select__value';
  trigger.appendChild(valueSpan);
  trigger.insertAdjacentHTML('beforeend', CHEVRON_SVG);

  const parent = inputEl.parentNode;
  if (!parent) return null;
  parent.insertBefore(wrapper, inputEl);
  wrapper.appendChild(trigger);
  wrapper.appendChild(inputEl);

  inputEl.classList.add('country-picker__native');
  inputEl.setAttribute('tabindex', '-1');
  inputEl.setAttribute('aria-hidden', 'true');

  const syncFromInput = () => {
    const formatted = formatCountryWithFlags(inputEl.value);
    if (formatted) {
      valueSpan.textContent = formatted;
      valueSpan.classList.remove('is-placeholder');
      wrapper.classList.add('has-selection');
    } else {
      valueSpan.textContent = placeholder;
      valueSpan.classList.add('is-placeholder');
      wrapper.classList.remove('has-selection');
    }
  };

  const nativeValDesc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  if (nativeValDesc && nativeValDesc.configurable) {
    Object.defineProperty(inputEl, 'value', {
      configurable: true,
      get() {
        return nativeValDesc.get.call(this);
      },
      set(val) {
        nativeValDesc.set.call(this, val);
        syncFromInput();
      },
    });
  }

  trigger.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const isSame = activeCountryPopover && activeCountryPopover.anchor === trigger;
    if (isSame) {
      closeActiveCountryPicker();
      wrapper.classList.remove('is-open');
      trigger.setAttribute('aria-expanded', 'false');
      return;
    }

    wrapper.classList.add('is-open');
    trigger.setAttribute('aria-expanded', 'true');
    const inst = openFloatingCountryPicker(trigger, inputEl.value, {
      multi,
      onChange: (valStr) => {
        if (nativeValDesc) nativeValDesc.set.call(inputEl, valStr);
        else inputEl.value = valStr;
        syncFromInput();
        if (onChange) onChange(valStr);
        inputEl.dispatchEvent(new Event('change', { bubbles: true }));
      },
      onCommit: () => {
        wrapper.classList.remove('is-open');
        trigger.setAttribute('aria-expanded', 'false');
      },
    });

    if (inst) {
      const origOnClose = inst.onClose;
      inst.onClose = () => {
        wrapper.classList.remove('is-open');
        trigger.setAttribute('aria-expanded', 'false');
        if (origOnClose) origOnClose();
      };
    }
  });

  inputEl._countrySync = syncFromInput;
  inputEl._countryWrapper = wrapper;
  syncFromInput();
  return wrapper;
}
