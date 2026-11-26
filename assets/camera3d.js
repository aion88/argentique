/* Argentique, prototype : le reflex 35 mm générique, au trait de notice.
   Aplats clairs + contours noirs (coque inversée + arêtes). Aucune marque, aucun modèle réel copié.
   Unités : le centimètre. L'objectif regarde vers +z. La main droite du photographe est du côté -x :
   molette des vitesses, levier et déclencheur à -x, manivelle de rembobinage à +x.
   Chaque pièce est un groupe nommé, avec sa position de montage et son axe d'éclatement. */
(function () {
  'use strict';
  var T = THREE;
  var C = {};
  var INK = 0x141414;
  var COL = {
    body: 0xf2f1ec, top: 0xfafaf7, skin: 0xdcd9cf, lens: 0xeeede8, ring: 0xe3e1d9, metal: 0xe9e9e6,
    hi: 0xb9ccff, focus: 0xd4e0ff, glass: 0xcfe3ee, mirror: 0xdfe8ee, curtain: 0x55554f, film: 0xd9a66b, cart: 0xf1d98a, dark: 0x2a2a28
  };
  function css(h) { return '#' + ('000000' + h.toString(16)).slice(-6); }
  var R, scene, cam, controls, root, grad, hullMat, lineMat, holderEl, tip, bar;
  var pick = [], parts = {}, P = {}, ORDER = [];
  var dirty = true, listeners = {};
  var st = { ai: 6, si: 6, fi: 7, cur: { ai: 6, si: 6, fi: 7 }, press: 0, lever: 0, counter: 1, guide: null, arme: true, manuel: false, ex: 0, exT: 0, sel: null };
  var LA = 0.2;                       // hauteur de l'axe optique
  var A_STEP = 0.32;                  // écart angulaire entre deux ouvertures
  var S_STEP = Math.PI * 2 / 12;      // 12 crans : B, 1 … 1000
  var KF = 35;                        // rad par unité de tirage f/(d-f) : course de ~250°
  var APS = [2, 2.8, 4, 5.6, 8, 11, 16];
  var FOC = [0.6, 0.8, 1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 7, 10, 20, Infinity];
  var MAX = { ai: 6, si: 10, fi: 13 };
  // l'intérieur, dos ouvert (repère : +x côté rembobinage, -z vers le dos)
  var POCKET = { x0: -5.9, x1: 5.75, y0: LA - 2.1, y1: LA + 2.1, z0: -2.05, z1: -0.1 };
  var CART = { x: 4.55, z: -0.7 }, LIP = { x: 3.45, z: -1.5 }, FILM_Z = -1.55;
  var SPK = { x: -3.75, z: -0.94, r: 0.605 }, SPOOL = { x: -5.25, z: -0.55, r: 0.85 };
  var STRIP_L = 40, CART_OUT = new T.Vector3(3.2, 2.4, -7.5);
  var clipL = new T.Plane(new T.Vector3(1, 0, 0), 100), clipR = new T.Plane(new T.Vector3(-1, 0, 0), LIP.x);
  var POCKET_PLANES = [
    new T.Plane(new T.Vector3(-1, 0, 0), POCKET.x0), new T.Plane(new T.Vector3(1, 0, 0), -POCKET.x1),
    new T.Plane(new T.Vector3(0, -1, 0), POCKET.y0), new T.Plane(new T.Vector3(0, 1, 0), -POCKET.y1),
    new T.Plane(new T.Vector3(0, 0, -1), POCKET.z0), new T.Plane(new T.Vector3(0, 0, 1), -POCKET.z1)
  ];
  var hullClip, filmTex;
  function clipMat(m) { m.clippingPlanes = POCKET_PLANES; m.clipIntersection = true; return m; }

  function emit(ev, v) { (listeners[ev] || []).forEach(function (f) { f(v); }); }
  C.on = function (ev, f) { (listeners[ev] = listeners[ev] || []).push(f); };

  /* ---------- angles des bagues ---------- */
  function xf(d) { return d === Infinity ? 0 : 0.05 / (d - 0.05); }   // tirage relatif d'un 50 mm
  function focAng(d) { return -KF * xf(d); }
  function apAng(i) { return (i - 3) * A_STEP; }
  function apAngN(n) { return apAng(2 * Math.log2(n / 2)); }          // 2 → 0, 2.8 → 1 … 16 → 6
  function spSlot(t) { return 1 + Math.round(Math.log2(1 / t)); }    // 1 s → 1 … 1/1000 → 11 (B = 0)
  // les tableaux de réglages viennent de photo.js quand il est chargé ; sinon ceux d'aujourd'hui
  function arr(k, def) { return (window.Photo && window.Photo[k]) || def; }
  function lerpIdx(list, f, fn) {   // index fractionnaire (animation entre deux crans)
    var a = Math.max(0, Math.min(list.length - 1, f)), i = Math.floor(a), k = a - i;
    if (i >= list.length - 1) return fn(list[list.length - 1]);
    return fn(list[i]) * (1 - k) + fn(list[i + 1]) * k;
  }
  var SPD = [1, 1 / 2, 1 / 4, 1 / 8, 1 / 15, 1 / 30, 1 / 60, 1 / 125, 1 / 250, 1 / 500, 1 / 1000];
  function wrap(a) { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; }

  /* ---------- matériaux au trait ---------- */
  function toon(c, map) {
    var m = new T.MeshToonMaterial({ color: map ? 0xffffff : c, gradientMap: grad, map: map || null });
    m.userData.base = map ? 0xffffff : c;
    return m;
  }
  function makeMats() {
    var d = new Uint8Array([176, 220, 255]);
    grad = new T.DataTexture(d, 3, 1, T.RedFormat); grad.minFilter = grad.magFilter = T.NearestFilter; grad.needsUpdate = true;
    lineMat = new T.LineBasicMaterial({ color: INK });
    hullMat = new T.ShaderMaterial({
      uniforms: { w: { value: 0.035 } },
      vertexShader: 'uniform float w; void main(){ vec3 p=position+normal*w; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0); }',
      fragmentShader: 'void main(){ gl_FragColor=vec4(0.078,0.078,0.078,1.0); }',
      side: T.BackSide
    });
    hullClip = clipMat(new T.ShaderMaterial({
      uniforms: { w: { value: 0.035 } }, clipping: true,
      vertexShader: '#include <clipping_planes_pars_vertex>\nuniform float w; void main(){ vec3 p=position+normal*w; vec4 mvPosition=modelViewMatrix*vec4(p,1.0); gl_Position=projectionMatrix*mvPosition;\n#include <clipping_planes_vertex>\n}',
      fragmentShader: '#include <clipping_planes_pars_fragment>\nvoid main(){\n#include <clipping_planes_fragment>\ngl_FragColor=vec4(0.078,0.078,0.078,1.0); }',
      side: T.BackSide
    }));
  }
  // la bande de pellicule, 100 px par cm : l'amorce (une languette à demi-hauteur) à gauche, puis la bande entière
  function stripTex(voile) {
    var k = 100, W = STRIP_L * k, H = 350, c = document.createElement('canvas'); c.width = W; c.height = H;
    var g = c.getContext('2d');
    g.beginPath(); g.moveTo(60, 0); g.lineTo(W, 0); g.lineTo(W, H); g.lineTo(720, H); g.lineTo(600, 190); g.lineTo(60, 190);
    g.quadraticCurveTo(0, 190, 0, 120); g.lineTo(0, 60); g.quadraticCurveTo(0, 0, 60, 0); g.closePath();
    if (voile) { var gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, '#fff3e0'); gr.addColorStop(0.5, '#ffd9a8'); gr.addColorStop(1, '#ffb36b'); g.fillStyle = gr; }
    else g.fillStyle = '#6b5644';
    g.fill(); g.lineWidth = 6; g.strokeStyle = '#141414'; g.stroke();
    g.globalCompositeOperation = 'destination-out';
    for (var x = 24; x < W; x += 47.5) {
      g.fillRect(x, 16, 20, 28);
      if (x > 740) g.fillRect(x, H - 44, 20, 28);
    }
    g.globalCompositeOperation = 'source-over';
    var t = canvasTex(c); t.anisotropy = 8; return t;
  }

  function ink(mesh, o) {
    o = o || {};
    mesh.add(new T.LineSegments(new T.EdgesGeometry(mesh.geometry, o.angle || 30), lineMat));
    if (o.hull !== false) mesh.add(new T.Mesh(mesh.geometry, hullMat));
    return mesh;
  }
  function mesh(geo, color, o) {
    o = o || {};
    var m = new T.Mesh(geo, o.mat || toon(color, o.map));
    if (o.ink !== false) ink(m, o);
    return m;
  }

  /* ---------- géométries ---------- */
  function shapeRR(w, h, r) {
    var s = new T.Shape(), x = -w / 2, y = -h / 2; r = Math.min(r, w / 2, h / 2);
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    return s;
  }
  // boîte arrondie vue de face (coins dans le plan xy)
  function rbox(w, h, d, r, bev) {
    bev = bev === undefined ? Math.min(0.1, d / 4) : bev;
    var g = new T.ExtrudeGeometry(shapeRR(w - 2 * bev, h - 2 * bev, r), { depth: Math.max(0.001, d - 2 * bev), bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev, bevelSegments: 2, curveSegments: 8 });
    g.translate(0, 0, -(d - 2 * bev) / 2);
    return g;
  }
  // boîte arrondie vue de dessus (coins dans le plan xz) : le boîtier, le capot
  function rboxY(w, h, d, r, bev) {
    bev = bev === undefined ? 0.1 : bev;
    var g = new T.ExtrudeGeometry(shapeRR(w - 2 * bev, d - 2 * bev, r), { depth: h - 2 * bev, bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev, bevelSegments: 2, curveSegments: 10 });
    g.rotateX(-Math.PI / 2); g.translate(0, -(h - 2 * bev) / 2, 0);
    return g;
  }
  // tronc de pyramide (prisme, verre) : base w0×d0 en bas, w1×d1 en haut, décalage dz du haut
  function frustum(w0, d0, w1, d1, h, dz) {
    var g = new T.BoxGeometry(1, 1, 1), p = g.attributes.position;
    for (var i = 0; i < p.count; i++) {
      var top = p.getY(i) > 0, w = top ? w1 : w0, d = top ? d1 : d0;
      p.setXYZ(i, p.getX(i) * w, p.getY(i) * h, p.getZ(i) * d + (top ? dz : 0));
    }
    g.computeVertexNormals();
    return g;
  }
  function cylZ(r, len, seg, r2) { var g = new T.CylinderGeometry(r2 === undefined ? r : r2, r, len, seg || 96, 1); g.rotateX(Math.PI / 2); return g; }
  function cylZo(r, len, seg) { var g = new T.CylinderGeometry(r, r, len, seg || 128, 1, true); g.rotateX(Math.PI / 2); return g; }
  function cylY(r, h, seg) { return new T.CylinderGeometry(r, r, h, seg || 64, 1); }
  // cylindre moleté : une côte sur deux en relief
  function knurl(r, dr, len, n, axisZ, open) {
    var g = new T.CylinderGeometry(r, r, len, n * 2, 1, !!open), p = g.attributes.position;
    for (var i = 0; i < p.count; i++) {
      var x = p.getX(i), z = p.getZ(i), rr = Math.hypot(x, z);
      if (rr < r * 0.5) continue;
      var a = Math.atan2(x, z), k = Math.round((a / (Math.PI * 2)) * n * 2), R2 = (k % 2 === 0) ? r + dr : r;
      p.setX(i, Math.sin(a) * R2); p.setZ(i, Math.cos(a) * R2);
    }
    g.computeVertexNormals();
    if (axisZ) g.rotateX(Math.PI / 2);
    return g;
  }

  /* ---------- gravures (textures canvas) ---------- */
  var FONT = '"Helvetica Neue",Helvetica,Arial,sans-serif';
  function canvasTex(c, o) {
    var t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = (R && R.capabilities.getMaxAnisotropy()) || 4;
    if (o && o.band) { t.flipY = false; t.wrapS = T.RepeatWrapping; t.repeat.set(-1, 1); }
    return t;
  }
  // bande gravée autour d'une bague d'axe z. psi = 0 en haut, positif vers +x ; z local de -len/2 (côté boîtier) à +len/2.
  // Le haut des chiffres pointe vers le boîtier : lisibles de face et de dessus, comme sur un objectif posé.
  function bandTex(r, len, bg, draw) {
    var W = 4096, H = Math.max(32, Math.round(W * len / (2 * Math.PI * r)));
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var g = c.getContext('2d'); g.fillStyle = css(bg); g.fillRect(0, 0, W, H);
    var px = W / (2 * Math.PI * r);
    draw(g, function (psi) { return W * (0.5 + wrap(psi) / (2 * Math.PI)); }, function (z) { return H * (z / len + 0.5); }, px);
    return canvasTex(c, { band: true });
  }
  // bague creuse d'axe z : surface extérieure, alésage, deux faces annulaires
  function tube(geoOut, r, ri, len, matOut, capCol, o) {
    o = o || {};
    var g = new T.Group();
    var out = new T.Mesh(geoOut, matOut); ink(out, o); g.add(out);
    var inn = new T.Mesh(cylZo(ri, len, 96), toon(o.inner || capCol)); inn.material.side = T.BackSide; g.add(inn);
    [1, -1].forEach(function (s) {
      var c = new T.Mesh(new T.RingGeometry(ri, r, 96), toon(capCol)); if (s < 0) c.rotation.y = Math.PI;
      c.position.z = s * len / 2; ink(c, { hull: false }); g.add(c);
    });
    return g;
  }
  function ringMesh(r, len, bg, draw, o) {
    o = o || {};
    return tube(cylZo(r, len), r, o.ri || r - 0.55, len, toon(0, bandTex(r, len, bg, draw)), bg, o);
  }
  function txt(g, s, x, y, size, o) {
    o = o || {};
    g.save(); g.translate(x, y); if (o.rot) g.rotate(o.rot);
    g.fillStyle = o.color || '#141414'; g.font = (o.weight || 700) + ' ' + size + 'px ' + FONT;
    g.textAlign = o.align || 'center'; g.textBaseline = 'middle'; g.fillText(s, 0, 0); g.restore();
  }
  function discTex(draw, bg) {
    var c = document.createElement('canvas'); c.width = c.height = 1024; var g = c.getContext('2d');
    g.fillStyle = css(bg); g.beginPath(); g.arc(512, 512, 512, 0, 7); g.fill();
    draw(g); return canvasTex(c);
  }
  function disc(r, tex, y) {  // disque horizontal, le haut de la texture vers l'arrière (-z)
    var m = new T.Mesh(new T.CircleGeometry(r, 96), new T.MeshToonMaterial({ map: tex, gradientMap: grad, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.material.userData.base = 0xffffff;
    m.rotation.x = -Math.PI / 2; if (y) m.position.y = y;
    return m;
  }

  /* ---------- les pièces ---------- */
  function piece(key, home) {
    var g = new T.Group(); g.position.copy(home); root.add(g);
    var p = { key: key, g: g, home: home.clone(), ex: new T.Vector3(), exRot: 0, anchor: home.clone(), bo: new T.Vector3(0, 1.2, 0) };
    P[key] = p; ORDER.push(key);
    return p;
  }
  function sub(key, parent, anchor, bo) { P[key] = { key: key, parent: parent, anchor: anchor, bo: bo || new T.Vector3(0, 1, 0) }; ORDER.push(key); }
  function put(p, m, x, y, z, tagKey) {
    m.position.set(x - p.home.x, y - p.home.y, z - p.home.z); p.g.add(m);
    if (tagKey !== null) tag(m, tagKey || p.key);
    return m;
  }
  function tag(m, name) {
    if (m.isMesh) { m.userData.part = name; pick.push(m); }
    else m.children.forEach(function (c) { if (c.isMesh) { c.userData.part = name; pick.push(c); } });
  }
  var V = function (x, y, z) { return new T.Vector3(x, y, z); };

  function build() {
    root = new T.Group(); scene.add(root);
    var i, p, m;

    /* 1. boîtier */
    p = piece('body', V(0, 0, 0)); p.anchor = V(6.2, 2.4, 1.8); p.bo = V(1.6, 1.0, 0.6);
    // le boîtier est creusé à l'arrière : la chambre de la cartouche, le couloir du film, le logement de la bobine
    var bodyM = new T.Mesh(rboxY(14, 6.2, 3.6, 1.1, 0.12), clipMat(toon(COL.body)));
    bodyM.add(new T.LineSegments(new T.EdgesGeometry(bodyM.geometry, 30), clipMat(lineMat.clone())));
    bodyM.add(new T.Mesh(bodyM.geometry, hullClip));
    bodyM.userData.pocket = true; put(p, bodyM, 0, 0, 0);
    var liner = new T.Mesh(new T.BoxGeometry(POCKET.x1 - POCKET.x0, POCKET.y1 - POCKET.y0, POCKET.z1 - POCKET.z0), new T.MeshToonMaterial({ color: 0x4a4a46, gradientMap: grad, side: T.BackSide }));
    liner.material.userData.base = 0x4a4a46;
    liner.add(new T.LineSegments(new T.EdgesGeometry(liner.geometry), lineMat));
    put(p, liner, (POCKET.x0 + POCKET.x1) / 2, (POCKET.y0 + POCKET.y1) / 2, (POCKET.z0 + POCKET.z1) / 2, null);
    // gainage avant
    [-1, 1].forEach(function (s) {
      put(p, mesh(rbox(2.55, 5.3, 0.1, 0.3, 0.03), COL.skin, { hull: false }), s * 5.2, -0.05, 1.83);
    });
    // collerette de monture côté boîtier, et la chambre du miroir
    put(p, mesh(cylZ(3.05, 0.25), COL.metal), 0, LA, 1.925);
    var hole = new T.Mesh(new T.CircleGeometry(2.3, 64), new T.MeshBasicMaterial({ color: COL.dark })); put(p, hole, 0, LA, 2.06);
    // œillets de courroie
    [-1, 1].forEach(function (s) {
      var lug = mesh(new T.TorusGeometry(0.28, 0.08, 8, 20), COL.metal, { hull: false }); lug.rotation.y = Math.PI / 2; put(p, lug, s * 7.05, 2.3, 0);
    });
    // dessous : écrou de pied, trappe de pile
    var nut = mesh(cylY(0.45, 0.08, 32), COL.metal, { hull: false }); put(p, nut, 0, -3.14, 0);
    put(p, new T.Mesh(new T.CircleGeometry(0.2, 24), new T.MeshBasicMaterial({ color: COL.dark })), 0, -3.19, 0).rotation.x = Math.PI / 2;
    var bat = mesh(cylY(0.72, 0.08, 40), COL.metal, { hull: false }); put(p, bat, 3.6, -3.14, 0.1);
    var slot = new T.Mesh(new T.PlaneGeometry(0.9, 0.09), new T.MeshBasicMaterial({ color: INK })); slot.rotation.x = Math.PI / 2; put(p, slot, 3.6, -3.19, 0.1, null);
    // la fenêtre de 24 × 36 et les rails où glisse la pellicule
    var gateF = new T.Mesh(new T.PlaneGeometry(3.6, 2.4), new T.MeshBasicMaterial({ color: 0x1c1c1a })); gateF.rotation.y = Math.PI; put(p, gateF, 0, LA, -1.2, null);
    [-1, 1].forEach(function (s2) {
      var rail = mesh(new T.BoxGeometry(7.0, 0.2, 0.3), COL.metal, { hull: false }); put(p, rail, -0.4, LA + s2 * 1.3, -1.32, null);
    });

    /* 2. miroir reflex (pivote sur son bord haut arrière) */
    p = piece('mirror', V(0, 1.75, -0.75)); p.ex = V(0, 0, 3.8); p.anchor = V(1.8, 0.6, 0.3); p.bo = V(2.4, -1.2, 1.2);
    var mirTex = (function () {
      var c = document.createElement('canvas'); c.width = 256; c.height = 256; var g = c.getContext('2d');
      var gr = g.createLinearGradient(0, 0, 256, 256); gr.addColorStop(0, '#f6fafc'); gr.addColorStop(0.5, '#c9d8e2'); gr.addColorStop(1, '#eef4f7');
      g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
      g.strokeStyle = 'rgba(20,20,20,.35)'; g.lineWidth = 4; [60, 110].forEach(function (k) { g.beginPath(); g.moveTo(k, 20); g.lineTo(k + 90, 236); g.stroke(); });
      return canvasTex(c);
    })();
    var mirFrame = mesh(new T.BoxGeometry(3.9, 3.5, 0.12), COL.metal);
    var mirGl = new T.Mesh(new T.PlaneGeometry(3.6, 3.2), toon(0, mirTex)); mirGl.position.z = 0.07; mirFrame.add(mirGl); tag(mirGl, 'mirror');
    // le cadre est posé à 45° : normale vers l'avant et le haut
    var mirPiv = new T.Group(); put(p, mirPiv, 0, 1.75, -0.75, null);
    mirFrame.rotation.x = -Math.PI / 4; mirFrame.position.set(0, -1.24, 1.24); mirPiv.add(mirFrame); tag(mirFrame, 'mirror'); parts.mirror = mirPiv;

    /* 3. verre de visée */
    p = piece('screen', V(0, 2.85, 0.1)); p.ex = V(0, 2.6, 0); p.anchor = V(-1.9, 2.85, 0.1); p.bo = V(-1.6, 0.5, 0.8);
    put(p, mesh(new T.BoxGeometry(3.8, 0.1, 2.8), 0xe6eef2), 0, 2.85, 0.1);
    var fres = new T.Mesh(new T.RingGeometry(0.3, 0.42, 32), new T.MeshBasicMaterial({ color: INK })); fres.rotation.x = -Math.PI / 2; put(p, fres, 0, 2.91, 0.1, null);

    /* 4. pentaprisme */
    p = piece('prism', V(0, 4.4, -0.15)); p.ex = V(0, 4.8, 0); p.anchor = V(1.4, 5.0, 0.0); p.bo = V(1.8, 0.8, 0.6);
    var pr = mesh(frustum(3.6, 2.6, 2.0, 1.3, 2.4, -0.2), COL.glass); put(p, pr, 0, 4.4, -0.15);

    /* 5. capot (dessus, bosse du prisme, oculaire) */
    p = piece('top', V(0, 3.75, -0.1)); p.ex = V(0, 8, 0); p.anchor = V(6.3, 4.4, 0.6); p.bo = V(1.4, 1.0, 0.8);
    put(p, mesh(rboxY(14, 1.3, 3.4, 1.0, 0.12), COL.top), 0, 3.75, -0.1);
    put(p, mesh(frustum(5.4, 3.2, 3.4, 1.55, 1.6, -0.25), COL.top), 0, 5.2, -0.15);
    // plaque avant du prisme (vierge, sans marque)
    var plate = mesh(rbox(3.0, 0.62, 0.05, 0.12, 0.01), COL.ring, { hull: false }); plate.rotation.x = -0.59; put(p, plate, 0, 4.95, 1.11);
    // repère de la molette des vitesses
    var tri = new T.Shape(); tri.moveTo(0, -0.12); tri.lineTo(0.16, 0.16); tri.lineTo(-0.16, 0.16); tri.closePath();
    var sIdx = new T.Mesh(new T.ShapeGeometry(tri), new T.MeshBasicMaterial({ color: INK, side: T.DoubleSide })); sIdx.rotation.x = -Math.PI / 2; put(p, sIdx, -4.05, 4.405, 1.44, null);
    // oculaire
    sub('viewfinder', 'top', V(-1.0, 5.4, -2.2), V(-1.6, 0.4, -1.4));
    var eye = mesh(rbox(2.2, 1.55, 0.9, 0.4, 0.1), COL.ring); put(p, eye, 0, 5.0, -1.85, 'viewfinder');
    var eyeIn = new T.Mesh(rbox(1.55, 0.95, 0.04, 0.22, 0.01), new T.MeshBasicMaterial({ color: COL.dark })); put(p, eyeIn, 0, 5.0, -2.31, 'viewfinder');
    // griffe porte-flash
    sub('shoe', 'top', V(0.8, 6.3, -0.4), V(1.6, 1.6, 0.4));
    put(p, mesh(new T.BoxGeometry(1.9, 0.12, 1.5), COL.metal), 0, 6.06, -0.4, 'shoe');
    [-1, 1].forEach(function (s) {
      put(p, mesh(new T.BoxGeometry(0.22, 0.22, 1.5), COL.metal, { hull: false }), s * 0.85, 6.21, -0.4, 'shoe');
      put(p, mesh(new T.BoxGeometry(0.4, 0.06, 1.5), COL.metal, { hull: false }), s * 0.66, 6.34, -0.4, 'shoe');
    });
    put(p, mesh(cylY(0.16, 0.06, 16), COL.dark, { hull: false }), 0, 6.15, -0.4, 'shoe');
    // compteur de vues (fenêtre près du levier)
    sub('counter', 'top', V(-6.15, 4.42, -1.15), V(-1.0, 1.1, -0.6));
    var bez = mesh(cylY(0.44, 0.06, 40), COL.metal, { hull: false }); put(p, bez, -6.15, 4.43, -1.15, 'counter');
    var cnt = new T.Mesh(new T.CircleGeometry(0.36, 40), new T.MeshToonMaterial({ color: 0xffffff, gradientMap: grad, polygonOffset: true, polygonOffsetFactor: -2 }));
    cnt.material.userData.base = 0xffffff; cnt.rotation.x = -Math.PI / 2; put(p, cnt, -6.15, 4.465, -1.15, 'counter'); parts.counter = cnt;

    /* 6. molette des vitesses + fenêtre ISO */
    p = piece('speed', V(-4.05, 4.4, 0.15)); p.ex = V(0, 10.5, 0); p.anchor = V(-4.05, 4.96, 0.85); p.bo = V(-1.5, 0.9, 1.4);
    var sd = new T.Group(); put(p, sd, -4.05, 4.4, 0.15, null); parts.speed = sd;
    var sk = mesh(knurl(1.1, 0.06, 0.55, 40), COL.top, { angle: 40 }); sk.position.y = 0.275; sd.add(sk); tag(sk, 'speed');
    var dialTex = discTex(function (g) {
      g.translate(512, 512);
      ['B', '1', '2', '4', '8', '15', '30', '60', '125', '250', '500', '1000'].forEach(function (s, k) {
        var a = Math.PI + (k - 6) * S_STEP;  // a = angle sur le canvas ; π = vers l'avant
        g.save(); g.rotate(a);
        var color = k === 0 ? '#c2410c' : k <= 2 ? '#a16207' : k === 7 ? '#c2410c' : '#141414';
        g.fillStyle = '#141414'; g.fillRect(-4, -506, 8, 44);
        txt(g, s, 0, -405, s.length >= 4 ? 82 : 104, { color: color, weight: 800 });
        if (k === 7) txt(g, 'X', 0, -318, 60, { color: '#c2410c', weight: 800 });
        g.restore();
      });
      // fenêtre ISO, au centre de la molette
      g.save(); g.rotate(Math.PI);
      g.fillStyle = '#141414'; g.fillRect(-150, -128, 300, 190); g.fillStyle = '#fafaf7'; g.fillRect(-138, -116, 276, 166);
      txt(g, 'ISO', 0, -82, 46, { weight: 700 }); txt(g, '400', 0, 2, 92, { weight: 800 });
      txt(g, '200', -110, 120, 38, { color: '#77756e', weight: 600 }); txt(g, '800', 110, 120, 38, { color: '#77756e', weight: 600 });
      g.restore();
    }, COL.top);
    var dtop = disc(1.1, dialTex, 0.56); sd.add(dtop); tag(dtop, 'speed');
    sub('iso', 'speed', V(-4.05, 4.97, 0.15), V(1.6, 1.2, -1.8));
    var isoHit = new T.Mesh(new T.CircleGeometry(0.42, 24), new T.MeshBasicMaterial({ visible: false })); isoHit.rotation.x = -Math.PI / 2; isoHit.position.y = 0.58; sd.add(isoHit); tag(isoHit, 'iso');

    /* 7. levier d'armement (pivot à l'arrière droit, déclencheur au centre) */
    p = piece('advance', V(-5.6, 4.4, -0.45)); p.ex = V(0, 11.5, 0); p.anchor = V(-3.3, 5.35, -1.7); p.bo = V(0.6, 1.0, -1.2);
    var hub = mesh(cylY(0.62, 0.78, 40), COL.ring); put(p, hub, -5.6, 4.79, -0.45);
    var lev = new T.Group(); put(p, lev, -5.6, 5.2, -0.45, null); parts.lever = lev;
    var ls = new T.Shape(); ls.moveTo(0, -0.3); ls.lineTo(2.6, -0.22); ls.quadraticCurveTo(3.05, 0, 2.6, 0.22); ls.lineTo(0, 0.3); ls.quadraticCurveTo(-0.55, 0, 0, -0.3);
    var lg = new T.ExtrudeGeometry(ls, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1 }); lg.rotateX(Math.PI / 2); lg.translate(0, 0.08, 0);
    var arm = mesh(lg, COL.top); lev.add(arm); tag(arm, 'advance');
    var ltip = mesh(cylY(0.2, 0.42, 20), COL.ring); ltip.position.set(2.7, 0.22, 0); lev.add(ltip); tag(ltip, 'advance');
    lev.rotation.y = 0.5;   // au repos, couché le long de l'arrière du capot
    sub('shutter', 'advance', V(-5.6, 5.6, -0.45), V(-0.6, 2.0, 1.2));
    var col = mesh(cylY(0.5, 0.18, 32), COL.metal, { hull: false }); put(p, col, -5.6, 5.3, -0.45, 'shutter');
    var btn = mesh(cylY(0.36, 0.3, 32), COL.top); put(p, btn, -5.6, 5.5, -0.45, 'shutter'); parts.shutter = btn;
    var conc = new T.Mesh(new T.RingGeometry(0.16, 0.2, 24), new T.MeshBasicMaterial({ color: INK })); conc.rotation.x = -Math.PI / 2; conc.position.y = 0.16; btn.add(conc);

    /* 8. manivelle de rembobinage */
    p = piece('rewind', V(4.6, 4.4, 0.0)); p.ex = V(0, 10.5, 0); p.anchor = V(4.6, 5.3, -1.0); p.bo = V(1.6, 0.8, -0.4);
    var rk = new T.Group(); put(p, rk, 4.6, 4.4, 0.0, null); parts.rewind = rk;
    var rkm = mesh(knurl(0.95, 0.05, 0.7, 30), COL.top, { angle: 40 }); rkm.position.y = 0.35; rk.add(rkm); tag(rkm, 'rewind');
    var rTex = discTex(function (g) {
      g.translate(512, 512); g.strokeStyle = '#141414'; g.lineWidth = 22;
      g.beginPath(); g.arc(0, 0, 330, -2.6, 0.9); g.stroke();
      g.save(); g.translate(Math.cos(0.9) * 330, Math.sin(0.9) * 330); g.rotate(0.9 + Math.PI / 2); g.fillStyle = '#141414';
      g.beginPath(); g.moveTo(0, -60); g.lineTo(60, 50); g.lineTo(-60, 50); g.closePath(); g.fill(); g.restore();
      g.rotate(Math.PI); txt(g, 'R', 0, -170, 150, { weight: 800 });
    }, COL.top);
    var rtop = disc(0.92, rTex, 0.71); rk.add(rtop); tag(rtop, 'rewind');
    var crank = new T.Group(); crank.position.y = 0.78; rk.add(crank); parts.crank = crank;
    var cs = new T.Shape(); cs.moveTo(-0.25, -0.22); cs.lineTo(1.25, -0.16); cs.quadraticCurveTo(1.5, 0, 1.25, 0.16); cs.lineTo(-0.25, 0.22); cs.quadraticCurveTo(-0.45, 0, -0.25, -0.22);
    var cg = new T.ExtrudeGeometry(cs, { depth: 0.1, bevelEnabled: false }); cg.rotateX(Math.PI / 2); cg.translate(0, 0.1, 0);
    var cr = mesh(cg, COL.ring); crank.add(cr); tag(cr, 'rewind');
    var ch = mesh(cylY(0.16, 0.36, 16), COL.ring); ch.position.set(1.22, 0.28, 0); crank.add(ch); tag(ch, 'rewind');
    crank.rotation.y = -0.6;

    /* 9. obturateur à rideau, devant le plan film */
    p = piece('curtain', V(0, LA, -1.05)); p.ex = V(0, -8.0, 0); p.anchor = V(2.5, LA - 1.5, -1.05); p.bo = V(1.4, -0.8, 0.6);
    put(p, mesh(rbox(5.2, 3.9, 0.16, 0.2, 0.03), COL.metal), 0, LA, -1.05);
    var curTex = (function () {
      var c = document.createElement('canvas'); c.width = 360; c.height = 240; var g = c.getContext('2d');
      g.fillStyle = '#4a4a46'; g.fillRect(0, 0, 360, 240);
      g.fillStyle = '#5e5e59'; for (var k = 0; k < 12; k++) g.fillRect(0, k * 20, 360, 9);
      g.fillStyle = '#141414'; g.fillRect(0, 150, 360, 10);
      return canvasTex(c);
    })();
    var curt = new T.Mesh(new T.PlaneGeometry(3.6, 2.4), toon(0, curTex)); put(p, curt, 0, LA, -0.96);
    ink(curt, { hull: false });

    /* 10. cartouche dans sa chambre (côté rembobinage, +x) */
    p = piece('cartridge', V(CART.x, LA, CART.z)); p.ex = V(0, 0, -5.2); p.anchor = V(CART.x, LA + 2.4, CART.z); p.bo = V(1.2, 2.4, -0.6);
    var cin = new T.Group(); put(p, cin, CART.x, LA, CART.z, null); parts.cart = cin;
    var cb = mesh(cylY(1.2, 4.0, 40), COL.cart); cin.add(cb); tag(cb, 'cartridge');
    var c1 = mesh(cylY(0.5, 0.45, 24), COL.metal); c1.position.y = 2.22; cin.add(c1); tag(c1, 'cartridge');
    var c2 = mesh(cylY(0.5, 0.3, 24), COL.metal); c2.position.y = -2.15; cin.add(c2); tag(c2, 'cartridge');
    var lip = mesh(new T.BoxGeometry(0.5, 3.7, 0.55), COL.cart, { hull: false }); lip.position.set(LIP.x - CART.x, 0, LIP.z - CART.z + 0.15); cin.add(lip); tag(lip, 'cartridge');
    var velvet = new T.Mesh(new T.BoxGeometry(0.08, 3.7, 0.3), new T.MeshBasicMaterial({ color: 0x2a2a28 })); velvet.position.set(LIP.x - CART.x - 0.27, 0, LIP.z - CART.z + 0.1); cin.add(velvet);
    // la fente de la fourche, en haut de la bobine de la cartouche
    var fork = new T.Mesh(new T.BoxGeometry(0.7, 0.05, 0.12), new T.MeshBasicMaterial({ color: INK })); fork.position.y = 2.46; cin.add(fork);

    /* 11. pellicule (une bande 35 mm perforée) */
    p = piece('film', V(-0.6, LA, FILM_Z)); p.ex = V(0, 0, -3.9); p.anchor = V(-0.6, LA + 1.75, FILM_Z); p.bo = V(-0.4, 1.4, -0.6);
    filmTex = { neuf: stripTex(false), voile: stripTex(true) };
    var film = new T.Mesh(new T.PlaneGeometry(STRIP_L, 3.5), new T.MeshToonMaterial({ map: filmTex.neuf, gradientMap: grad, side: T.DoubleSide, alphaTest: 0.5, clippingPlanes: [clipL, clipR] }));
    film.material.userData.base = 0xffffff; put(p, film, -0.6, LA, FILM_Z); parts.film = film;

    /* 12. pignon d'entraînement (côté levier) */
    p = piece('sprocket', V(SPK.x, LA, SPK.z)); p.ex = V(0, 0, -4.6); p.anchor = V(SPK.x, LA + 2.0, SPK.z); p.bo = V(0.3, 1.5, -0.3);
    var spk = new T.Group(); put(p, spk, SPK.x, LA, SPK.z, null); parts.sprocket = spk;
    var ax = mesh(cylY(0.32, 3.9, 24), COL.metal); spk.add(ax); tag(ax, 'sprocket');
    [-1.45, 1.45].forEach(function (yy) {
      var fl = mesh(cylY(0.55, 0.3, 32), COL.metal); fl.position.y = yy + Math.sign(yy) * 0.25; spk.add(fl); tag(fl, 'sprocket');
      for (var k = 0; k < 8; k++) {
        var th = mesh(new T.BoxGeometry(0.15, 0.22, 0.2), 0xd4e0ff, { hull: false }), a = k * Math.PI / 4;
        th.rotation.y = a; th.position.set(Math.sin(a) * SPK.r, yy, Math.cos(a) * SPK.r); spk.add(th); tag(th, 'sprocket');
      }
    });

    /* 13. bobine réceptrice */
    p = piece('spool', V(SPOOL.x, LA, SPOOL.z)); p.ex = V(0, 0, -4.9); p.anchor = V(SPOOL.x, LA + 2.1, SPOOL.z); p.bo = V(-0.8, 1.2, -0.4);
    var spl = new T.Group(); put(p, spl, SPOOL.x, LA, SPOOL.z, null); parts.spool = spl;
    var drum = mesh(cylY(SPOOL.r, 3.6, 32), COL.ring); spl.add(drum); tag(drum, 'spool');
    [-1, 1].forEach(function (s) { var f = mesh(cylY(1.05, 0.14, 32), COL.metal); f.position.y = s * 1.85; spl.add(f); tag(f, 'spool'); });
    for (i = 0; i < 3; i++) { var sl = new T.Mesh(new T.BoxGeometry(0.12, 2.6, 0.12), new T.MeshBasicMaterial({ color: INK })); var a2 = i * 2.1 + Math.PI; sl.position.set(Math.sin(a2) * (SPOOL.r + 0.01), 0, Math.cos(a2) * (SPOOL.r + 0.01)); sl.rotation.y = a2; spl.add(sl); }

    /* 14. dos à charnière (côté -x), presse-film à l'intérieur */
    p = piece('back', V(-0.1, -0.1, -1.95)); p.ex = V(0, 0, -9.5); p.exRot = -0.6; p.anchor = V(2.5, 2.6, -2.15); p.bo = V(1.4, 1.0, -0.6);
    put(p, mesh(rbox(11.7, 5.7, 0.35, 0.5, 0.08), COL.body), -0.1, -0.1, -1.975);
    put(p, mesh(rbox(10.9, 5.0, 0.08, 0.35, 0.02), COL.skin, { hull: false }), -0.1, -0.1, -2.18);
    var memo = mesh(rbox(3.0, 2.1, 0.08, 0.15, 0.02), COL.metal, { hull: false }); put(p, memo, 2.3, 0.1, -2.25);
    var memoIn = new T.Mesh(new T.PlaneGeometry(2.4, 1.5), new T.MeshBasicMaterial({ color: 0xf1d98a })); memoIn.rotation.y = Math.PI; put(p, memoIn, 2.3, 0.1, -2.3);
    put(p, mesh(cylY(0.13, 5.3, 16), COL.metal, { hull: false }), -5.95, -0.1, -1.95);
    var pp = mesh(new T.BoxGeometry(6.4, 2.9, 0.08), COL.metal); put(p, pp, -0.3, LA, -1.76);

    /* 15. bouton de débrayage du rembobinage (dessous, côté levier) */
    p = piece('rewindRelease', V(-4.3, -3.1, 0)); p.ex = V(0, -3.0, 0); p.anchor = V(-4.3, -3.3, 0); p.bo = V(-1.2, -0.9, 0.4);
    var rr = mesh(cylY(0.3, 0.3, 24), COL.ring); put(p, rr, -4.3, -3.18, 0); parts.rewindRelease = rr;

    /* 16. contrôle de profondeur de champ (avant, côté main droite) */
    p = piece('dof', V(-3.6, -1.15, 1.8)); p.ex = V(0, 0, 2.0); p.anchor = V(-3.6, -1.15, 2.2); p.bo = V(-1.4, -0.9, 0.4);
    var dof = mesh(cylZ(0.3, 0.4, 24), COL.top); put(p, dof, -3.6, -1.15, 2.0); parts.dof = dof;

    /* 17. déverrouillage de l'objectif (avant, côté rembobinage) */
    p = piece('release', V(3.55, -0.85, 1.8)); p.ex = V(0, 0, 2.0); p.anchor = V(3.55, -0.85, 2.2); p.bo = V(0.4, -2.8, 0.6);
    put(p, mesh(cylZ(0.46, 0.1, 32), COL.metal, { hull: false }), 3.55, -0.85, 1.85);
    var rel = mesh(cylZ(0.34, 0.32, 32), COL.top); put(p, rel, 3.55, -0.85, 2.0); parts.release = rel;

    /* 18. monture de l'objectif (baïonnette) */
    p = piece('mount', V(0, LA, 2.225)); p.ex = V(0, 0, 5.4); p.anchor = V(2.75, LA - 1.2, 2.2); p.bo = V(1.5, -1.4, 0.3);
    put(p, tube(cylZo(2.75, 0.35), 2.75, 2.2, 0.35, toon(COL.metal), COL.metal), 0, LA, 2.225);
    for (i = 0; i < 3; i++) {
      var lug2 = mesh(new T.BoxGeometry(1.2, 0.3, 0.14), COL.metal, { hull: false }), a3 = i * Math.PI * 2 / 3 + 0.4;
      lug2.rotation.z = -a3; put(p, lug2, Math.sin(a3) * 2.3, LA + Math.cos(a3) * 2.3, 2.0);
    }
    var rdot = new T.Mesh(new T.CircleGeometry(0.12, 16), new T.MeshBasicMaterial({ color: 0xc2410c })); rdot.rotation.x = -Math.PI / 2; put(p, rdot, 0, LA + 2.755, 2.225, null);

    /* 19. bague d'ouverture */
    p = piece('aperture', V(0, LA, 2.85)); p.ex = V(0, 0, 7.4); p.anchor = V(-2.2, LA + 2.0, 2.85); p.bo = V(-0.4, 2.2, 0.3);
    var ap = new T.Group(); put(p, ap, 0, LA, 2.85, null); parts.aperture = ap;
    var apm = ringMesh(3.0, 0.9, COL.ring, function (g, X, Y, px) {
      APS.forEach(function (n, i2) {
        var s = String(n), x = X(apAng(i2));
        txt(g, s, x, Y(0.06), 0.36 * px, { weight: 800, color: n === 16 ? '#c2410c' : '#141414' });
        g.fillStyle = '#141414'; g.fillRect(x - 3, Y(-0.45), 6, 0.12 * px);
        if (i2 < 6) { var xm = X((apAng(i2) + apAng(i2 + 1)) / 2); g.beginPath(); g.arc(xm, Y(0.06), 0.03 * px, 0, 7); g.fill(); }
      });
      // côtes de prise
      g.fillStyle = '#b9b6ad'; for (var k = 0; k < 18; k++) { var xx = X(Math.PI + (k - 8.5) * 0.17); g.fillRect(xx - 0.06 * px, Y(-0.38), 0.12 * px, 0.76 * px); }
    });
    ap.add(apm); tag(apm, 'aperture');

    /* 20. fût fixe : repère, échelle de profondeur de champ */
    p = piece('barrel', V(0, LA, 3.625)); p.ex = V(0, 0, 9.4); p.anchor = V(2.88, LA + 0.6, 3.6); p.bo = V(1.6, 1.2, 0.2);
    var dofN = [16, 11, 8, 4];
    var brl = ringMesh(2.88, 0.65, COL.lens, function (g, X, Y, px) {
      var x0 = X(0);
      // repère de l'ouverture (côté bague d'ouverture)
      g.fillStyle = '#141414'; g.beginPath(); g.moveTo(x0, Y(-0.18)); g.lineTo(x0 - 0.09 * px, Y(-0.325)); g.lineTo(x0 + 0.09 * px, Y(-0.325)); g.closePath(); g.fill();
      // repère central de mise au point, le trait qui traverse
      g.fillRect(x0 - 0.018 * px, Y(-0.16), 0.036 * px, 0.49 * px);
      // échelle de profondeur de champ, symétrique autour du repère
      dofN.forEach(function (n, k) {
        var d = KF * n * 0.00003 / 0.05;
        var col = ['#c2410c', '#1d4ed8', '#15803d', '#141414'][k];
        [-1, 1].forEach(function (s) {
          var x = X(s * d); g.fillStyle = col; g.fillRect(x - 0.016 * px, Y(0.06), 0.032 * px, 0.27 * px);
          txt(g, String(n), x + s * 0.06 * px, Y(-0.06), 0.17 * px, { weight: 800, color: col, align: s < 0 ? 'right' : 'left' });
        });
      });
    });
    put(p, brl, 0, LA, 3.625);

    /* 21. bague de mise au point : échelle en mètres + caoutchouc moleté */
    p = piece('focus', V(0, LA, 4.85)); p.ex = V(0, 0, 11.6); p.anchor = V(-3.15, LA + 0.9, 4.85); p.bo = V(-1.6, 1.2, 0.2);
    var fr = new T.Group(); put(p, fr, 0, LA, 4.85, null); parts.focus = fr;
    var marks = [0.45, 0.6, 0.8, 1, 1.5, 2, 3, 5, 10, Infinity];
    var fband = ringMesh(3.06, 0.6, COL.ring, function (g, X, Y, px) {
      marks.forEach(function (d) {
        var x = X(focAng(d)), s = d === Infinity ? '∞' : String(d).replace('.', ',');
        g.fillStyle = '#141414'; g.fillRect(x - 0.016 * px, Y(-0.3), 0.032 * px, 0.11 * px);
        txt(g, s, x, Y(-0.04), (d === Infinity ? 0.34 : 0.24) * px, { weight: 800 });
      });
      // graduations intermédiaires
      [0.5, 0.7, 1.2, 2.5, 4, 7, 20].forEach(function (d) { var x = X(focAng(d)); g.fillStyle = '#141414'; g.fillRect(x - 0.01 * px, Y(-0.3), 0.02 * px, 0.06 * px); });
      txt(g, 'm', X(focAng(0.45) - 0.24), Y(-0.04), 0.22 * px, { weight: 600, color: '#55554f' });
      g.fillStyle = '#141414'; g.fillRect(0, Y(0.27), 4096, 2);
    });
    fband.position.z = -0.6; fr.add(fband); tag(fband, 'focus');
    var grip = tube(knurl(3.06, 0.09, 1.2, 60, true, true), 3.15, 2.5, 1.2, toon(0x8f8c84), 0x8f8c84, { angle: 40, hull: false }); grip.position.z = 0.3; fr.add(grip); tag(grip, 'focus');

    /* 22. bloc optique avant : bague-filtre gravée, lentille frontale */
    p = piece('lens', V(0, LA, 6.0)); p.ex = V(0, 0, 14.2); p.anchor = V(1.9, LA + 1.5, 6.3); p.bo = V(2.3, 1.1, 0.4);
    put(p, tube(cylZo(2.95, 0.55), 2.95, 2.15, 0.55, toon(COL.lens), COL.lens, { inner: 0x33332f }), 0, LA, 6.0);
    var ringTxt = (function () {
      var c = document.createElement('canvas'); c.width = c.height = 1024; var g = c.getContext('2d');
      g.fillStyle = css(COL.lens); g.fillRect(0, 0, 1024, 1024); g.translate(512, 512); g.fillStyle = '#141414';
      g.font = '700 46px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
      var s = '1:2   f = 50 mm      Ø 52', a0 = -1.05, step = 0.082;
      for (var k = 0; k < s.length; k++) { g.save(); g.rotate(a0 + k * step); g.fillText(s[k], 0, -448); g.restore(); }
      return canvasTex(c);
    })();
    var fring = new T.Mesh(new T.RingGeometry(2.15, 2.95, 96), new T.MeshToonMaterial({ map: ringTxt, gradientMap: grad, polygonOffset: true, polygonOffsetFactor: -2 }));
    fring.material.userData.base = 0xffffff; put(p, fring, 0, LA, 6.28); ink(fring, { hull: false });
    var glassTex = (function () {
      var c = document.createElement('canvas'); c.width = c.height = 512; var g = c.getContext('2d');
      var gr = g.createRadialGradient(300, 210, 20, 256, 256, 256); gr.addColorStop(0, '#9fb6c6'); gr.addColorStop(0.45, '#4b6476'); gr.addColorStop(1, '#1f2d38');
      g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
      g.strokeStyle = 'rgba(190,150,230,.55)'; g.lineWidth = 6; g.beginPath(); g.arc(256, 256, 150, 0, 7); g.stroke();
      g.strokeStyle = 'rgba(140,220,170,.45)'; g.beginPath(); g.arc(256, 256, 90, 0, 7); g.stroke();
      g.fillStyle = 'rgba(255,255,255,.92)'; g.beginPath(); g.ellipse(180, 150, 70, 26, -0.65, 0, 7); g.fill();
      g.beginPath(); g.ellipse(340, 360, 22, 9, -0.65, 0, 7); g.fill();
      return canvasTex(c);
    })();
    var glass = new T.Mesh(new T.CircleGeometry(2.15, 96), new T.MeshBasicMaterial({ map: glassTex }));
    put(p, glass, 0, LA, 5.85);

    /* lignes de rappel et numéros, façon notice */
    ORDER.forEach(function (k, idx) {
      var q = P[k]; q.num = idx + 1;
      q.badge = new T.Sprite(new T.SpriteMaterial({ map: badgeTex(q.num), depthTest: false, depthWrite: false, transparent: true, opacity: 0 }));
      q.badge.scale.set(0.95, 0.95, 1); q.badge.renderOrder = 20; root.add(q.badge);
      q.lead = new T.Line(new T.BufferGeometry().setFromPoints([V(0, 0, 0), V(0, 0, 0)]), new T.LineBasicMaterial({ color: INK, transparent: true, opacity: 0, depthTest: false }));
      q.lead.renderOrder = 19; root.add(q.lead);
      if (!q.parent) {
        q.dash = new T.Line(new T.BufferGeometry().setFromPoints([V(0, 0, 0), V(0, 0, 0)]), new T.LineDashedMaterial({ color: INK, dashSize: 0.3, gapSize: 0.22, transparent: true, opacity: 0 }));
        q.dash.renderOrder = 18; root.add(q.dash);
      }
    });

    setCounter(1);
    layout();
  }

  /* ---------- le chargement de la pellicule ---------- */
  // LD : la cible ; LC : l'état affiché, qui glisse vers la cible à chaque image.
  // lead : position du bout de l'amorce (x, cm) tiré à la main ; feed : pellicule avancée par le levier (cm).
  var LD = { on: false, back: 0, knob: 0, cart: 1, lead: SPOOL.x - 6, feed: 0, engaged: true, ghost: 0, fog: 0, release: 0, tirer: false };
  var LC = Object.assign({}, LD);
  var HINGE = new T.Vector3(-5.95, 0, -1.95);
  var LOAD_KEYS = { back: 0.08, knob: 0.22, cart: 0.07, lead: 0.25, feed: 0.12, ghost: 0.15, fog: 0.05, release: 0.3 };
  var ghostOn = false, fogOn = false;
  function applyLoad() {
    var b = P.back, th = LC.back * 1.95, k2 = b.k || 0;
    var dx = b.home.x - HINGE.x, dz = b.home.z - HINGE.z;
    b.g.position.set(HINGE.x + dx * Math.cos(th) + dz * Math.sin(th), b.home.y, HINGE.z - dx * Math.sin(th) + dz * Math.cos(th)).addScaledVector(b.ex, k2);
    b.g.rotation.y = th + b.exRot * k2;
    parts.rewind.position.y = LC.knob * 1.1;
    var off = CART_OUT.clone().multiplyScalar(1 - LC.cart);
    parts.cart.position.copy(off); parts.cart.rotation.z = (1 - LC.cart) * 0.35;
    var x = LC.lead - LC.feed, f = P.film;
    parts.film.position.set(x + STRIP_L / 2 - f.home.x + off.x, off.y, off.z);
    clipR.constant = LIP.x + off.x;
    clipL.constant = LD.engaged ? -SPOOL.x : 100;
    // les dents tombent dans les perforations (pas de 4,75 mm) : on cale le pignon sur le trou le plus proche
    var dh = ((SPK.x - (x + off.x) - 0.34) % 0.475 + 0.475) % 0.475; if (dh > 0.2375) dh -= 0.475;
    parts.sprocket.rotation.y = Math.asin(Math.max(-1, Math.min(1, dh / SPK.r)));
    parts.spool.rotation.y = LC.feed / SPOOL.r + (LD.engaged ? 0.6 : 0);
    parts.rewind.rotation.y = x * 1.3;
    st.rewindReleaseP = LC.release > 0.5 ? 1 : st.rewindReleaseP && !LD.on ? st.rewindReleaseP : 0;
    var gh = LC.ghost > 0.5;
    if (gh !== ghostOn) {
      ghostOn = gh;
      b.g.traverse(function (o) {
        if (!o.material) return;
        if (o.material === hullMat) { o.visible = !gh; return; }
        if (o.isMesh) { o.material.transparent = gh; o.material.opacity = gh ? 0.18 : 1; o.material.depthWrite = !gh; o.material.needsUpdate = true; }
      });
    }
    var fg = LC.fog > 0.5;
    if (fg !== fogOn) { fogOn = fg; parts.film.material.map = fg ? filmTex.voile : filmTex.neuf; parts.film.material.needsUpdate = true; }
    dirty = true;
  }
  function loadTick() {
    var mv = false;
    Object.keys(LOAD_KEYS).forEach(function (k) {
      var d = LD[k] - LC[k];
      if (Math.abs(d) > 0.002) { LC[k] += d * LOAD_KEYS[k]; mv = true; } else LC[k] = LD[k];
    });
    if (mv) applyLoad();
    return mv;
  }
  C.chargement = function (on) {
    LD.on = !!on;
    if (!on) C.etatChargement({ back: 0, knob: 0, cart: 1, lead: SPOOL.x - 6, feed: 0, engaged: true, ghost: 0, fog: 0, release: 0, tirer: false }, true);
  };
  C.etatChargement = function (o, instant) {
    Object.assign(LD, o || {});
    if (instant) { Object.keys(LOAD_KEYS).forEach(function (k) { LC[k] = LD[k]; }); applyLoad(); }
    dirty = true;
    return Object.assign({}, LD);
  };
  C.lireChargement = function () { return { cible: Object.assign({}, LD), affiche: Object.assign({}, LC) }; };
  C.REPERES = { amorceDepart: LIP.x - 1.2, bobine: SPOOL.x + 0.3, fente: SPOOL.x - 0.5, vue: 3.8, levre: LIP.x, finRouleau: SPOOL.x - 28 };
  // un coup de levier, dos ouvert ou fermé : la pellicule avance d'une vue (38 mm, 8 perforations)
  C.armerChargement = function (done) { leverStroke(done); LD.feed += 3.8; dirty = true; };
  C.rembobiner = function (cm) { crankSpin(); LD.feed -= cm; dirty = true; };

  function badgeTex(n) {
    var c = document.createElement('canvas'); c.width = c.height = 128; var g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.strokeStyle = '#141414'; g.lineWidth = 9;
    g.beginPath(); g.arc(64, 64, 56, 0, 7); g.fill(); g.stroke();
    txt(g, String(n), 64, 68, n > 9 ? 58 : 68, { weight: 800 });
    return canvasTex(c);
  }

  var NAMES = {
    body: ['Boîtier', 'La chambre noire : il tient tout le reste à l\'abri de la lumière.'],
    mirror: ['Miroir reflex', 'Il renvoie l\'image de l\'objectif vers le viseur, puis se relève pendant la photo.'],
    screen: ['Verre de visée', 'L\'image s\'y forme : c\'est sur lui que tu fais la mise au point.'],
    prism: ['Pentaprisme', 'Il redresse l\'image du verre de visée pour que tu la voies à l\'endroit.'],
    top: ['Capot', 'Il couvre le prisme et porte les commandes du dessus.'],
    viewfinder: ['Viseur', 'Ce que voit l\'objectif, grand ouvert.'],
    shoe: ['Griffe porte-flash', 'On y glisse un flash, synchronisé sur le X de la molette.'],
    counter: ['Compteur de vues', 'Le numéro de la vue sur le rouleau de 36.'],
    speed: ['Molette des vitesses', 'Le temps où la lumière entre. 1000 = 1/1000 de seconde.'],
    iso: ['Réglage ISO', 'Il dit au posemètre quelle pellicule est chargée : ici 400.'],
    advance: ['Levier d\'armement', 'Il avance la pellicule d\'une vue et arme le rideau.'],
    shutter: ['Déclencheur', 'Appuie : le miroir se lève, le rideau s\'ouvre, la photo est prise.'],
    rewind: ['Manivelle de rembobinage', 'À la fin du rouleau, elle ramène la pellicule dans sa cartouche.'],
    curtain: ['Obturateur à rideau', 'Deux rideaux qui laissent passer la lumière le temps choisi sur la molette.'],
    cartridge: ['Cartouche', 'La pellicule neuve, roulée à l\'abri de la lumière.'],
    film: ['Pellicule', 'La bande sensible : chaque vue fait 24 × 36 mm.'],
    sprocket: ['Pignon d\'entraînement', 'Ses dents prennent les perforations et tirent la pellicule d\'une vue.'],
    spool: ['Bobine réceptrice', 'Elle enroule la pellicule déjà exposée.'],
    back: ['Dos', 'Il s\'ouvre pour charger la pellicule et la presse bien à plat.'],
    rewindRelease: ['Bouton de débrayage', 'Appuie dessus avant de rembobiner : le pignon tourne libre.'],
    dof: ['Contrôle de profondeur de champ', 'Garde-la appuyée : le viseur montre le vrai flou.'],
    release: ['Déverrouillage de l\'objectif', 'Appuie et tourne l\'objectif pour le retirer.'],
    mount: ['Monture', 'La baïonnette qui verrouille l\'objectif sur le boîtier.'],
    aperture: ['Bague d\'ouverture', 'Tourne-la : petit chiffre, grand trou, fond flou.'],
    barrel: ['Repère et profondeur de champ', 'Le trait central lit le réglage, les chiffres de couleur montrent la zone nette.'],
    focus: ['Bague de mise au point', 'Tourne-la pour choisir la distance nette, en mètres.'],
    lens: ['Objectif 50 mm', 'Les lentilles avant : il voit à peu près comme ton œil.']
  };
  C.NAMES = NAMES;

  function setCounter(n) {
    var c = document.createElement('canvas'); c.width = c.height = 256; var g = c.getContext('2d');
    g.fillStyle = '#fafaf7'; g.beginPath(); g.arc(128, 128, 128, 0, 7); g.fill();
    g.fillStyle = '#141414'; g.beginPath(); g.moveTo(128, 6); g.lineTo(112, 34); g.lineTo(144, 34); g.closePath(); g.fill();
    txt(g, String(n), 128, 140, typeof n === 'number' && n > 9 ? 120 : 140, { weight: 800, color: n >= 36 || n === 'S' ? '#c2410c' : '#141414' });
    var ct = canvasTex(c); ct.center.set(0.5, 0.5); ct.rotation = Math.PI;
    parts.counter.material.map = ct; parts.counter.material.needsUpdate = true; dirty = true;
  }

  /* ---------- surbrillance ---------- */
  var hoverPart = null;
  function eachMat(m, f) { if (!m.material) return; (Array.isArray(m.material) ? m.material : [m.material]).forEach(f); }
  function paint() {
    pick.forEach(function (m) {
      var p = m.userData.part;
      eachMat(m, function (mt) {
        if (!mt.isMeshToonMaterial || mt.userData.base === undefined) return;
        mt.color.setHex(p === hoverPart || p === st.sel ? COL.hi : (p === st.guide ? COL.focus : mt.userData.base));
      });
    });
    dirty = true;
  }
  C.guide = function (p) { st.guide = p; paint(); };

  /* ---------- éclaté : positions, rappels, numéros ---------- */
  var ease = function (t) { t = Math.max(0, Math.min(1, t)); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  var tmp = new T.Vector3();
  function delta(q) { var o = q.parent ? P[q.parent] : q; return tmp.copy(o.g.position).sub(o.home); }
  function layout() {
    var n = 0, T0 = st.exT;
    ORDER.forEach(function (k) {
      var q = P[k];
      if (!q.parent) {
        var d = Math.min(0.35, (q.num - 1) * 0.016), k2 = ease((T0 - d) / (1 - 0.35));
        q.g.position.copy(q.home).addScaledVector(q.ex, k2);
        if (q.exRot) q.g.rotation.y = q.exRot * k2;
        q.k = k2;
      }
    });
    ORDER.forEach(function (k) {
      var q = P[k], o = q.parent ? P[q.parent] : q, dv = delta(q).clone();
      var a = q.anchor.clone().add(dv), b = a.clone().add(q.bo);
      var show = Math.max(st.exT > 0.02 ? ease(st.exT) : 0, (hoverPart === k || st.sel === k) ? 1 : 0);
      q.badge.position.copy(b); q.badge.material.opacity = show; q.badge.visible = show > 0.01;
      q.lead.geometry.setFromPoints([a, b]); q.lead.material.opacity = show; q.lead.visible = show > 0.01;
      if (q.dash) {
        var len = q.ex.length(); q.dash.visible = len > 0 && o.k > 0.04;
        if (q.dash.visible) { q.dash.geometry.setFromPoints([q.anchor, a]); q.dash.computeLineDistances(); q.dash.material.opacity = Math.min(1, o.k * 1.5); }
      }
      n++;
    });
    if (parts.film) applyLoad();
    dirty = true;
  }

  /* ---------- caméra : vues et vols ---------- */
  var VIEWS = {
    face: { p: [-21, 13, 27], t: [0, 1.3, 1.6] },
    dos: { p: [12, 13, -31], t: [0, 1.3, -0.5] },
    dessus: { p: [-2, 33, -12], t: [-1, 2.4, 0.6] },
    objectif: { p: [-4, 17, 14], t: [0, 2.2, 4.0] },
    dessous: { p: [-6, -26, 12], t: [0, -0.5, 0.5] },
    cote: { p: [-32, 6, 4], t: [0, 1.3, 1.6] },
    eclate: { p: [-56, 24, 36], t: [0, 3.0, 1.2] },
    charge: { p: [9, 10, -40], t: [-2.0, 0.6, -2.5] },
    chargeHaut: { p: [16, 26, -24], t: [2.5, 2.6, -1.0] },
    pignon: { p: [-1, 6, -27], t: [-2.2, 0.4, -1.5] },
    compteur: { p: [-7, 16, -9], t: [-4.6, 4.2, -0.6] },
    dessusDos: { p: [3, 30, -18], t: [-0.5, 3.4, -0.6] }
  };
  var DIRS = {   // d'où regarder chaque pièce quand on la touche
    aperture: [-0.35, 0.75, 1], focus: [-0.35, 0.75, 1], barrel: [-0.2, 0.8, 1], mount: [-0.4, 0.5, 1], lens: [-0.3, 0.3, 1],
    speed: [-0.15, 1, -0.4], iso: [-0.1, 1, -0.3], advance: [-0.3, 1, -0.55], shutter: [-0.35, 1, -0.45], counter: [-0.4, 1, -0.6],
    rewind: [0.5, 1, -0.3], shoe: [0.2, 1, 0.3], viewfinder: [0.2, 0.35, -1], back: [0.35, 0.4, -1],
    dof: [-0.6, 0.15, 1], release: [0.6, 0.15, 1], rewindRelease: [-0.4, -1, 0.35]
  };
  var fly = null;
  function flyTo(pos, tgt, dur) {
    fly = { p0: cam.position.clone(), p1: pos.clone(), q0: controls.target.clone(), q1: tgt.clone(), t: performance.now(), d: dur || 750 };
    dirty = true;
  }
  function jump(pos, tgt) { fly = null; cam.position.copy(pos); controls.target.copy(tgt); controls.update(); dirty = true; }
  function dist() { return cam.position.distanceTo(controls.target); }
  function lookAtPiece(key, force) {
    var dir = DIRS[key]; if (!dir) return;
    var d = new T.Vector3().fromArray(dir).normalize(), cur = cam.position.clone().sub(controls.target).normalize();
    if (!force && cur.angleTo(d) < 0.6) return;
    var tgt = controls.target.clone();
    flyTo(tgt.clone().addScaledVector(d, dist()), tgt);
  }

  /* ---------- gestes : survol, clic, glisser ---------- */
  var ray = new T.Raycaster(), ndc = new T.Vector2();
  function hit(ev) {
    var r = R.domElement.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, cam);
    var h = ray.intersectObjects(pick, false);
    for (var i = 0; i < h.length; i++) {
      var o = h[i].object, q = h[i].point;
      if (o.userData.pocket && q.x > POCKET.x0 && q.x < POCKET.x1 && q.y > POCKET.y0 && q.y < POCKET.y1 && q.z > POCKET.z0 && q.z < POCKET.z1) continue;   // creusé
      if (o === parts.film && (q.x > clipR.constant || q.x < -clipL.constant)) continue;
      if (o.material && o.material.transparent && o.material.opacity < 0.5) continue;   // le dos en transparence
      if (o.userData.part) return o.userData.part;
    }
    return null;
  }
  var drag = null, pinned = false;
  var KEYS = { aperture: 'ai', speed: 'si', focus: 'fi' };
  function step(k, d) {
    var v = Math.max(0, Math.min(MAX[k], st[k] + d));
    if (v !== st[k]) { st[k] = v; emit('change', { ai: st.ai, si: st.si, fi: st.fi, key: k }); dirty = true; }
  }
  C.step = step;
  function tipHTML(p, extra) {
    var q = P[p]; return '<b>' + (q ? q.num + ' · ' : '') + NAMES[p][0] + '</b><span>' + (extra || NAMES[p][1]) + '</span>';
  }
  function showTip(x, y, p, extra) {
    if (!tip) return;
    if (!p || !NAMES[p]) { tip.style.display = 'none'; return; }
    var r = R.domElement.getBoundingClientRect();
    tip.innerHTML = tipHTML(p, extra);
    tip.style.display = 'block';
    tip.style.left = Math.max(8, Math.min(r.width - 240, x - r.left + 14)) + 'px';
    tip.style.top = Math.max(8, Math.min(r.height - 90, y - r.top - 20)) + 'px';
  }
  function select(p, x, y, extra) {
    st.sel = p; pinned = !!p; paint(); layout();
    if (p) { showTip(x, y, p, extra); emit('part', p); emit('piece', { nom: p, numero: P[p] ? P[p].num : null, titre: NAMES[p][0], texte: NAMES[p][1] }); }
    else if (tip) tip.style.display = 'none';
  }
  var ACT = { aperture: 1, speed: 1, focus: 1, shutter: 1, dof: 1, advance: 1, rewind: 1, rewindRelease: 1, release: 1 };
  var down = null;
  var filmPlane = new T.Plane(new T.Vector3(0, 0, 1), -FILM_Z), tmpHit = new T.Vector3();
  function onDown(ev) {
    var p = hit(ev);
    down = { x: ev.clientX, y: ev.clientY, p: p };
    if (LD.on) {   // au chargement, chaque pièce touchée est un geste : c'est le lecteur qui décide
      if (p === 'film' && LD.tirer) { down = null; drag = { p: 'film', film: true, x: ev.clientX, y: ev.clientY, moved: false }; controls.enabled = false; ev.stopPropagation(); R.domElement.setPointerCapture(ev.pointerId); }
      return;
    }
    if (!p || !ACT[p]) return;   // le reste : on fait tourner l'appareil, un clic sans glisser montre la pièce
    down = null;
    var k = KEYS[p];
    drag = { p: p, k: k, x: ev.clientX, y: ev.clientY, start: k ? st[k] : 0, moved: false };
    controls.enabled = false; ev.stopPropagation(); R.domElement.setPointerCapture(ev.pointerId);
    if (p === 'dof') { st.dofP = 1; emit('preview', true); }
    if (p === 'shutter') { st.press = 1; }
    if (p === 'rewindRelease' || p === 'release') st[p + 'P'] = 1;
    if (!st.ex) lookAtPiece(p);
    dirty = true;
  }
  function onMove(ev) {
    if (drag && drag.film) {
      if (Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y) > 4) drag.moved = true;
      var r = R.domElement.getBoundingClientRect();
      ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, cam);
      if (ray.ray.intersectPlane(filmPlane, tmpHit)) {
        LD.lead = LC.lead = Math.max(C.REPERES.bobine, Math.min(C.REPERES.amorceDepart, tmpHit.x)); applyLoad(); emit('tire', LD.lead);
      }
      return;
    }
    if (drag && drag.k) {
      var dx = ev.clientX - drag.x, dy = ev.clientY - drag.y, dd = Math.abs(dx) > Math.abs(dy) ? dx : -dy;
      if (Math.abs(dd) > 4) drag.moved = true;
      var n = Math.round(dd / 26) * (drag.k === 'si' ? 1 : -1);
      var v = Math.max(0, Math.min(MAX[drag.k], drag.start + n));
      if (v !== st[drag.k]) step(drag.k, v - st[drag.k]);
      return;
    }
    if (drag) { if (Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y) > 5) drag.moved = true; return; }
    var p = hit(ev);
    if (p !== hoverPart) { hoverPart = p; paint(); layout(); R.domElement.style.cursor = p ? (KEYS[p] ? 'ew-resize' : 'pointer') : 'grab'; }
    if (!pinned) showTip(ev.clientX, ev.clientY, p);
  }
  function onUp(ev) {
    if (drag && drag.film) { var df = drag; drag = null; controls.enabled = true; emit(df.moved ? 'tireFin' : 'geste', df.moved ? LD.lead : 'film'); return; }
    if (down && LD.on) {
      var dl = down; down = null;
      if (Math.hypot(ev.clientX - dl.x, ev.clientY - dl.y) < 6 && dl.p) emit('geste', dl.p);
      return;
    }
    if (down) {
      var dn = down; down = null;
      if (Math.hypot(ev.clientX - dn.x, ev.clientY - dn.y) < 5) { if (dn.p) select(dn.p, ev.clientX, ev.clientY); else if (pinned) select(null); }
    }
    if (!drag) return;
    var d = drag; drag = null; controls.enabled = true;
    if (d.p === 'dof') { st.dofP = 0; emit('preview', false); }
    if (d.p === 'rewindRelease' || d.p === 'release') st[d.p + 'P'] = 0;
    var extra = null;
    if (d.p === 'shutter') {
      st.press = 0;
      if (st.arme) emit('shoot'); else { extra = 'Pas armé : pousse d\'abord le levier d\'armement.'; nudge('advance'); }
    } else if (d.p === 'advance' && !d.moved) {
      extra = wind() ? 'La pellicule avance d\'une vue, le rideau est armé.' : 'Déjà armé : déclenche d\'abord.';
    } else if (d.p === 'rewind' && !d.moved) { crankSpin(); }
    else if (d.k && !d.moved) step(d.k, d.k === 'si' ? (st.si === MAX.si ? -MAX.si : 1) : (d.k === 'ai' ? (st.ai === MAX.ai ? -MAX.ai : 1) : (st.fi === MAX.fi ? -MAX.fi : 1)));
    if (!d.moved || !d.k) select(d.p, ev.clientX, ev.clientY, extra);
    else emit('part', d.p);   // une bague tournée compte aussi comme une pièce touchée
    dirty = true;
  }
  function onWheel(ev) {
    var p = hit(ev), k = KEYS[p];
    if (!k) return;
    ev.preventDefault(); ev.stopPropagation();
    step(k, ev.deltaY > 0 ? 1 : -1);
  }

  /* ---------- animations mécaniques ---------- */
  var anims = [];
  function anim(dur, f) { anims.push({ t: performance.now(), d: dur, f: f }); dirty = true; }
  function leverStroke(done) {
    anim(620, function (k) { parts.lever.rotation.y = 0.5 - 2.2 * Math.sin(Math.PI * Math.min(1, k)); if (k >= 1 && done) { done(); done = null; } });
  }
  function nudge(key) {
    if (key === 'advance') anim(300, function (k) { parts.lever.rotation.y = 0.5 - 0.18 * Math.sin(Math.PI * k); });
  }
  function wind() {
    if (st.arme) { nudge('advance'); return false; }
    leverStroke(function () { st.counter++; setCounter(st.counter); st.arme = true; emit('arme', true); });
    return true;
  }
  function crankSpin() {
    anim(1100, function (k) { parts.crank.rotation.x = 0; parts.rewind.rotation.y = -k * Math.PI * 2; });
  }
  C.fire = function () {
    st.press = 1; dirty = true;
    anim(260, function (k) { parts.mirror.rotation.x = -0.79 * Math.sin(Math.PI * k); });
    setTimeout(function () {
      st.press = 0; dirty = true;
      if (st.manuel) { st.arme = false; emit('arme', false); }
      else leverStroke(function () { st.counter++; setCounter(st.counter); });
    }, 180);
  };
  C.setCounter = function (n) { st.counter = n; setCounter(n); };
  C.set = function (o) {
    if (o.ai !== undefined) st.ai = o.ai; if (o.si !== undefined) st.si = o.si; if (o.fi !== undefined) st.fi = o.fi;
    dirty = true;
  };
  C.snap = function () { st.cur.ai = st.ai; st.cur.si = st.si; st.cur.fi = st.fi; dirty = true; };
  // ajouts
  C.armementManuel = function (on) { st.manuel = !!on; if (!on) st.arme = true; };
  C.estArme = function () { return st.arme; };
  C.armer = function () { return wind(); };
  // garderVue : écarter les pièces sans changer l'angle de vue (sinon la caméra va vers la vue éclatée)
  C.eclater = function (on, instant, garderVue) {
    on = on === undefined ? !st.ex : !!on;
    st.ex = on ? 1 : 0;
    if (instant) { st.exT = st.ex; layout(); }
    var v = VIEWS[on ? 'eclate' : 'face'], d = new T.Vector3().fromArray(v.p).sub(new T.Vector3().fromArray(v.t)).length();
    if (on) d *= Math.max(1, (window.innerWidth <= 900 ? 1.4 : 1.1) / cam.aspect);
    var dir = (on && !garderVue) ? new T.Vector3().fromArray(v.p).sub(new T.Vector3().fromArray(v.t)).normalize() : cam.position.clone().sub(controls.target).normalize();
    if (!on && !garderVue) dir = new T.Vector3().fromArray(VIEWS.face.p).sub(new T.Vector3().fromArray(VIEWS.face.t)).normalize();
    if (!on) d = window.innerWidth <= 900 ? 38 : 48;
    var tgt = new T.Vector3().fromArray(v.t), pos = tgt.clone().addScaledVector(dir, d);
    if (instant) jump(pos, tgt); else flyTo(pos, tgt, 1100);
    if (bar) { var b = bar.querySelector('button'); b.textContent = on ? 'Rassembler' : 'Éclater'; b.style.background = on ? '#141414' : '#fff'; b.style.color = on ? '#fff' : '#141414'; }
    emit('eclate', on);
    return on;
  };
  C.estEclate = function () { return !!st.ex; };
  C.pieces = function () { return ORDER.map(function (k) { return { nom: k, numero: P[k].num, titre: NAMES[k][0], texte: NAMES[k][1] }; }); };
  C.montrerPiece = function (nom, instant) {
    if (!nom) { select(null); return null; }
    if (!P[nom]) return null;
    var dir = DIRS[nom];
    if (dir) {
      var d = new T.Vector3().fromArray(dir).normalize(), tgt = st.ex ? controls.target.clone() : new T.Vector3().fromArray(VIEWS.face.t);
      var pos = tgt.clone().addScaledVector(d, dist());
      if (instant) jump(pos, tgt); else flyTo(pos, tgt);
    }
    var place = function () { var s = C.screenPos(nom); if (s) select(nom, s.x, s.y); };
    if (instant) { st.sel = nom; paint(); layout(); R.render(scene, cam); place(); } else setTimeout(place, 800);
    return { nom: nom, numero: P[nom].num, titre: NAMES[nom][0], texte: NAMES[nom][1] };
  };

  /* ---------- boucle ---------- */
  var pressY = 0, lastT = performance.now();
  function tick() {
    requestAnimationFrame(tick);
    var now = performance.now(), dt = Math.min(0.1, (now - lastT) / 1000); lastT = now;
    var moving = false;
    ['ai', 'si', 'fi'].forEach(function (k) {
      var d = st[k] - st.cur[k];
      if (Math.abs(d) > 0.002) { st.cur[k] += d * 0.22; moving = true; } else st.cur[k] = st[k];
    });
    parts.aperture.rotation.z = lerpIdx(arr('APERTURES', APS), st.cur.ai, apAngN);
    parts.focus.rotation.z = lerpIdx(arr('FOCUS', FOC), st.cur.fi, focAng);
    parts.speed.rotation.y = (lerpIdx(arr('SPEEDS', SPD), st.cur.si, spSlot) - 6) * S_STEP;
    var py = st.press ? -0.12 : 0; if (Math.abs(pressY - py) > 0.002) { pressY += (py - pressY) * 0.4; moving = true; }
    parts.shutter.position.y = (5.5 - P.advance.home.y) + pressY;
    parts.dof.position.z = (2.0 - P.dof.home.z) - (st.dofP ? 0.18 : 0);
    parts.release.position.z = (2.0 - P.release.home.z) - (st.releaseP ? 0.15 : 0);
    parts.rewindRelease.position.y = (-3.18 - P.rewindRelease.home.y) + (st.rewindReleaseP ? 0.12 : 0);
    if (parts.film && loadTick()) moving = true;
    // éclaté
    var tgt = st.ex;
    if (Math.abs(st.exT - tgt) > 0.0005) { st.exT += Math.sign(tgt - st.exT) * Math.min(Math.abs(tgt - st.exT), dt / 1.5); layout(); moving = true; }
    // animations
    for (var i = anims.length - 1; i >= 0; i--) {
      var a = anims[i], k = (now - a.t) / a.d; a.f(Math.min(1, k)); moving = true;
      if (k >= 1) anims.splice(i, 1);
    }
    if (fly) {
      var f = ease((now - fly.t) / fly.d);
      cam.position.lerpVectors(fly.p0, fly.p1, f); controls.target.lerpVectors(fly.q0, fly.q1, f);
      if (f >= 1) fly = null; moving = true;
    }
    controls.update();
    if (moving) dirty = true;
    if (dirty) { R.render(scene, cam); dirty = false; }
  }

  C.resize = function () {
    var el = R.domElement, w = el.clientWidth || 600, h = el.clientHeight || 400;
    R.setSize(w, h, false); cam.aspect = w / h;
    if (window.innerWidth > 900 && !C._noOffset) cam.setViewOffset(w, h, 0, h * 0.04, w, h); else cam.clearViewOffset();
    cam.updateProjectionMatrix();
    // le bouton suit le bas du dessin, même quand le viseur passe dessous (téléphone)
    if (bar) bar.style.top = Math.max(8, el.offsetTop + h - 44) + 'px';
    dirty = true;
  };

  function makeBar(holder) {
    bar = document.createElement('div');
    bar.className = 'cam3d-bar';
    bar.style.cssText = 'position:absolute;right:12px;top:8px;z-index:2;display:flex;gap:6px';
    var b = document.createElement('button');
    b.type = 'button'; b.textContent = 'Éclater';
    b.title = 'Écarter les pièces pour voir comment l\'appareil est monté';
    b.style.cssText = 'border:1.5px solid #141414;background:#fff;color:#141414;border-radius:999px;padding:6px 14px;font:700 13px "Helvetica Neue",Helvetica,Arial,sans-serif;cursor:pointer';
    b.onclick = function () { C.eclater(); };
    bar.appendChild(b); holder.appendChild(bar);
  }

  C.init = function (holder, tipEl, opts) {
    opts = opts || {};
    holderEl = holder; tip = tipEl;
    if (!tip) { tip = document.createElement('div'); tip.style.cssText = 'position:absolute;display:none;max-width:230px;background:#fff;border:1.5px solid #141414;border-radius:10px;padding:8px 10px;font:12.5px/1.35 "Helvetica Neue",Helvetica,Arial,sans-serif;pointer-events:none;z-index:3'; holder.appendChild(tip); }
    if (getComputedStyle(holder).position === 'static') holder.style.position = 'relative';
    R = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: !!opts.capture });
    R.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    R.outputEncoding = T.sRGBEncoding; R.localClippingEnabled = true;
    holder.insertBefore(R.domElement, holder.firstChild);
    R.domElement.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;cursor:grab';
    scene = new T.Scene();
    cam = new T.PerspectiveCamera(30, 1, 1, 400);
    scene.add(new T.AmbientLight(0xffffff, 0.62));
    var dl = new T.DirectionalLight(0xffffff, 0.55); dl.position.set(-6, 12, 9); scene.add(dl);
    makeMats(); build();
    controls = new T.OrbitControls(cam, R.domElement);
    controls.enablePan = false; controls.enableDamping = true; controls.dampingFactor = 0.12;
    controls.minDistance = 12; controls.maxDistance = 110;
    controls.addEventListener('change', function () { dirty = true; });
    controls.addEventListener('start', function () { fly = null; });
    var v = VIEWS.face, dist0 = window.innerWidth <= 900 ? 38 : 48;
    var tgt0 = new T.Vector3().fromArray(v.t);
    cam.position.fromArray(v.p).sub(tgt0).setLength(dist0).add(tgt0); controls.target.copy(tgt0);
    holder.addEventListener('pointerdown', function (ev) { if (ev.target === R.domElement) onDown(ev); }, { capture: true });
    R.domElement.addEventListener('pointermove', onMove);
    R.domElement.addEventListener('pointerup', onUp);
    R.domElement.addEventListener('pointerleave', function () { if (!drag) { hoverPart = null; paint(); layout(); if (tip && !pinned) tip.style.display = 'none'; } });
    holder.addEventListener('wheel', onWheel, { capture: true, passive: false });
    window.addEventListener('resize', C.resize);
    if (opts.boutons !== false) makeBar(holder);
    C.resize(); controls.update(); tick();
    return C;
  };
  C.view = function (name, instant) {
    var v = VIEWS[name] || VIEWS.face;
    var tgt = new T.Vector3().fromArray(v.t), p = new T.Vector3().fromArray(v.p);
    if (name === 'face' || name === 'dos' || !VIEWS[name]) p.sub(tgt).setLength(dist()).add(tgt);
    if (instant === false) flyTo(p, tgt); else jump(p, tgt);
  };

  // la pièce sous un point de l'écran (tests, tutoriels)
  C.pieceSous = function (x, y) { return hit({ clientX: x, clientY: y }); };
  // position à l'écran d'une pièce (tests, tutoriels)
  C.screenPos = function (name) {
    var q = P[name]; if (!q) return null;
    var v = q.anchor.clone().add(delta(q));
    if (LD.on && name === 'cartridge') { v = new T.Vector3(0, 0, 0); parts.cart.localToWorld(v); }   // la cartouche suit son geste
    else if (LD.on && name === 'film') v.set(LC.lead - LC.feed + 0.4, LA + 1.2, FILM_Z);         // le bout de l'amorce
    else if (LD.on && name === 'spool') v.set(SPOOL.x - 0.3, LA + 1.85, SPOOL.z - 0.6);
    else if (LD.on && name === 'back') { v = new T.Vector3(0, 0, 0); q.g.localToWorld(v); }
    else { if (name === 'rewind') v.y += LC.knob * 1.1; root.localToWorld(v); }
    v.project(cam); var r = R.domElement.getBoundingClientRect();
    return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height };
  };
  window.Camera3D = C;
})();
