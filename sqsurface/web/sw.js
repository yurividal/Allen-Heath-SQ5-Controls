// Minimal service worker: present only so browsers that require one will offer "Install app".
// Nothing is cached: the page is a live view of the desk and is useless without the server.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
