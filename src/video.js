  // --- Video, a l'arret seulement : lecteurs officiels de YouTube et Twitch dans Marco, et le site complet en secours.
  // La recherche YouTube passe par le relais (/youtube), qui garde la cle Google ; sans cle, elle s'ouvre sur le site
  var film = null, vmode = get('vmode') === 'twitch' ? 'twitch' : 'youtube', vseen = [], ytOk = null, vAsk = 0;
  try { vseen = JSON.parse(get('videos')) || []; } catch (e) {}
  var SITE = { youtube: 'https://m.youtube.com/', twitch: 'https://m.twitch.tv/' }, NAME = { youtube: 'YouTube', twitch: 'Twitch' };
  function outside(txt, url, cls) { var a = el('a', cls, txt); a.href = url; a.target = '_blank'; a.rel = 'noopener'; return a; }
  function ytId(t) { var m = /(?:youtu\.be\/|[?&]v=|\/(?:embed|shorts|live)\/)([\w-]{11})(?![\w-])/.exec(t); return m && m[1]; }
  function twId(t) { // chaine, ou video en differe
    var m = /twitch\.tv\/videos\/(\d+)/.exec(t); if (m) { return 'v' + m[1]; }
    t = t.trim().replace(/^.*twitch\.tv\//, '').replace(/[\/?].*$/, '').replace(/^@/, '').replace(/\s+/g, '').toLowerCase(); return /^\w{3,25}$/.test(t) ? t : null;
  }
  function vrow(x, sub, img) {
    var b = el('button', 'vr'), i = el('i'), s = el('span'); if (img) { i.style.backgroundImage = 'url("' + img + '")'; } else { i.innerHTML = '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>'; }
    s.appendChild(el('b', '', x.name)); if (sub) { s.appendChild(el('small', '', sub)); } b.appendChild(i); b.appendChild(s); b.onclick = function () { play2(x); }; $('vres').appendChild(b);
  }
  function ytImg(id) { return 'https://i.ytimg.com/vi/' + encodeURIComponent(id) + '/mqdefault.jpg'; }
  function vhome() {
    [].forEach.call($('vs').children, function (b) { b.classList[b.getAttribute('data-v') === vmode ? 'add' : 'remove']('on'); });
    $('vq').placeholder = vmode === 'youtube' ? 'Chercher une vidéo, ou coller un lien' : 'Nom de la chaîne Twitch'; $('vres').textContent = '';
    var l = vseen.filter(function (x) { return x.kind === vmode; });
    l.forEach(function (x) { vrow(x, x.by, vmode === 'youtube' ? ytImg(x.id) : null); });
    if (!l.length) { $('vres').appendChild(el('p', '', vmode === 'youtube' ? 'Tes dernières vidéos apparaîtront ici.' : 'Tape le nom d\'une chaîne : elle restera ici pour la prochaine fois.')); }
    $('vres').appendChild(outside('Ouvrir le site ' + NAME[vmode], SITE[vmode], 'vout'));
  }
  function openVideo() {
    vhome();
    if (ytOk === null && RELAY) { ytOk = false; timed(fetch('https://' + RELAY + '/youtube')).then(function (r) { ytOk = r.status === 200; }).catch(function () { ytOk = null; }); }
  }
  function vsearch() {
    var q = $('vq').value.trim(), id = ++vAsk; $('vq').blur(); if (!q) { vhome(); return; }
    if (vmode === 'twitch') { var c = twId(q); if (c) { play2({ kind: 'twitch', id: c, name: c.charAt(0) === 'v' && /^v\d+$/.test(c) ? 'Vidéo Twitch' : c }); } else { toast('Ce nom de chaîne ne va pas. Écris-le comme sur Twitch.'); } return; }
    var y = ytId(q); if (y) { play2({ kind: 'youtube', id: y, name: 'Vidéo YouTube' }); return; }
    var site = SITE.youtube + 'results?search_query=' + encodeURIComponent(q); $('vres').textContent = '';
    if (!ytOk) { $('vres').appendChild(outside('Voir « ' + q + ' » sur YouTube', site, 'vout main')); $('vres').appendChild(el('p', '', "Le site s'ouvre par-dessus Marco. Touche OK en haut pour revenir.")); return; }
    $('vres').appendChild(el('p', '', 'Recherche…'));
    timed(fetch('https://' + RELAY + '/youtube?q=' + encodeURIComponent(q))).then(function (r) { if (!r.ok) { throw new Error('youtube'); } return r.json(); }).then(function (l) {
      if (id !== vAsk) { return; } $('vres').textContent = '';
      l.forEach(function (x) { vrow({ kind: 'youtube', id: x.id, name: x.name, by: x.by }, x.by, ytImg(x.id)); });
      if (!l.length) { $('vres').appendChild(el('p', '', 'Rien trouvé.')); } $('vres').appendChild(outside('Voir sur le site YouTube', site, 'vout'));
    }).catch(function () { if (id !== vAsk) { return; } $('vres').textContent = ''; $('vres').appendChild(el('p', '', 'La recherche ne répond pas. Essaie sur le site.')); $('vres').appendChild(outside('Voir « ' + q + ' » sur YouTube', site, 'vout main')); });
  }
  function play2(x) {
    if (route.speed > 2.2) { toast('Les vidéos marchent seulement à l\'arrêt.'); return; }
    if (playing) { $('play').onclick(); }
    vseen = [x].concat(vseen.filter(function (o) { return o.kind !== x.kind || o.id !== x.id; })).slice(0, 16); set('videos', JSON.stringify(vseen));
    film = x; var f = el('iframe'), v = /^v\d+$/.test(x.id);
    f.setAttribute('allow', 'autoplay; fullscreen'); f.setAttribute('allowfullscreen', ''); f.setAttribute('webkitallowfullscreen', '');
    f.src = x.kind === 'youtube' ? 'https://www.youtube.com/embed/' + x.id + '?playsinline=1&autoplay=1&rel=0&hl=fr' : 'https://player.twitch.tv/?' + (v ? 'video=' : 'channel=') + x.id + '&parent=' + location.hostname + '&autoplay=true';
    $('vbox').textContent = ''; $('vbox').appendChild(f); $('vt').textContent = x.name;
    $('vgo').href = x.kind === 'youtube' ? SITE.youtube + 'watch?v=' + x.id : SITE.twitch + (v ? 'videos/' + x.id.slice(1) : x.id); $('vgo').textContent = 'Ouvrir sur ' + NAME[x.kind];
    show('vhome', false); show('vplay', true);
    if (x.kind === 'youtube' && x.name === 'Vidéo YouTube') { // titre d'un lien colle
      timed(fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + x.id))).then(function (r) { return r.json(); }).then(function (o) { if (o.title) { x.name = o.title; x.by = o.author_name; set('videos', JSON.stringify(vseen)); if (film === x) { $('vt').textContent = o.title; } } }).catch(function () {});
    }
  }
  function closeFilm() { if (!film) { return; } film = null; $('vbox').textContent = ''; show('vplay', false); show('vhome', true); vhome(); } // retirer le lecteur coupe aussi le son
  function rolling(v) { if (film && v > 2.2) { closeFilm(); toast('Vidéo arrêtée : la voiture roule.'); } }
  $('vback').onclick = closeFilm;
  $('vform').onsubmit = function (e) { e.preventDefault(); vsearch(); };
  $('vq').addEventListener('blur', function () { setTimeout(function () { window.scrollTo(0, 0); }, 50); });
  [].forEach.call($('vs').children, function (b) { b.onclick = function () { vmode = b.getAttribute('data-v'); set('vmode', vmode); $('vq').value = ''; vAsk++; vhome(); }; });
