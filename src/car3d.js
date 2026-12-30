/* Petite citadine noire en 3D, WebGL 1 sans bibliotheque. x = avant, y = haut, z = cote. Metres.
   Ne redessine que si quelque chose bouge, pour menager l'iPad. */
function Car3D(canvas) {
  var V = [], N = [], C = [], count = 0;
  function add(p, n, c) { V.push(p[0], p[1], p[2]); N.push(n[0], n[1], n[2]); C.push(c[0], c[1], c[2], c[3]); count++; }
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function norm(a) { var l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function mix(a, b, t) { return a + (b - a) * t; }
  function curve(pts, x) { // interpolation douce entre points [x, valeur]
    for (var i = 1; i < pts.length; i++) { if (x <= pts[i][0]) { var t = Math.max(0, (x - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0])); return mix(pts[i - 1][1], pts[i][1], t * t * (3 - 2 * t) * .5 + t * .5); } }
    return pts[pts.length - 1][1];
  }
  // Surface f(u, v) echantillonnee, normales lisses ; out = point interieur pour orienter vers l'exterieur
  function patch(f, u0, u1, nu, v0, v1, nv, c, off) {
    var P = [], Q = [], i, j, e = 1e-3;
    for (i = 0; i <= nu; i++) { for (j = 0; j <= nv; j++) {
      var u = mix(u0, u1, i / nu), v = mix(v0, v1, j / nv), p = f(u, v);
      var du = sub(f(u + e, v), f(u - e, v)), dv = sub(f(u, v + e), f(u, v - e)), n = norm(cross(du, dv));
      var o = [p[0] * .35, p[1] - .6, p[2]]; if (n[0] * o[0] + n[1] * o[1] + n[2] * o[2] < 0) { n = [-n[0], -n[1], -n[2]]; }
      if (off) { p = [p[0] + n[0] * off, p[1] + n[1] * off, p[2] + n[2] * off]; }
      P.push(p); Q.push(n);
    } }
    for (i = 0; i < nu; i++) { for (j = 0; j < nv; j++) {
      var a = i * (nv + 1) + j, b = a + 1, d = a + nv + 1, g = d + 1;
      [a, d, b, b, d, g].forEach(function (k) { add(P[k], Q[k], c); });
    } }
  }
  function box(x, y, z, sx, sy, sz, c) {
    [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].forEach(function (n) {
      var a = n[0] ? [0, 1, 0] : [1, 0, 0], b = cross(n, a);
      function q(s, t) { return [x + (n[0] + a[0] * s + b[0] * t) * sx, y + (n[1] + a[1] * s + b[1] * t) * sy, z + (n[2] + a[2] * s + b[2] * t) * sz]; }
      [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]].forEach(function (k) { add(q(k[0], k[1]), n, c); });
    });
  }
  function blob(x, y, z, sx, sy, sz, c) {
    var f = function (u, v) { var s = Math.sin(v); return [Math.cos(u) * s, Math.cos(v), Math.sin(u) * s]; }, i, j;
    for (i = 0; i < 14; i++) { for (j = 0; j < 8; j++) {
      [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]].forEach(function (k) {
        var p = f((i + k[0]) / 14 * 6.2832, (j + k[1]) / 8 * 3.1416);
        add([x + p[0] * sx, y + p[1] * sy, z + p[2] * sz], norm([p[0] / sx, p[1] / sy, p[2] / sz]), c);
      });
    } }
  }

  // Couleurs : r, v, b, brillance
  var PAINT = [.05, .056, .066, 1.1], GLASS = [.13, .19, .25, 1.5], BLACK = [.03, .032, .036, .12], TRIM = [.012, .013, .015, .25],
    CHROME = [.62, .65, .68, .8], RED = [.62, .05, .07, .7], LAMP = [.78, .84, .9, 1.1], PLATE = [.93, .94, .95, .1], BLUE = [.12, .26, .7, .1],
    TYRE = [.035, .035, .04, .05], RIM = [.6, .63, .67, .55], AMBER = [.95, .55, .15, .5];
  var PI = Math.PI, L = 1.97, W = .845, WX = [1.25, -1.22], WR = .315, AR = .375;

  function ring(t, l, w, nf, nr) { // contour vu de dessus, arrondi different devant et derriere
    var c = Math.cos(t), s = Math.sin(t), n = c > 0 ? nf : nr;
    return [l * (c < 0 ? -1 : 1) * Math.pow(Math.abs(c), 2 / n), w * (s < 0 ? -1 : 1) * Math.pow(Math.abs(s), 2 / n)];
  }
  function belt(x) { return curve([[-1.97, .93], [-1.2, .945], [0, .9], [.95, .865], [1.5, .79], [1.85, .71], [1.97, .66]], x); }
  // Caisse : t autour de la voiture, y hauteur
  function wall(t, y) {
    var r = ring(t, L, W, 4.4, 4.8), top = belt(r[0]), k = (y - .47) / .42, i = .05 * k * k * (k > 0 ? 1 : .6);
    if (y > top - .06) { i += .035 * Math.pow((y - top + .06) / .06, 2); }
    return [r[0] * (1 - i * .55), y, r[1] * (1 - i * 1.15)];
  }
  function low(t) { // bas de caisse, remonte au-dessus des roues
    var p = ring(t, L, W, 4.4, 4.8), y = Math.abs(p[0]) > 1.75 ? .19 : .2;
    if (Math.abs(p[1]) > .5) { WX.forEach(function (w) { var d = p[0] - w; if (Math.abs(d) < AR) { y = Math.max(y, WR + Math.sqrt(AR * AR - d * d)); } }); }
    return y;
  }
  function tAt(fn, x, side) { // angle ou le contour passe a l'abscisse x
    var a = 0, b = PI, i, m; for (i = 0; i < 40; i++) { m = (a + b) / 2; if (fn(m)[0] > x) { a = m; } else { b = m; } } return a * side;
  }
  function bodyT(x, s) { return tAt(function (t) { return wall(t, .6); }, x, s); }

  // Echantillons : serres dans les passages de roue
  var xs = [], i, x;
  for (x = -L; x <= L; x += .13) { xs.push(x); }
  WX.forEach(function (w) { for (i = 0; i <= 16; i++) { xs.push(w - AR * Math.cos(i / 16 * PI)); } xs.push(w - AR - .002, w + AR + .002); });
  var ts = [0, PI];
  for (i = 1; i < 18; i++) { ts.push(i / 18 * .5); ts.push(PI - i / 18 * .5); }
  xs.forEach(function (q) { if (Math.abs(q) < 1.9) { ts.push(tAt(function (t) { return ring(t, L, W, 4.4, 4.8); }, q, 1)); } });
  ts.sort(function (a, b) { return a - b; });
  [1, -1].forEach(function (s) {
    for (var k = 0; k < ts.length - 1; k++) {
      var a = ts[k] * s, b = ts[k + 1] * s; if (Math.abs(b - a) < 1e-5) { continue; }
      (function (a, b) {
        patch(function (u, v) { var t = mix(a, b, u), y0 = mix(low(a), low(b), u), y1 = belt(wall(t, .6)[0]); return wall(t, mix(y0, y1, v)); }, 0, 1, 1, 0, 1, 11, PAINT);
        // capot et dessus de caisse
        patch(function (u, v) { var t = mix(a, b, u), p = wall(t, belt(wall(t, .6)[0])), q = 1 - v; return [p[0], p[1] + .055 * (1 - q * q) * Math.min(1, Math.abs(p[2]) / .5), p[2] * q]; }, 0, 1, 1, 0, 1, 5, PAINT);
      })(a, b);
    }
  });
  // dessous sombre
  box(0, .42, 0, 1.7, .22, .6, BLACK); box(0, .24, 0, .8, .05, .76, BLACK);

  // Habitacle : anneau bas vers anneau de toit
  function house(t, v) {
    var a = ring(t, 1.4, .755, 5, 6), b = ring(t, .94, .575, 4.5, 5), e = v + .16 * v * (1 - v);
    var xa = a[0] - .39, xb = b[0] - .56, za = a[1], y0 = belt(xa) - .01, y1 = curve([[-1.5, 1.4], [-.9, 1.455], [-.3, 1.47], [.38, 1.425]], xb);
    return [mix(xa, xb, v), mix(y0, y1, v), mix(za, b[1], v * .6 + v * v * .4)].map(function (q, i) { return i === 1 ? mix(y0, y1, e > 1 ? 1 : e) : q; });
  }
  [1, -1].forEach(function (s) {
    patch(house, 0, s * PI, 56, 0, 1, 7, PAINT);
    patch(function (t, v) { var p = house(t, 1), q = 1 - v; return [p[0], p[1] + .035 * (1 - q * q) * Math.min(1, Math.abs(p[2]) / .3), p[2] * q]; }, 0, s * PI, 56, 0, 1, 5, PAINT);
  });
  function hT(x, s) { return tAt(function (t) { return house(t, .3); }, x, s); }
  function win(x0, x1, v0, v1) { [1, -1].forEach(function (s) { patch(house, hT(x0, s), hT(x1, s), 18, v0, v1, 8, GLASS, .005); }); }
  win(.62, -.16, .06, .9); win(-.22, -.98, .06, .9); win(-1.03, -1.3, .1, .84);
  // joints noirs autour des vitres laterales
  [1, -1].forEach(function (s) { patch(house, hT(.7, s), hT(-1.36, s), 40, .02, .94, 8, TRIM, .002); });
  // pare-brise et lunette
  var ws = hT(.765, 1); patch(house, -ws, ws, 40, .02, .96, 8, TRIM, .003); patch(house, -ws * .97, ws * .97, 40, .06, .93, 8, GLASS, .008);
  var rw = hT(-1.625, 1);
  patch(house, rw, 2 * PI - rw, 30, .2, .93, 8, TRIM, .002); patch(house, rw + .03, 2 * PI - rw - .03, 30, .25, .9, 8, GLASS, .005);
  // becquet et troisieme feu
  patch(function (u, v) { return [mix(-1.36, -1.545, v), 1.442 - .022 * v - .05 * u * u + .012 * Math.sin(v * PI), u * .49]; }, -1, 1, 16, 0, 1, 5, PAINT);
  box(-1.545, 1.408, 0, .006, .009, .16, RED);

  // Decor plaque sur la caisse
  function onBody(t0, t1, y0, y1, c, off, nu, nv) { patch(wall, t0, t1, nu || 14, y0, y1, nv || 5, c, off || .006); }
  function both(x0, x1, y0, y1, c, off) { [1, -1].forEach(function (s) { onBody(bodyT(x0, s), bodyT(x1, s), y0, y1, c, off); }); }
  function shape(x0, x1, lo, hi, c, off) { // contour libre : hauteurs selon u de 0 a 1
    [1, -1].forEach(function (s) { var a = bodyT(x0, s), b = bodyT(x1, s);
      patch(function (u, v) { return wall(mix(a, b, u), mix(lo(u), hi(u), v)); }, 0, 1, 18, 0, 1, 6, c, off); });
  }
  // phares
  shape(1.93, 1.58, function (u) { return .53 + .05 * u; }, function (u) { return .625 + .075 * u - .05 * u * u * u; }, TRIM, .005);
  shape(1.925, 1.61, function (u) { return .54 + .05 * u; }, function (u) { return .612 + .07 * u - .05 * u * u * u; }, LAMP, .009);
  [1, -1].forEach(function (s) { [[1.88, .032], [1.78, .036]].forEach(function (h) { var p = wall(bodyT(h[0], s), .598); blob(p[0], p[1], p[2], h[1] * .7, h[1], h[1] * .7, CHROME); }); });
  // calandre, prise d'air, antibrouillards
  var gt = bodyT(1.935, 1), it = bodyT(1.925, 1);
  onBody(-gt, gt, .53, .615, TRIM, .006, 30); onBody(-gt, gt, .57, .577, CHROME, .012, 30, 1);
  onBody(-it, it, .235, .35, TRIM, .006, 30); [.262, .29, .318].forEach(function (y) { onBody(-it, it, y, y + .006, [.09, .1, .11, .3], .01, 30, 1); });
  both(1.9, 1.78, .27, .35, TRIM, .006); both(1.888, 1.8, .285, .335, LAMP, .01);
  // plaques sans numero
  function plate(x, y) { var d = x > 0 ? 1 : -1; box(x, y, 0, .012, .055, .25, PLATE); box(x + d * .002, y, .235, .012, .055, .018, BLUE); box(x + d * .002, y, -.235, .012, .055, .018, BLUE); }
  plate(1.972, .43); plate(-1.968, .56);
  // feux arriere
  shape(-1.62, -1.935, function (u) { return .74 - .03 * u; }, function (u) { return .855 + .02 * u; }, RED, .008);
  shape(-1.7, -1.925, function (u) { return .775; }, function (u) { return .805; }, [.95, .8, .78, .6], .012);
  both(-1.9, -1.95, .3, .33, RED, .008);
  var bt = bodyT(-1.9, 1); onBody(bt, 2 * PI - bt, .19, .29, TRIM, .006, 30);
  // joint de hayon et de pare-chocs
  onBody(bt, 2 * PI - bt, .468, .474, TRIM, .004, 30, 1);
  // portes, poignees, baguette
  [.83, -.17, -.93].forEach(function (d, k) { both(d + .005, d - .005, k === 2 ? .7 : .26, .87, TRIM, .004); });
  both(.83, -.8, .255, .262, TRIM, .004);
  both(.02, -.12, .755, .775, [.09, .1, .115, 1], .02); both(-.72, -.86, .765, .785, [.09, .1, .115, 1], .02);
  both(1.52, 1.44, .665, .685, AMBER, .006);
  // retroviseurs
  [1, -1].forEach(function (s) { blob(.6, .965, s * .875, .075, .062, .105, PAINT); box(.62, .915, s * .79, .03, .02, .06, TRIM); box(.528, .965, s * .885, .003, .038, .07, GLASS); });
  // essuie-glaces
  box(.87, .925, .12, .012, .006, .3, TRIM);

  // Roues
  WX.forEach(function (wx) { [1, -1].forEach(function (s) {
    var o = s * .795, n = 28, k;
    function q(r, a, z) { return [wx + Math.cos(a) * r, WR + Math.sin(a) * r, z]; }
    function band(r0, z0, r1, z1, c, a0, a1, m) {
      for (var j = 0; j < m; j++) {
        var a = mix(a0, a1, j / m), b = mix(a0, a1, (j + 1) / m), A = q(r0, a, z0), B = q(r0, b, z0), D = q(r1, a, z1), E = q(r1, b, z1);
        var nr = (z1 - z0) * s, nz = (r0 - r1) * s, l = Math.sqrt(nr * nr + nz * nz) || 1;
        var na = [Math.cos(a) * -nr * (r1 < r0 ? -1 : 1) / l, Math.sin(a) * -nr * (r1 < r0 ? -1 : 1) / l, Math.abs(nz) / l * s], nb = [Math.cos(b) * -nr * (r1 < r0 ? -1 : 1) / l, Math.sin(b) * -nr * (r1 < r0 ? -1 : 1) / l, na[2]];
        add(A, na, c); add(B, nb, c); add(D, na, c); add(D, na, c); add(B, nb, c); add(E, nb, c);
      }
    }
    band(WR, o - s * .2, WR, o - s * .02, TYRE, 0, 2 * PI, n);
    for (k = 0; k < n; k++) { // bande de roulement
      var a = k / n * 2 * PI, b = (k + 1) / n * 2 * PI, A = q(WR, a, o - s * .2), B = q(WR, b, o - s * .2), D = q(WR, a, o - s * .02), E = q(WR, b, o - s * .02);
      var na = [Math.cos(a), Math.sin(a), 0], nb = [Math.cos(b), Math.sin(b), 0];
      add(A, na, TYRE); add(B, nb, TYRE); add(D, na, TYRE); add(D, na, TYRE); add(B, nb, TYRE); add(E, nb, TYRE);
    }
    band(WR, o - s * .02, WR - .02, o, TYRE, 0, 2 * PI, n); band(WR - .02, o, .222, o, TYRE, 0, 2 * PI, n);
    band(.222, o + s * .001, .2, o - s * .004, RIM, 0, 2 * PI, n); band(.2, o - s * .03, 0, o - s * .03, TRIM, 0, 2 * PI, n);
    for (k = 0; k < 9; k++) { var m = k / 9 * 2 * PI; band(.202, o - s * .003, .05, o - s * .001, RIM, m - .19, m + .19, 2); }
    band(.062, o + s * .002, 0, o + s * .004, RIM, 0, 2 * PI, 18);
  }); });

  // --- WebGL
  var gl, prog, U, shadow, self = this, yaw = -.62, pitch = .2, vy = 0, goal = null, drag = null, raf = 0, last = 0, touched = 0;
  var VS = 'attribute vec3 p,n;attribute vec4 c;uniform mat4 m;varying vec3 P,Q;varying vec4 K;void main(){P=p;Q=n;K=c;gl_Position=m*vec4(p,1.);}';
  var FS = 'precision mediump float;varying vec3 P,Q;varying vec4 K;uniform vec3 e;uniform float s;void main(){' +
    'if(s>.5){float d=length(vec2(P.x/2.45,P.z/1.3));float a=.5*pow(clamp(1.-d,0.,1.),1.3);gl_FragColor=vec4(vec3(.08,.09,.11)*a,a);return;}' +
    'vec3 v=normalize(e-P),n=normalize(Q);if(dot(n,v)<0.)n=-n;' +
    'float d=max(dot(n,normalize(vec3(.35,.85,.45))),0.),f=pow(1.-max(dot(n,v),0.),3.);vec3 r=reflect(-v,n);' +
    'float sky=smoothstep(.02,.22,r.y)*.6+smoothstep(.6,.75,r.y)*.4;' +
    'vec3 env=mix(vec3(.2,.21,.23),vec3(.86,.92,1.),sky);' +
    'float sp=pow(max(dot(r,normalize(vec3(.35,.85,.45))),0.),40.);' +
    'vec3 c=K.rgb*(.5+.65*d)+env*K.a*(.05+.1*sky+.55*f)+vec3(sp*.35*K.a);' +
    'gl_FragColor=vec4(pow(clamp(c,0.,1.),vec3(.82)),1.);}';
  function buf(data) { var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW); return b; }
  function setup() {
    var o = { alpha: true, antialias: true }; gl = canvas.getContext('webgl', o) || canvas.getContext('experimental-webgl', o);
    if (!gl) { return false; }
    prog = gl.createProgram();
    [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]].forEach(function (d) { var h = gl.createShader(d[0]); gl.shaderSource(h, d[1]); gl.compileShader(h); gl.attachShader(prog, h); });
    gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { return false; }
    gl.useProgram(prog);
    U = { m: gl.getUniformLocation(prog, 'm'), e: gl.getUniformLocation(prog, 'e'), s: gl.getUniformLocation(prog, 's') };
    [['p', V, 3], ['n', N, 3], ['c', C, 4]].forEach(function (d) { buf(d[1]); var l = gl.getAttribLocation(prog, d[0]); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, d[2], gl.FLOAT, false, 0, 0); });
    gl.enable(gl.DEPTH_TEST); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0);
    return true;
  }
  // ombre au sol, ajoutee en fin de tampon
  shadow = count; [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]].forEach(function (k) { add([k[0] * 2.5, 0, k[1] * 1.35], [0, 1, 0], BLACK); });

  function draw() {
    var w = canvas.clientWidth, h = canvas.clientHeight, d = Math.min(window.devicePixelRatio || 1, 2);
    if (!gl || !w || !h) { return; }
    if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) { canvas.width = Math.round(w * d); canvas.height = Math.round(h * d); }
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    var asp = w / h, D = 8.2, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), ty = .62;
    var F = [cy * cp, sp, sy * cp], eye = [F[0] * D, ty + F[1] * D, F[2] * D], R = norm(cross([0, 1, 0], F)), T = cross(F, R);
    var fx = Math.min(3.62, 3.62 * 1.0 / Math.max(1, 1)), k = fx, near = 3, far = 14, a = (far + near) / (near - far), b = 2 * far * near / (near - far);
    var t = [-(R[0] * eye[0] + R[1] * eye[1] + R[2] * eye[2]), -(T[0] * eye[0] + T[1] * eye[1] + T[2] * eye[2]), -(F[0] * eye[0] + F[1] * eye[1] + F[2] * eye[2])];
    var X = k, Y = k * asp;
    gl.uniformMatrix4fv(U.m, false, new Float32Array([R[0] * X, T[0] * Y, F[0] * a, -F[0], R[1] * X, T[1] * Y, F[1] * a, -F[1], R[2] * X, T[2] * Y, F[2] * a, -F[2], t[0] * X, t[1] * Y, t[2] * a + b, -t[2]]));
    gl.uniform3f(U.e, eye[0], eye[1], eye[2]);
    gl.enable(gl.BLEND); gl.depthMask(false); gl.uniform1f(U.s, 1); gl.drawArrays(gl.TRIANGLES, shadow, 6);
    gl.disable(gl.BLEND); gl.depthMask(true); gl.uniform1f(U.s, 0); gl.drawArrays(gl.TRIANGLES, 0, shadow);
  }
  function wrap(a) { while (a > PI) { a -= 2 * PI; } while (a < -PI) { a += 2 * PI; } return a; }
  function step(t) {
    raf = 0; var dt = Math.min((t - last) / 16.7, 3) || 1; last = t; var more = false;
    if (!drag) {
      if (Math.abs(vy) > .0004) { yaw += vy * dt; vy *= Math.pow(.94, dt); more = true; }
      else if (goal) {
        var dy = wrap(goal[0] - yaw), dp = goal[1] - pitch, k = 1 - Math.pow(.93, dt);
        yaw += dy * k; pitch += dp * k; if (Math.abs(dy) + Math.abs(dp) > .002) { more = true; } else { goal = null; }
      }
    }
    draw(); if (more) { kick(); }
  }
  function kick() { if (!raf) { raf = requestAnimationFrame(step); } }
  function start(x, y) { drag = [x, y]; vy = 0; goal = null; touched = Date.now(); }
  function move(x, y) {
    if (!drag) { return; }
    var d = (x - drag[0]) * .011; yaw = wrap(yaw + d); vy = vy * .5 + d * .5; pitch = Math.max(.03, Math.min(1.1, pitch + (y - drag[1]) * .006));
    drag = [x, y]; touched = Date.now(); kick();
  }
  function end() { if (drag) { if (Date.now() - touched > 80) { vy = 0; } drag = null; touched = Date.now(); kick(); } }
  canvas.addEventListener('touchstart', function (e) { start(e.touches[0].clientX, e.touches[0].clientY); });
  canvas.addEventListener('touchmove', function (e) { move(e.touches[0].clientX, e.touches[0].clientY); });
  canvas.addEventListener('touchend', end); canvas.addEventListener('touchcancel', end);
  canvas.addEventListener('mousedown', function (e) { start(e.clientX, e.clientY); });
  window.addEventListener('mousemove', function (e) { move(e.clientX, e.clientY); }); window.addEventListener('mouseup', end);
  canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); gl = null; });
  canvas.addEventListener('webglcontextrestored', function () { if (setup()) { kick(); } });
  window.addEventListener('resize', kick);
  self.ok = setup(); self.draw = kick;
  self.look = function (y, p) { if (y !== undefined) { yaw = y; pitch = p; } draw(); };
  // En roulant on passe derriere la voiture, a l'arret on revient de trois quarts ; le doigt garde la main 20 s
  var mode = null;
  self.driving = function (on) { if (on !== mode && Date.now() - touched > 20000 && !drag) { mode = on; goal = on ? [PI, .3] : [-.62, .2]; kick(); } };
  self.triangles = count / 3;
  if (self.ok) { kick(); }
}
