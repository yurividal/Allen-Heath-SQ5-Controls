// Entry point for older browsers (old iPads). tools/build_web.sh bundles this file and everything it
// imports into app.legacy.js, rewritten to older JavaScript. Polyfills come first.

// Element.replaceChildren (Safari 14+)
if (!Element.prototype.replaceChildren) {
  Element.prototype.replaceChildren = function (...kids) {
    while (this.lastChild) this.removeChild(this.lastChild);
    this.append(...kids);
  };
}

// Pointer events (Safari 13+): synthesise them from touch events. A touch keeps targeting the
// element it started on, which is what setPointerCapture is used for here, so capture is a no-op.
if (!window.PointerEvent) {
  Element.prototype.setPointerCapture = function () {};
  Element.prototype.releasePointerCapture = function () {};
  const relay = (type) => (e) => {
    // one pointer event per finger, so several faders can be moved at once
    for (const t of Array.from(e.changedTouches)) {
      const ev = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: t.clientX, clientY: t.clientY, button: 0, shiftKey: e.shiftKey });
      Object.defineProperty(ev, 'pointerId', { value: t.identifier });
      if (!t.target.dispatchEvent(ev)) e.preventDefault();
    }
  };
  for (const [touch, pointer] of [['touchstart', 'pointerdown'], ['touchmove', 'pointermove'], ['touchend', 'pointerup'], ['touchcancel', 'pointercancel']]) {
    document.addEventListener(touch, relay(pointer), { passive: false, capture: true });
  }
}

// Flexbox gap (Safari 14.1+): flag its absence so style.css can fall back to margins.
{
  const probe = document.createElement('div');
  probe.style.cssText = 'display:flex;flex-direction:column;row-gap:1px;position:absolute;visibility:hidden';
  probe.append(document.createElement('div'), document.createElement('div'));
  document.documentElement.append(probe);
  if (probe.scrollHeight !== 1) document.documentElement.classList.add('no-flexgap');
  probe.remove();
}

import('./main.js');
