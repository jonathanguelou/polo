/* Affiche la voiture (src/model.json) en 3D, WebGL 1 sans bibliotheque. x = avant, y = haut, z = cote. Metres.
   Ne redessine que si quelque chose bouge, pour menager l'iPad. */
function Car3D(canvas, model) {
  var PI = Math.PI;
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function norm(a) { var l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  // Modele compact : positions 16 bits, normales 8 bits, numero de couleur, puis triangles
  var raw = atob(model.bin), B = new Uint8Array(raw.length), i, k;
  for (i = 0; i < raw.length; i++) { B[i] = raw.charCodeAt(i); }
  var dv = new DataView(B.buffer), nv = dv.getUint32(0, true), ni = dv.getUint32(4, true), n4 = nv + 4;
  var V = new Float32Array(n4 * 3), N = new Float32Array(n4 * 3), C = new Float32Array(n4 * 4), X = new Uint16Array(ni + 6);
  for (i = 0; i < nv; i++) {
    for (k = 0; k < 3; k++) { V[i * 3 + k] = dv.getInt16(8 + i * 6 + k * 2, true) / 32767 * 2.5; N[i * 3 + k] = dv.getInt8(8 + nv * 6 + i * 3 + k) / 127; }
    var c = model.pal[B[8 + nv * 9 + i]]; for (k = 0; k < 4; k++) { C[i * 4 + k] = c[k]; }
  }
  for (i = 0; i < ni; i++) { X[i] = dv.getUint16(8 + nv * 10 + i * 2, true); }
  // ombre au sol
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (q, j) { V[(nv + j) * 3] = q[0] * 2.5; V[(nv + j) * 3 + 2] = q[1] * 1.35; N[(nv + j) * 3 + 1] = 1; });
  [0, 1, 2, 0, 2, 3].forEach(function (q, j) { X[ni + j] = nv + q; });

  // --- WebGL
  var gl, prog, U, self = this, yaw = -.62, pitch = .2, vy = 0, goal = null, drag = null, raf = 0, last = 0, touched = 0, dark = 0;
  var VS = 'attribute vec3 p,n;attribute vec4 c;uniform mat4 m;varying vec3 P,Q;varying vec4 K;void main(){P=p;Q=n;K=c;gl_Position=m*vec4(p,1.);}';
  var FS = 'precision mediump float;varying vec3 P,Q;varying vec4 K;uniform vec3 e;uniform float s,k;void main(){' +
    'if(s>.5){float d=length(vec2(P.x/2.45,P.z/1.3));float a=.5*pow(clamp(1.-d,0.,1.),1.3);gl_FragColor=vec4(vec3(.08,.09,.11)*a,a);return;}' +
    'vec3 v=normalize(e-P),n=normalize(Q);if(dot(n,v)<0.)n=-n;' +
    'float d=max(dot(n,normalize(vec3(.35,.85,.45))),0.),f=pow(1.-max(dot(n,v),0.),3.);vec3 r=reflect(-v,n);' +
    'float sky=smoothstep(.02,.22,r.y)*.6+smoothstep(.6,.75,r.y)*.4;' +
    'vec3 env=mix(vec3(.2,.21,.23),vec3(.86,.92,1.),sky);' +
    'float sp=pow(max(dot(r,normalize(vec3(.35,.85,.45))),0.),40.);' +
    'vec3 c=K.rgb*(.5+.65*d)*(1.-.15*k)+env*K.a*(.05+.1*sky+(.55+.25*k)*f)+vec3(sp*.35*K.a);' +
    'gl_FragColor=vec4(pow(clamp(c,0.,1.),vec3(.82)),1.);}';
  function buf(data) { var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return b; }
  function setup() {
    var o = { alpha: true, antialias: true }; gl = canvas.getContext('webgl', o) || canvas.getContext('experimental-webgl', o);
    if (!gl) { return false; }
    prog = gl.createProgram();
    [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]].forEach(function (d) { var h = gl.createShader(d[0]); gl.shaderSource(h, d[1]); gl.compileShader(h); gl.attachShader(prog, h); });
    gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { return false; }
    gl.useProgram(prog);
    U = { m: gl.getUniformLocation(prog, 'm'), e: gl.getUniformLocation(prog, 'e'), s: gl.getUniformLocation(prog, 's'), k: gl.getUniformLocation(prog, 'k') };
    [['p', V, 3], ['n', N, 3], ['c', C, 4]].forEach(function (d) { buf(d[1]); var l = gl.getAttribLocation(prog, d[0]); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, d[2], gl.FLOAT, false, 0, 0); });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, X, gl.STATIC_DRAW);
    gl.enable(gl.DEPTH_TEST); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0);
    return true;
  }
  function draw() {
    var w = canvas.clientWidth, h = canvas.clientHeight, d = Math.min(window.devicePixelRatio || 1, 2);
    if (!gl || !w || !h) { return; }
    if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) { canvas.width = Math.round(w * d); canvas.height = Math.round(h * d); }
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    var asp = w / h, D = 8.2, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), ty = .62;
    var F = [cy * cp, sp, sy * cp], eye = [F[0] * D, ty + F[1] * D, F[2] * D], R = norm(cross([0, 1, 0], F)), T = cross(F, R);
    var k = 3.62, near = 3, far = 14, a = (far + near) / (near - far), b = 2 * far * near / (near - far);
    var t = [-(R[0] * eye[0] + R[1] * eye[1] + R[2] * eye[2]), -(T[0] * eye[0] + T[1] * eye[1] + T[2] * eye[2]), -(F[0] * eye[0] + F[1] * eye[1] + F[2] * eye[2])];
    var Kx = k, Y = k * asp;
    gl.uniformMatrix4fv(U.m, false, new Float32Array([R[0] * Kx, T[0] * Y, F[0] * a, -F[0], R[1] * Kx, T[1] * Y, F[1] * a, -F[1], R[2] * Kx, T[2] * Y, F[2] * a, -F[2], t[0] * Kx, t[1] * Y, t[2] * a + b, -t[2]]));
    gl.uniform3f(U.e, eye[0], eye[1], eye[2]); gl.uniform1f(U.k, dark);
    gl.enable(gl.BLEND); gl.depthMask(false); gl.uniform1f(U.s, 1); gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, ni * 2);
    gl.disable(gl.BLEND); gl.depthMask(true); gl.uniform1f(U.s, 0); gl.drawElements(gl.TRIANGLES, ni, gl.UNSIGNED_SHORT, 0);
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
  self.night = function (on) { dark = on ? 1 : 0; kick(); };
  self.driving = function (on) { if (on !== mode && Date.now() - touched > 20000 && !drag) { mode = on; goal = on ? [PI, .3] : [-.62, .2]; kick(); } };
  self.triangles = ni / 3;
  if (self.ok) { kick(); }
}
