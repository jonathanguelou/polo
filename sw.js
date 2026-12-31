/* Marco sans reseau : garde l'appli et les tuiles de carte deja vues. Ecrit pour Safari iOS 12. */
var APP = 'marco-appli', TILES = 'marco-carte', MAX = 600, HOME = new URL('./', self.location.href).href, puts = 0;

self.addEventListener('install', function (e) {
  e.waitUntil(fetch(HOME, { cache: 'no-cache' }).then(keep).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

// Ne garde que la vraie page : ni une erreur, ni une page de connexion wifi ou Netlify
function keep(r) {
  if (!r.ok || r.redirected) { return Promise.reject(new Error('page')); }
  return r.clone().text().then(function (x) {
    if (x.indexOf('<meta name="version"') < 0) { throw new Error('page'); }
    return caches.open(APP).then(function (c) { return c.put(HOME, new Response(x, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })); });
  }).then(function () { return r; });
}
function trim(c) {
  return c.keys().then(function (k) { return Promise.all(k.slice(0, Math.max(0, k.length - MAX)).map(function (q) { return c.delete(q); })); });
}
function month(n) { var d = new Date(); return TILES + '-' + (d.getFullYear() * 12 + d.getMonth() - n); }

// Tuiles : celles du mois sortent du cache, les plus vieilles ne servent que sans reseau
function tile(e) {
  return caches.open(month(0)).then(function (c) {
    return c.match(e.request.url).then(function (hit) {
      if (hit) { return hit; }
      return fetch(e.request).then(function (r) {
        if (r.ok) {
          var copy = r.clone();
          e.waitUntil(c.put(e.request.url, copy).then(function () { if (++puts % 40 === 1) { return trim(c).then(old); } }).catch(function () {}));
        }
        return r;
      }, function (err) { return caches.match(e.request.url).then(function (o) { if (o) { return o; } throw err; }); });
    });
  });
}
function old() {
  return caches.keys().then(function (k) { return Promise.all(k.filter(function (n) { return n.indexOf(TILES) === 0 && n !== month(0) && n !== month(1); }).map(function (n) { return caches.delete(n); })); });
}

self.addEventListener('fetch', function (e) {
  var q = e.request, u = q.url.split(/[?#]/)[0]; if (q.method !== 'GET') { return; }
  if (u.indexOf('https://tile.openstreetmap.org/') === 0) { e.respondWith(tile(e)); return; }
  if (u !== HOME) { return; }
  if (q.mode === 'navigate') { // ouverture immediate, avec ou sans reseau
    e.respondWith(caches.open(APP).then(function (c) { return c.match(HOME); }).then(function (hit) { return hit || fetch(q); }));
  } else { // verification de version faite par la page : le cache est a jour avant qu'elle recharge
    e.respondWith(fetch(q).then(function (r) { return keep(r).catch(function () { return r; }); }));
  }
});
