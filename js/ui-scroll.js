/**
 * Cinehub Shared Scroll Interaction Controllers
 * Phase 11 — Step 11.2A: Unified horizontal rail drag/inertia scrolling
 * and parameterized viewport/overlay vertical edge auto-scrolling.
 */

const DEFAULT_EDGE_INTERACTIVE_SELECTOR = [
  'a',
  'button',
  'input',
  'select',
  'textarea',
  'label',
  'summary',
  '[contenteditable="true"]',
  '[role="button"]',
  '[role="link"]',
  '[role="switch"]',
  '[role="combobox"]',
  '[role="listbox"]',
  '[role="option"]',
  '.filters-popover',
  '.glass-select',
  '.glass-select__trigger',
  '.glass-select__menu',
  '.glass-select__option',
  '.country-picker',
  '.country-picker__menu',
  'dialog',
  '.glass-dialog',
  '.editor-modal',
  '.adblock-dialog',
].join(', ');

/**
 * Enables click-and-drag inertia plus horizontal edge-hover scrolling on a rail element.
 */
export function enableModernRailScrolling(rail) {
  if (!rail || rail._modernScrollEnabled) return;
  rail._modernScrollEnabled = true;

  let isDown = false;
  let startX = 0;
  let scrollLeft = 0;
  let hasDragged = false;
  let hoverSpeed = 0;
  let animId = null;

  let lastX = 0;
  let lastTime = 0;
  let velocity = 0;
  let inertiaId = null;

  const stopInertia = () => {
    velocity = 0;
    if (inertiaId) {
      cancelAnimationFrame(inertiaId);
      inertiaId = null;
    }
  };

  const startInertia = (initialVel) => {
    stopInertia();
    velocity = initialVel;
    let prevTime = performance.now();
    rail.style.scrollBehavior = 'auto';

    const step = (now) => {
      const dt = Math.max(1, Math.min(48, now - prevTime));
      prevTime = now;

      const factor = dt / 16.667;
      rail.scrollLeft += velocity * factor;
      velocity *= Math.pow(0.94, factor);

      const maxScroll = Math.max(0, rail.scrollWidth - rail.clientWidth);
      const hitStart = velocity < 0 && rail.scrollLeft <= 0;
      const hitEnd = velocity > 0 && rail.scrollLeft >= maxScroll - 0.5;

      if (Math.abs(velocity) < 0.2 || hitStart || hitEnd) {
        stopInertia();
        return;
      }
      inertiaId = requestAnimationFrame(step);
    };

    inertiaId = requestAnimationFrame(step);
  };

  const stopHoverLoop = () => {
    hoverSpeed = 0;
    if (animId) {
      cancelAnimationFrame(animId);
      animId = null;
    }
  };

  const startHoverLoop = () => {
    if (animId) return;
    rail.style.scrollBehavior = 'auto';
    const step = () => {
      if (hoverSpeed !== 0) {
        rail.scrollLeft += hoverSpeed;
        animId = requestAnimationFrame(step);
      } else {
        animId = null;
      }
    };
    animId = requestAnimationFrame(step);
  };

  const onMouseDown = (e) => {
    if (e.button !== 0) return;
    stopInertia();
    stopHoverLoop();
    isDown = true;
    hasDragged = false;
    startX = e.clientX;
    lastX = e.clientX;
    lastTime = performance.now();
    scrollLeft = rail.scrollLeft;
    velocity = 0;
    rail.style.scrollBehavior = 'auto';
  };

  const onMouseMove = (e) => {
    const rect = rail.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;

    if (isDown) {
      const now = performance.now();
      const walk = e.clientX - startX;
      if (Math.abs(walk) > 5) {
        hasDragged = true;
        rail.classList.add('is-rail-dragging');
      }
      if (hasDragged) {
        rail.scrollLeft = scrollLeft - walk;
        const dt = Math.max(1, now - lastTime);
        const dx = e.clientX - lastX;
        const instVel = Math.max(-65, Math.min(65, (-dx / dt) * 16.667));
        velocity = velocity * 0.4 + instVel * 0.6;
        lastX = e.clientX;
        lastTime = now;
      }
      return;
    }

    const edgeZone = Math.min(160, rect.width * 0.3);
    if (mouseX >= 0 && mouseX < edgeZone) {
      stopInertia();
      const factor = (edgeZone - mouseX) / edgeZone;
      hoverSpeed = -Math.round(factor * 16);
      startHoverLoop();
    } else if (mouseX <= rect.width && mouseX > rect.width - edgeZone) {
      stopInertia();
      const factor = (mouseX - (rect.width - edgeZone)) / edgeZone;
      hoverSpeed = Math.round(factor * 16);
      startHoverLoop();
    } else {
      stopHoverLoop();
    }
  };

  const stopDrag = () => {
    if (!isDown) return;
    isDown = false;
    const idleMs = performance.now() - lastTime;
    const launchVel = idleMs > 85 ? 0 : velocity;

    if (hasDragged) {
      const preventClick = (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        window.removeEventListener('click', preventClick, true);
      };
      window.addEventListener('click', preventClick, true);
      setTimeout(() => {
        window.removeEventListener('click', preventClick, true);
        rail.classList.remove('is-rail-dragging');
      }, 60);
      hasDragged = false;

      if (Math.abs(launchVel) > 0.6) {
        startInertia(launchVel);
      }
    } else {
      rail.classList.remove('is-rail-dragging');
    }
  };

  rail.addEventListener('mousedown', onMouseDown);
  rail.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mouseup', stopDrag);
  rail.addEventListener('wheel', stopInertia, { passive: true });
  rail.addEventListener('touchstart', stopInertia, { passive: true });
  rail.addEventListener('mouseleave', () => stopHoverLoop());
}

/**
 * Enables vertical viewport / active overlay edge-hover auto-scrolling for mouse pointers
 * while pausing cleanly over interactive controls, drag states, or open modals.
 */
export function enableVerticalEdgeAutoScroll({
  guardKey = '_verticalEdgeScrollEnabled',
  extraInteractiveSelectors = [],
  dragOrModalSelector = '.is-rail-dragging, .is-dragging, dialog[open]',
  getScrollContainer = null,
  pauseWhen = null,
  topEdgeZone = 112,
  bottomEdgeZone = 128,
  maxSpeed = 16,
} = {}) {
  if (typeof window === 'undefined' || window[guardKey]) return;
  window[guardKey] = true;

  let hoverSpeed = 0;
  let animId = null;

  const interactiveSelector = extraInteractiveSelectors.length
    ? `${DEFAULT_EDGE_INTERACTIVE_SELECTOR}, ${extraInteractiveSelectors.join(', ')}`
    : DEFAULT_EDGE_INTERACTIVE_SELECTOR;

  const canScrollContainer = (container, speed) => {
    if (container) {
      if (speed < 0) return container.scrollTop > 0;
      if (speed > 0) return container.scrollTop + container.clientHeight < container.scrollHeight - 1;
      return false;
    }
    if (speed < 0) return window.scrollY > 0;
    if (speed > 0) return window.scrollY + window.innerHeight < document.documentElement.scrollHeight - 1;
    return false;
  };

  const stopHoverLoop = () => {
    hoverSpeed = 0;
    if (animId) {
      cancelAnimationFrame(animId);
      animId = null;
    }
    if (document.documentElement.style.scrollBehavior === 'auto') {
      document.documentElement.style.scrollBehavior = '';
    }
    const container = typeof getScrollContainer === 'function' ? getScrollContainer() : null;
    if (container && container.style.scrollBehavior === 'auto') {
      container.style.scrollBehavior = '';
    }
  };

  const startHoverLoop = () => {
    if (animId) return;
    const step = () => {
      const container = typeof getScrollContainer === 'function' ? getScrollContainer() : null;
      if (hoverSpeed !== 0 && canScrollContainer(container, hoverSpeed)) {
        if (container) {
          container.style.scrollBehavior = 'auto';
          container.scrollTop += hoverSpeed;
        } else {
          document.documentElement.style.scrollBehavior = 'auto';
          window.scrollBy({ top: hoverSpeed, left: 0, behavior: 'instant' });
        }
        animId = requestAnimationFrame(step);
      } else {
        stopHoverLoop();
      }
    };
    animId = requestAnimationFrame(step);
  };

  const shouldPause = (e) => {
    if (e.pointerType && e.pointerType !== 'mouse') return true;
    if (e.buttons !== 0) return true;
    if (dragOrModalSelector && document.querySelector(dragOrModalSelector)) return true;
    const target = e.target instanceof Element ? e.target : null;
    if (target && target.closest(interactiveSelector)) return true;
    if (typeof pauseWhen === 'function' && pauseWhen(e, target)) return true;
    return false;
  };

  document.addEventListener('pointermove', (e) => {
    if (shouldPause(e)) {
      stopHoverLoop();
      return;
    }

    const vh = window.innerHeight;
    if (vh < 200) {
      stopHoverLoop();
      return;
    }

    const y = e.clientY;
    let nextSpeed = 0;
    if (y >= 0 && y < topEdgeZone) {
      const factor = (topEdgeZone - y) / topEdgeZone;
      nextSpeed = -Math.max(1, Math.round(factor * maxSpeed));
    } else if (y <= vh && y > vh - bottomEdgeZone) {
      const factor = (y - (vh - bottomEdgeZone)) / bottomEdgeZone;
      nextSpeed = Math.max(1, Math.round(factor * maxSpeed));
    }

    const container = typeof getScrollContainer === 'function' ? getScrollContainer() : null;
    if (nextSpeed !== 0 && canScrollContainer(container, nextSpeed)) {
      hoverSpeed = nextSpeed;
      startHoverLoop();
    } else {
      stopHoverLoop();
    }
  }, { passive: true });

  document.addEventListener('pointerdown', stopHoverLoop, { passive: true });
  document.documentElement.addEventListener('mouseleave', stopHoverLoop);
  window.addEventListener('mouseout', (e) => {
    if (!e.relatedTarget && !e.toElement) stopHoverLoop();
  });
  window.addEventListener('blur', stopHoverLoop);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopHoverLoop();
  });
}
