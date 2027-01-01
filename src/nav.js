  // --- GPS : adresses par Photon et la Base Adresse Nationale, itineraire par Valhalla (FOSSGIS), sans compte. Pas de trafic en direct.
  // nav = trajet en cours : pts (points), cum (metres depuis le depart), man (manoeuvres), prog (metres faits), going (guidage lance)
  var nav = null, voice = get('voice') !== 'off', autoZoom = true, zoomAt = 0, freeAt = 0, line = null, casing = null, pin = null, asked = 0, wantTag = null;
  function dist(a, b) { var k = Math.cos(a[0] * Math.PI / 180), x = (b[1] - a[1]) * 111320 * k, y = (b[0] - a[0]) * 111320; return Math.sqrt(x * x + y * y); }
  function decode(s) { // polyline a 6 decimales
    var i = 0, la = 0, lo = 0, out = [];
    function one() { var b, sh = 0, r = 0; do { b = s.charCodeAt(i++) - 63; r |= (b & 31) << sh; sh += 5; } while (b >= 32); return r & 1 ? ~(r >> 1) : r >> 1; }
    while (i < s.length) { la += one(); lo += one(); out.push([la / 1e6, lo / 1e6]); }
    return out;
  }
  function far(m) { return m < 1000 ? Math.max(0, m < 100 ? Math.round(m / 10) * 10 : Math.round(m / 50) * 50) + ' m' : (m < 10000 ? euro(m / 1000, 1) : Math.round(m / 1000)) + ' km'; }
  function lasts(s) { var m = Math.max(1, Math.round(s / 60)); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + two(m % 60); }
  function clockAt(s) { var d = new Date(Date.now() + s * 1000); return two(d.getHours()) + ':' + two(d.getMinutes()); }

  // Voix : elle sort de l'iPad, la musique continue sur le telephone
  function say(t) {
    if (!voice || !window.speechSynthesis || !t) { return; }
    try { speechSynthesis.cancel(); var u = new SpeechSynthesisUtterance(t); u.lang = 'fr-FR'; u.rate = 1; speechSynthesis.speak(u); say.last = u; } catch (e) {}
  }
  function tidyVoice(t) { return (t || '').replace(/(Ensuite, )([A-ZÉ])/g, function (m, a, b) { return a + b.toLowerCase(); }); }
  function spokenFar(m) { return m >= 950 ? (Math.round(m / 500) / 2 === 1 ? 'un kilomètre' : String(Math.round(m / 500) / 2).replace('.', ',') + ' kilomètres') : Math.round(m / 50) * 50 + ' mètres'; }

  // Fleches dessinees : une tige puis une branche a l'angle du virage
  var ANGLE = { 9: 45, 10: 90, 11: 135, 14: -135, 15: -90, 16: -45, 18: 40, 19: -40, 20: 40, 21: -40, 23: 25, 24: -25, 2: 0, 3: 0 };
  function turnIcon(m) {
    var t = m.type, S = '<svg viewBox="0 0 48 48">';
    if (t >= 4 && t <= 6) { return S + '<path d="M14 43V7M14 9h21l-6 8 6 8H14"/></svg>'; }
    if (t === 12 || t === 13) { return S + '<g' + (t === 12 ? ' transform="matrix(-1 0 0 1 48 0)"' : '') + '><path d="M34 43V17a10 10 0 0 0-20 0v15M6 25l8 8 8-8"/></g></svg>'; }
    var ring = t === 26 || t === 27, a = ring ? turnAngle(m) : ANGLE[t] || 0, r = a * Math.PI / 180, cy = ring ? 25 : a > 100 || a < -100 ? 20 : 27, R = ring ? 9 : 0, L = ring ? 22 : a > 100 || a < -100 ? 18 : 18;
    var x1 = 24 + Math.sin(r) * R, y1 = cy - Math.cos(r) * R, x2 = 24 + Math.sin(r) * L, y2 = cy - Math.cos(r) * L;
    function head(d) { return (x2 - Math.sin(r + d) * (ring ? 7 : 9)).toFixed(1) + ' ' + (y2 + Math.cos(r + d) * (ring ? 7 : 9)).toFixed(1); }
    return S + (ring ? '<circle cx="24" cy="25" r="9" stroke-width="4"/><path d="M24 46V34"/><path d="M' + x1.toFixed(1) + ' ' + y1.toFixed(1) + 'L' : '<path d="M24 45V' + cy + 'L') + x2.toFixed(1) + ' ' + y2.toFixed(1) + '"/><path d="M' + head(.75) + 'L' + x2.toFixed(1) + ' ' + y2.toFixed(1) + 'L' + head(-.75) + '"/>' +
      (ring && m.roundabout_exit_count ? '<text x="24" y="29.5">' + m.roundabout_exit_count + '</text>' : '') + '</svg>';
  }
  function turnAngle(m) {
    var k = nav ? nav.man.indexOf(m) : -1, out = m.type === 26 && nav && nav.man[k + 1] ? nav.man[k + 1] : m, a = ((out.bearing_after - m.bearing_before) % 360 + 540) % 360 - 180;
    return m.type === 27 ? 40 : isNaN(a) ? 90 : a;
  }
  function street(m) {
    var s = m.sign, l = s && (s.exit_toward_elements || s.exit_branch_elements || s.exit_name_elements);
    if (l && l.length) { return (s.exit_number_elements ? 'Sortie ' + s.exit_number_elements[0].text + ', ' : 'Direction ') + l.slice(0, 2).map(function (x) { return x.text; }).join(', '); }
    if (m.type >= 4 && m.type <= 6) { return nav.dest.name; }
    return (m.street_names || m.begin_street_names || []).slice(0, 2).join(', ') || m.instruction.replace(/\.$/, '');
  }

  // --- Itineraire
  function route(dest, again) {
    var p = spot || place(); if (!p) { toast("J'attends ta position pour calculer la route."); return; }
    var id = ++asked, from0 = { lat: p[0], lon: p[1] };
    if (route.head !== undefined && route.speed > 3) { from0.heading = Math.round(route.head); from0.heading_tolerance = 60; }
    if (!again) { $('p-name').textContent = dest.name; $('p-sub').textContent = 'Calcul de la route…'; $('go2').disabled = true; $('preview').className = ''; show('where', false); }
    var q = { locations: [from0, { lat: dest.ll[0], lon: dest.ll[1] }], costing: 'auto', directions_options: { language: 'fr-FR', units: 'kilometers' } };
    return timed(fetch('https://valhalla1.openstreetmap.de/route?json=' + encodeURIComponent(JSON.stringify(q)))).then(function (r) { return r.json().then(function (j) { if (!r.ok) { var e = new Error('route'); e.no = r.status === 400; throw e; } return j; }); }).then(function (j) {
      if (id !== asked || (again && !nav)) { return; }
      var t = j.trip, l = t.legs[0], pts = decode(l.shape), cum = [0], i;
      for (i = 1; i < pts.length; i++) { cum.push(cum[i - 1] + dist(pts[i - 1], pts[i])); }
      nav = { dest: dest, pts: pts, cum: cum, man: l.maneuvers, total: cum[cum.length - 1], time: t.summary.time, toll: t.summary.has_toll, seg: 0, prog: 0, going: !!again, said: {}, off: 0, offAt: 0, calcAt: Date.now(), show: null };
      draw(); if (again) { guide(p, route.speed || 0, 20); return; }
      $('p-sub').textContent = lasts(nav.time) + ', ' + far(nav.total) + ', arrivée à ' + clockAt(nav.time) + (nav.toll ? ', péage' : ''); $('go2').disabled = false;
      free(); fit();
    }).catch(function (e) {
      if (id !== asked) { return; }
      if (again) { if (nav) { nav.calcAt = Date.now(); } return; }
      $('p-sub').textContent = e.no ? 'Pas de route trouvée vers cet endroit.' : 'Route indisponible. Vérifie la connexion, puis réessaie.';
    });
  }
  function fit() { if (nav && map) { glide(0); map.fitBounds(L.latLngBounds(nav.pts), { paddingTopLeft: [50, 50], paddingBottomRight: [110, 190], animate: false }); } }
  function draw() {
    if (!map) { return; }
    if (!line) {
      var rd = L.svg({ padding: .15 });
      casing = L.polyline([], { renderer: rd, weight: 15, color: '#fff', opacity: 1, lineCap: 'round', lineJoin: 'round', interactive: false, className: 'rcase' });
      line = L.polyline([], { renderer: rd, weight: 9, color: '#2f6fed', opacity: 1, lineCap: 'round', lineJoin: 'round', interactive: false, className: 'rline' });
      pin = L.marker([0, 0], { interactive: false, icon: L.divIcon({ className: '', iconSize: [44, 56], iconAnchor: [22, 54], html: '<svg id="flag" viewBox="0 0 44 56" width="44" height="56"><path d="M22 54C10 38 3 30 3 21a19 19 0 0 1 38 0c0 9-7 17-19 33z"/><circle cx="22" cy="21" r="7"/></svg>' }) });
    }
    casing.setLatLngs(nav.pts).addTo(map); line.setLatLngs(nav.pts).addTo(map); pin.setLatLng(nav.dest.ll).addTo(map);
  }
  function start2() {
    if (!nav) { return; }
    nav.going = true; document.body.classList.add('nav'); show('preview', false); show('turn', true); show('trip', true); autoZoom = true; zoomAt = 0;
    set('dest', JSON.stringify({ d: nav.dest, at: Date.now() }));
    follow = true; $('center').classList.add('on'); say(tidyVoice(nav.man[0].verbal_pre_transition_instruction || nav.man[0].instruction));
    if (spot && map) { map.setView(spot, 17, { animate: false }); guide(spot, route.speed || 0, 20); }
  }
  function stop2() {
    asked++; nav = null; set('dest', null); document.body.classList.remove('nav');
    ['preview', 'turn', 'trip'].forEach(function (x) { show(x, false); }); show('where', true);
    if (line) { casing.remove(); line.remove(); pin.remove(); }
    if (window.speechSynthesis) { speechSynthesis.cancel(); }
    if (!inFuel()) { follow = true; $('center').classList.add('on'); if (spot && map && view === 'map') { map.setView(spot, 16, { animate: false }); } }
  }
  // Place la position sur la route : d'abord pres du dernier point connu, sinon partout. Renvoie le point a afficher
  function snap(ll) {
    var n = nav, best = null, k = Math.cos(ll[0] * Math.PI / 180);
    function scan(a, b) {
      for (var i = Math.max(0, a); i < Math.min(n.pts.length - 1, b); i++) {
        var p = n.pts[i], q = n.pts[i + 1], x = (q[1] - p[1]) * k, y = q[0] - p[0], X = (ll[1] - p[1]) * k, Y = ll[0] - p[0], s = x * x + y * y, u = s ? Math.max(0, Math.min(1, (X * x + Y * y) / s)) : 0;
        var c = [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u], d = dist(ll, c);
        if (!best || d < best.d) { best = { d: d, i: i, ll: c, m: n.cum[i] + (n.cum[i + 1] - n.cum[i]) * u, h: Math.atan2(x, y) }; }
      }
    }
    var a = n.seg, b = n.seg; while (a > 0 && n.prog - n.cum[a] < 80) { a--; } while (b < n.pts.length - 1 && n.cum[b] - n.prog < 700) { b++; }
    scan(a, b + 1); if (!best || best.d > 60) { scan(0, n.pts.length); }
    return best;
  }
  function guide(ll, v, acc) {
    var n = nav; if (!n || !n.going) { return null; }
    var s = snap(ll), now = Date.now(), lost = s.d > Math.max(45, acc * 1.5);
    if (lost) { // hors de la route : nouveau calcul au bout de 3 positions en roulant
      if (v > 1.5) { n.off++; }
      if (n.off >= 3 && now - n.calcAt > 10000) { n.calcAt = now; n.off = 0; $('t-street').textContent = 'Je recalcule la route…'; route(n.dest, true); }
      return null;
    }
    n.off = 0; n.seg = s.i; n.prog = s.m; n.head = s.h;
    var i = 1; while (i < n.man.length - 1 && n.cum[n.man[i].begin_shape_index] < n.prog + 4) { i++; }
    var m = n.man[i], d = Math.max(0, n.cum[m.begin_shape_index] - n.prog), rest = n.total - n.prog, prev = n.man[i - 1];
    var len = Math.max(1, n.cum[m.begin_shape_index] - n.cum[prev.begin_shape_index]), time = prev.time * Math.min(1, d / len), j;
    for (j = i; j < n.man.length; j++) { time += n.man[j].time; }
    if (n.show !== i) { n.show = i; $('t-icon').innerHTML = turnIcon(m); $('t-street').textContent = street(m); }
    $('t-dist').textContent = far(d);
    var nx = n.man[i + 1], close = nx && n.cum[nx.begin_shape_index] - n.cum[m.begin_shape_index] < 250 && m.type !== 26;
    if (close && n.shown2 !== i) { n.shown2 = i; $('t-next').innerHTML = '<span>Puis</span>' + turnIcon(nx) + '<b></b>'; $('t-next').lastChild.textContent = street(nx); } show('t-next', !!close);
    $('r-at').textContent = clockAt(time); $('r-min').textContent = lasts(time); $('r-km').textContent = far(rest);
    // Annonces : loin, puis juste avant
    var near = Math.max(35, v * 6), away = Math.max(250, v * 22), key = m.begin_shape_index, said = n.said[key] || 0;
    if (rest < 30 && i === n.man.length - 1) { say('Tu es arrivé.'); $('t-dist').textContent = 'Arrivé'; n.going = false; set('dest', null); setTimeout(function () { if (nav === n) { stop2(); } }, 12000); return s.ll; }
    if (d <= near && said < 3) { n.said[key] = 3; say(tidyVoice(m.verbal_pre_transition_instruction || m.instruction)); }
    else if (d <= away && d > near + 60 && said < 2) { n.said[key] = 2; var t = m.verbal_transition_alert_instruction || m.instruction; say('Dans ' + spokenFar(d) + ', ' + t.charAt(0).toLowerCase() + tidyVoice(t.slice(1))); }
    else if (v > 22 && d <= 2050 && d > 1500 && said < 1) { n.said[key] = 1; t = m.verbal_transition_alert_instruction || m.instruction; say('Dans ' + spokenFar(d) + ', ' + t.charAt(0).toLowerCase() + tidyVoice(t.slice(1))); }
    // La partie deja faite disparait
    if (view === 'map') { var left = [s.ll].concat(n.pts.slice(s.i + 1)); casing.setLatLngs(left); line.setLatLngs(left); }
    if (!follow && !inFuel() && now - freeAt > 15000) { follow = true; $('center').classList.add('on'); }
    if (follow && autoZoom && view === 'map' && now - zoomAt > 6000) {
      var z = d < 180 && v < 17 ? 18 : v > 24 ? 15 : v > 15 ? 16 : 17; if (map.getZoom() !== z) { zoomAt = now; map.setView(ahead(s.ll, z), z, { animate: false }); }
    }
    return s.ll;
  }
  // Cap lu un peu en avant sur la route : la carte commence a tourner juste avant le virage
  function along(m) { var n = nav, i = n.seg; while (i > 0 && n.cum[i] > m) { i--; } while (i < n.pts.length - 2 && n.cum[i + 1] < m) { i++; } var w = Math.max(0, Math.min(1, (m - n.cum[i]) / Math.max(.1, n.cum[i + 1] - n.cum[i]))), a = n.pts[i], b = n.pts[i + 1]; return [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w]; }
  function bearing() { var a = along(Math.max(0, nav.prog - 4)), b = along(Math.min(nav.total, nav.prog + 16)); if (dist(a, b) < 2) { return (nav.head * 180 / Math.PI + 360) % 360; } return (Math.atan2((b[1] - a[1]) * Math.cos(a[0] * Math.PI / 180), b[0] - a[0]) * 180 / Math.PI + 360) % 360; }
  // En guidage, la voiture laisse de la place devant elle
  function ahead(ll, z) {
    if (up || !nav || !nav.going || nav.head === undefined) { return ll; } // carte tournee : la voiture est deja placee en bas
    z = z || map.getZoom(); var s = map.getSize(), p = map.project(ll, z);
    return map.unproject([p.x + Math.sin(nav.head) * s.x * .2, p.y - Math.cos(nav.head) * s.y * .2], z);
  }

  // --- Choix de la destination
  var recents = [], homes = {}, typeT = null, typed = 0;
  try { recents = JSON.parse(get('recents')) || []; } catch (e) {} try { homes = JSON.parse(get('lieux')) || {}; } catch (e) {}
  var ICON = { maison: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', travail: 'M4 8h16v11H4zM9 8V5h6v3', pin: 'M12 21c-5-6-7-9-7-12a7 7 0 0 1 14 0c0 3-2 6-7 12zM12 11.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z', old: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7.500V12l3 2' };
  function destRow(ic, name, sub, fn) {
    var b = el('button', 'dr'); b.innerHTML = '<svg viewBox="0 0 24 24"><path d="' + ICON[ic] + '"/></svg>'; var s = el('span'); s.appendChild(el('b', '', name)); if (sub) { s.appendChild(el('small', '', sub)); }
    b.appendChild(s); b.onclick = fn; $('dres').appendChild(b);
  }
  function kmOf(ll) { var p = place(); if (!p) { return ''; } return far(dist(p, ll)); }
  function start0() { // page de depart : maison, travail, derniers trajets
    $('dres').textContent = '';
    if (wantTag) { $('dres').appendChild(el('p', '', wantTag === 'maison' ? "Tape l'adresse de ta maison." : "Tape l'adresse de ton travail.")); return; }
    ['maison', 'travail'].forEach(function (k) {
      var n = k === 'maison' ? 'Maison' : 'Travail', h = homes[k];
      destRow(k, n, h ? h.name + ', ' + kmOf(h.ll) : "Toucher pour l'enregistrer", function () { if (h) { choose({ name: n, ll: h.ll }, true); } else { wantTag = k; start0(); $('dq').focus(); } });
    });
    recents.forEach(function (r) { destRow('old', r.name, [r.sub, kmOf(r.ll)].filter(Boolean).join(', '), function () { choose(r); }); });
  }
  function choose(d, keep) {
    $('dq').blur();
    if (wantTag) { homes[wantTag] = { name: d.name + (d.sub ? ', ' + d.sub : ''), ll: d.ll }; set('lieux', JSON.stringify(homes)); toast(wantTag === 'maison' ? 'Maison enregistrée.' : 'Travail enregistré.'); wantTag = null; $('dq').value = ''; start0(); return; }
    if (!keep) { recents = [d].concat(recents.filter(function (r) { return r.name !== d.name || dist(r.ll, d.ll) > 50; })).slice(0, 6); set('recents', JSON.stringify(recents)); }
    closeDest(); route(d);
  }
  function openDest() { wantTag = null; $('dq').value = ''; start0(); show('dest', true); }
  function closeDest() { $('dq').blur(); show('dest', false); window.scrollTo(0, 0); }
  function photon(f) {
    var p = f.properties, st = [p.housenumber, p.street].filter(Boolean).join(' '), city = [p.postcode, p.city || (p.type === 'city' ? p.name : p.county)].filter(Boolean).join(' '), name = p.name || st;
    return { name: name || city, sub: [p.name && st ? st : '', city !== name ? city : '', p.countrycode && p.countrycode !== 'FR' ? p.country : ''].filter(Boolean).join(', '), ll: [f.geometry.coordinates[1], f.geometry.coordinates[0]], key: (p.housenumber || '') + (p.postcode || '') + (p.street || '') };
  }
  function look() {
    var q = $('dq').value.trim(), id = ++typed, p = place(); if (q.length < 3) { start0(); return; }
    var near = p ? '&lat=' + p[0].toFixed(2) + '&lon=' + p[1].toFixed(2) : '', no = function () { return null; };
    var a = timed(fetch('https://photon.komoot.io/api/?limit=6&lang=fr' + near + '&q=' + encodeURIComponent(q))).then(function (r) { if (!r.ok) { throw new Error('adresse'); } return r.json(); }).catch(no);
    // Numeros de rue en France : la base officielle est plus complete
    var b = /\d/.test(q) ? timed(fetch('https://data.geopf.fr/geocodage/search?limit=2' + near + '&q=' + encodeURIComponent(q))).then(function (r) { return r.json(); }).catch(no) : Promise.resolve(null);
    Promise.all([a, b]).then(function (r) {
      if (id !== typed) { return; } $('dres').textContent = '';
      var l = [], seenK = {};
      ((r[1] && r[1].features) || []).forEach(function (f) { var x = f.properties; if (x.type === 'housenumber' && x.score > .7) { l.push({ name: x.name, sub: x.postcode + ' ' + x.city, ll: [f.geometry.coordinates[1], f.geometry.coordinates[0]], key: x.housenumber + x.postcode + x.street }); } });
      ((r[0] && r[0].features) || []).map(photon).forEach(function (x) { l.push(x); });
      l = l.filter(function (x) { var k = x.key.toLowerCase() || x.name + x.sub; k = /^\d/.test(x.key) && x.name.indexOf(x.key.replace(/\D.*/, '')) !== 0 ? x.name + x.sub : k; if (!x.name || seenK[k]) { return false; } seenK[k] = 1; return true; }).slice(0, 7);
      if (!l.length) { $('dres').appendChild(el('p', '', r[0] ? 'Rien trouvé. Essaie avec la ville.' : 'Recherche indisponible. Vérifie la connexion.')); return; }
      l.forEach(function (x) { delete x.key; destRow('pin', x.name, [x.sub, kmOf(x.ll)].filter(Boolean).join(', '), function () { choose(x); }); });
    });
  }
  $('where').onclick = openDest; $('dclose').onclick = closeDest;
  $('dq').addEventListener('input', function () { clearTimeout(typeT); typeT = setTimeout(look, 350); });
  $('dform').onsubmit = function (e) { e.preventDefault(); clearTimeout(typeT); $('dq').blur(); look(); };
  $('dq').addEventListener('blur', function () { setTimeout(function () { window.scrollTo(0, 0); }, 50); });
  $('go2').onclick = start2; $('p-no').onclick = stop2; $('r-stop').onclick = stop2;
  function mute() { $('r-voice').className = voice ? '' : 'off'; $('r-voice').setAttribute('aria-label', voice ? 'Couper la voix' : 'Remettre la voix'); }
  $('r-voice').onclick = function () { voice = !voice; set('voice', voice ? 'on' : 'off'); mute(); if (voice) { say('Voix activée.'); } else if (window.speechSynthesis) { speechSynthesis.cancel(); } }; mute();
  // Marco relancee en plein trajet : on repropose la meme destination
  function resume() { var d = null; try { d = JSON.parse(get('dest')); } catch (e) {} if (d && Date.now() - d.at < 5400000 && !nav && !demo) { route(d.d); } }
