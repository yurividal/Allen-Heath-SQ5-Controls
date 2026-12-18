// Layout for touch screens. Three views, chosen from a rail on the left edge:
//   Faders: the fader bank only, drawn larger, swiped left/right; the master strip stays pinned.
//   Top:    the upper half of the desk (screen, processing, EQ, soft keys), swiped left/right.
//   Full:   the whole desk scaled to fit, as on a PC.
// The rail also carries the layer keys and the mix selector, which the Faders view hides.
import { S, ui, on, setUi, h, stripColor } from './core.js';

const FULL_W = 1600, FULL_H = 1040, TOP_H = 528; // design sizes in desk pixels // prettier-ignore
const VIEWS = [['faders', 'Faders'], ['top', 'Top'], ['full', 'Full']]; // prettier-ignore
const MIXES = ['lr', ...Array.from({ length: 12 }, (_, i) => 'mix' + (i + 1)), 'fx1', 'fx2', 'fx3', 'fx4'];

const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, // prettier-ignore
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } }, // prettier-ignore
};
const mixStrip = (m) => (m.startsWith('fx') ? 'fxs' + m.slice(2) : m);
const mixName = (m) => S.names[mixStrip(m)] ?? (m === 'lr' ? 'LR' : m.startsWith('fx') ? 'FX ' + m.slice(2) : 'Mix ' + m.slice(3));

export function initLayout(desk) {
  const stage = document.getElementById('stage');
  const touch = matchMedia('(pointer: coarse)').matches || location.hash === '#touch';
  let view = 'full';
  let rail = null;

  const fit = () => {
    const W = innerWidth - (rail ? rail.offsetWidth : 0), H = innerHeight; // prettier-ignore
    document.body.className = 'v-' + view + (rail ? ' has-rail' : '');
    let k, w = FULL_W, hgt = FULL_H, extra = 0, left = 0, top = 0; // prettier-ignore
    if (view === 'faders') {
      hgt = Math.max(440, H / 1.15); // phones: as large as fits; tablets: a little over life size
      k = H / hgt;
      w = W / k;
    } else if (view === 'top') {
      hgt = TOP_H;
      k = Math.min(H / TOP_H, Math.max(W / FULL_W, 0.9));
      top = (H - TOP_H * k) / 2;
    } else {
      k = Math.min(W / FULL_W, H / FULL_H);
      // On a screen taller than the panel (an iPad is 4:3), give the spare height to the faders.
      extra = Math.max(0, Math.min(400, H / k - FULL_H));
      hgt = FULL_H + extra;
      left = Math.max(0, (W - FULL_W * k) / 2);
      top = Math.max(0, (H - hgt * k) / 2);
    }
    desk.style.setProperty('--extra', extra + 'px');
    Object.assign(desk.style, { width: w + 'px', height: hgt + 'px', transform: `scale(${k})`, left: left + 'px', top: top + 'px' });
    // The Top view opens centred on the touchscreen.
    const centre = desk.querySelector('.centre');
    stage.scrollLeft = view === 'top' && centre ? Math.max(0, (centre.offsetLeft + centre.offsetWidth / 2) * k - W / 2) : 0;
  };

  if (touch) {
    view = store.get('sq5.view') ?? (Math.min(innerWidth, innerHeight) < 600 ? 'faders' : 'full');
    const viewKeys = VIEWS.map(([id, label]) => h('button.rk', { onclick: () => ((view = id), store.set('sq5.view', id), paint(), fit()) }, label));
    const layerKeys = 'ABCDEF'.split('').map((c, i) => h('button.rk.rk-layer', { onclick: () => setUi('layer', i) }, c));
    const mixKey = h('button.rk.rk-mix', { onclick: () => picker.classList.add('open') });
    const picker = h('div.mixpick', { onclick: () => picker.classList.remove('open') });
    rail = h('div.rail', {}, ...viewKeys, h('i'), ...layerKeys, h('i'), mixKey);
    document.body.append(rail, picker);

    function paint() {
      viewKeys.forEach((b, i) => b.classList.toggle('on', VIEWS[i][0] === view));
      layerKeys.forEach((b, i) => b.classList.toggle('on', i === ui.layer));
      mixKey.textContent = mixName(ui.mix);
      mixKey.style.setProperty('--c', stripColor(mixStrip(ui.mix)));
      picker.replaceChildren(
        ...MIXES.map((m) => {
          const b = h('button.mp' + (m === ui.mix ? '.on' : ''), { onclick: () => setUi('mix', m) }, h('small', {}, m === 'lr' ? 'Main' : m.startsWith('fx') ? 'FX ' + m.slice(2) : 'Mix ' + m.slice(3)), h('b', {}, mixName(m)));
          b.style.setProperty('--c', stripColor(mixStrip(m)));
          return b;
        }),
      );
    }
    for (const t of ['hello', 'snap', 'name', 'cfg', 'color', 'ui:layer', 'ui:mix']) on(t, paint);
    paint();
  }

  addEventListener('resize', fit);
  addEventListener('orientationchange', () => setTimeout(fit, 300));
  fit();

  // Stop the page itself from zooming or rubber-banding under a finger. Lists inside the screen,
  // the fader bank and the Top view still scroll.
  addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('touchmove', (e) => view === 'top' || e.target.closest('.scroll, .scenelist, .page-utility, .monitor, .strips, .mixpick') || e.preventDefault(), { passive: false });
}
