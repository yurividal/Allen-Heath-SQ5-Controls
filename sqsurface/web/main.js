// Entry point: build the surface, scale it to the window, connect to the server.
import { connect, on, setUi } from './core.js';
import { buildSurface } from './surface.js';

const desk = document.getElementById('desk');
buildSurface(desk);
// The panel is drawn at a fixed design size and scaled to the window, like a photo of the desk.
const fit = () => {
  const k = Math.min(innerWidth / 1600, innerHeight / 1040);
  desk.style.transform = `scale(${k})`;
  desk.style.left = Math.max(0, (innerWidth - 1600 * k) / 2) + 'px';
  desk.style.top = Math.max(0, (innerHeight - 1040 * k) / 2) + 'px';
};
addEventListener('resize', fit);
addEventListener('orientationchange', () => setTimeout(fit, 300));
fit();
// Optional deep link: http://host:8051/#routing opens that screen page once the desk state is in.
const PAGES = ['processing', 'routing', 'meters', 'fx', 'scenes', 'setup', 'utility', 'io'];
let linked = false;
on('snap', () => {
  const page = location.hash.slice(1);
  if (!linked && PAGES.includes(page)) setTimeout(() => setUi('page', page), 0);
  linked = true;
});
connect();
