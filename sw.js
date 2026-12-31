/* Marco sans reseau : garde le lanceur (index.html) et les tuiles de carte deja vues ; app.html et version.txt ne passent pas ici. Ecrit pour Safari iOS 12. */
var APP = 'marco-appli', TILES = 'marco-carte', MAX = 600, HOME = new URL('./', self.location.href).href, puts = 0;

self.addEventListener('install', function (e) {
  // Un cache plein ou un reseau lent ne doit pas empecher ce fichier de remplacer l'ancien
  e.waitUntil(fresh().catch(function () {}).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

// Derniere version en ligne, sans passer par le cache du navigateur. Refuse une erreur ou une page de connexion wifi.
// Si l'ecriture echoue (memoire pleine), on jette les tuiles et l'ancienne page plutot que de rester bloque dessus
function page(x) { return new Response(x, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }); }
function store(x) { return caches.open(APP).then(function (c) { return c.put(HOME, page(x)); }); }
function wipe() { return caches.keys().then(function (k) { return Promise.all(k.map(function (n) { return caches.delete(n); })); }); }
function fresh() {
  return fetch(HOME + '?v=' + Date.now(), { cache: 'no-store' }).then(function (r) {
    if (!r.ok || r.redirected) { throw new Error('page'); } return r.text();
  }).then(function (x) {
    if (x.indexOf('<meta name="version"') < 0) { throw new Error('page'); }
    return store(x).catch(function () { return wipe().then(function () { return store(x); }).catch(function () {}); }).then(function () { return x; });
  });
}
function saved() { return caches.open(APP).then(function (c) { return c.match(HOME); }); }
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
  if (q.mode !== 'navigate') { return; } // la verification de version de la page va droit au reseau
  // Ouverture : la version en ligne si elle arrive en 3 s, sinon celle gardee en memoire
  var net = fresh(); e.waitUntil(net.catch(function () {}));
  e.respondWith(saved().catch(function () {}).then(function (hit) {
    if (!hit) { return net.then(page, function () { return fetch(q); }); }
    return Promise.race([net.then(page), new Promise(function (ok) { setTimeout(function () { ok(hit); }, 3000); })]).catch(function () { return hit; });
  }));
});
