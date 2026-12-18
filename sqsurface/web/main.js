// Entry point: build the surface, scale it to the window, connect to the server.
import { connect, on, setUi } from './core.js';
import { buildSurface } from './surface.js';
import { initLayout } from './touch.js';

const desk = document.getElementById('desk');
buildSurface(desk);
// Scale the panel to the window and add the touch-screen views (Faders / Top / Full).
initLayout(desk);
// Optional deep link: http://host:8051/#routing opens that screen page once the desk state is in.
const PAGES = ['processing', 'routing', 'meters', 'fx', 'scenes', 'setup', 'utility', 'io'];
let linked = false;
on('snap', () => {
  const page = location.hash.slice(1);
  if (!linked && PAGES.includes(page)) setTimeout(() => setUi('page', page), 0);
  linked = true;
});
connect();
