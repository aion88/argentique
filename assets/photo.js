/* Argentique, v2 : la scène de jardin et la chaîne photo.
   Rendu physique (PBR + HDRI + soleil), puis : poses accumulées (bougé, flou de main, anticrénelage),
   profondeur de champ par lentille mince sur le tampon de profondeur, exposition en IL, latitude du négatif,
   et un développement par pellicule (courbe, couleurs, grain, halo).
   Tout est en valeurs réelles : focales 24 à 135 mm, 24x36, ISO de la pellicule chargée. */
(function () {
  'use strict';
  var T = THREE;
  var PW = 1500, PH = 1000;              // la photo (3:2, comme le 24x36)
  var VW = 600, VH = 400;                // le viseur
  var CW = 540, CH = 360;                // le clip cinéma
  var SENSOR_W = 36;
  var SUBJECT_Z = -3.0;                  // le buste
  var BALL_Z = -3.35, BALL_SPEED = 6.0;  // balle lancée à 6 m/s, 35 cm derrière le buste
  var EV100_SUN = 15;                    // règle du 16 ensoleillé, ISO 100

  var A = {};
  var garden = [], studioRig = null;
  var R, scene, world, cam, sun, ball, occluder, backdrop, envTex, meta, lamp, lampLight, globe, refl, hemi;
  var bustBox = new T.Box3();
  var rtA, rtB, rtScene, rtDepth, rtDof, rtVfS, rtVfD, rtVfDof, rtMeter, rtRead, rtRead2, rtH1, rtH2;
  var clipRT = null;
  var quadScene, quadCam, quad;
  var mats = {};
  var pmrem = {};
  var logRef = 0, meterCache = {};
  var shadowDirty = true;
  var state = { N: 16, t: 1 / 60, focus: 3, preset: 'soleil', angle: 'cote', reflector: false, camH: 'oeil', dist: 3, focal: 50, film: 'portra', ball: false };

  /* ---------- les pellicules ---------- */
  // Nommées de façon générique. Les paramètres décrivent le développement : courbe, couleur, grain, halo.
  A.FILMS = {
    portra: { nom: 'Couleur douce', type: 'type Portra', iso: 400, bw: 0, gamma: 0.86, sat: 0.9, lift: 0.03, lo: [0.985, 1.0, 1.03], hi: [1.045, 1.0, 0.94], wb: [1, 1, 1], grain: 0.032, gsize: 1.0, halo: 0, prompt: 'Kodak Portra 400 film look, fine grain, soft pastel tones, warm skin tones' },
    ektar: { nom: 'Couleur saturée', type: 'type Ektar', iso: 100, bw: 0, gamma: 1.16, sat: 1.42, lift: 0.006, lo: [0.96, 0.99, 1.07], hi: [1.03, 1.0, 0.95], wb: [1, 1, 1], grain: 0.016, gsize: 0.8, halo: 0, prompt: 'Kodak Ektar 100 film look, vivid saturated colors, ultra fine grain, punchy contrast' },
    trix: { nom: 'Noir et blanc à grain', type: 'type Tri-X', iso: 400, bw: 1, gamma: 1.3, sat: 1, lift: 0.018, lo: [1, 1, 1], hi: [1, 1, 1], wb: [1, 1, 1], grain: 0.11, gsize: 1.7, halo: 0, prompt: 'Kodak Tri-X 400 black and white film, high contrast, gritty visible grain' },
    cine: { nom: 'Cinéma lumière artificielle', type: 'type CineStill 800T', iso: 800, bw: 0, gamma: 1.02, sat: 1.05, lift: 0.03, lo: [0.9, 1.02, 1.08], hi: [1.04, 1.0, 0.95], wb: [0.64, 1.0, 2.2], grain: 0.055, gsize: 1.25, halo: 1, prompt: 'CineStill 800T film look, tungsten balanced, red halation glow around highlights, cinematic' }
  };
  A.FILM_KEYS = ['portra', 'ektar', 'trix', 'cine'];

  /* ---------- petites aides ---------- */
  function rt(w, h, opts) {
    opts = opts || {};
    var r = new T.WebGLRenderTarget(w, h, {
      type: opts.byte ? T.UnsignedByteType : T.HalfFloatType,
      minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: opts.depth !== false
    });
    if (opts.depthTex) { r.depthTexture = new T.DepthTexture(w, h); r.depthTexture.type = T.UnsignedIntType; }
    return r;
  }
  function pass(mat, target) {
    quad.material = mat;
    R.setRenderTarget(target || null);
    R.render(quadScene, quadCam);
  }
  var pending = [];
  function loadTex(url, srgb, rep) {
    var done; pending.push(new Promise(function (ok) { done = ok; }));
    var t = new T.TextureLoader().load(url, function () { done(); }, null, function () { console.warn('texture', url); done(); });
    if (srgb) t.encoding = T.sRGBEncoding;
    t.wrapS = t.wrapT = T.RepeatWrapping;
    if (rep) t.repeat.set(rep[0], rep[1]);
    t.anisotropy = 8;
    return t;
  }
  function gltf(url) {
    return new Promise(function (ok, ko) { new T.GLTFLoader().load(url, function (g) { ok(g.scene); }, null, ko); });
  }
  function rgbe(url) {
    return new Promise(function (ok, ko) { new T.RGBELoader().load(url, ok, null, ko); });
  }
  function shadows(o, cast, recv) {
    o.traverse(function (c) { if (c.isMesh) { c.castShadow = cast; c.receiveShadow = recv; } });
    return o;
  }
  function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function yieldUI() { return new Promise(function (k) { setTimeout(k, 0); }); }

  /* ---------- physique photo ---------- */
  A.APERTURES = [2, 2.8, 4, 5.6, 8, 11, 16];
  A.SPEEDS = [1, 1/2, 1/4, 1/8, 1/15, 1/30, 1/60, 1/125, 1/250, 1/500, 1/1000];
  A.SPEED_LABELS = ['1 s', '1/2', '1/4', '1/8', '1/15', '1/30', '1/60', '1/125', '1/250', '1/500', '1/1000'];
  A.FOCUS = [0.6, 0.8, 1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 7, 10, 20, Infinity];
  A.FOCALS = [24, 50, 85, 135];
  // à cadrage du buste égal : la distance suit la focale (3 m au 50 mm)
  A.DIST_FOR = { 24: 1.5, 50: 3, 85: 5, 135: 8 };
  // au studio : cadrage tête et épaules
  A.DIST_STUDIO = { 24: 0.5, 50: 0.75, 85: 1.25, 135: 2 };
  // cinéma : 24 images/s, obturateur à secteur. 1/48 = 180°.
  A.CINE = [1 / 24, 1 / 48, 1 / 96, 1 / 500];
  A.CINE_LABELS = ['1/24 · 360°', '1/48 · 180°', '1/96 · 90°', '1/500 · 17°'];
  function trueN(N) { return Math.pow(2, Math.round(2 * Math.log2(N)) / 2); }
  function trueT(t) { return t >= 1 || A.CINE.indexOf(t) >= 0 ? t : Math.pow(2, Math.round(Math.log2(t))); }
  function iso(s) { return A.FILMS[(s || state).film].iso; }
  A.iso = iso;
  A.evSet = function (N, t) { return Math.log2(trueN(N) * trueN(N) / trueT(t)); };
  A.ev100 = function (s) { return EV100_SUN + meterOffset(s || state); };
  A.evNeeded = function (s) { s = s || state; return A.ev100(s) + Math.log2(iso(s) / 100); };
  A.delta = function (s) { s = s || state; return A.evNeeded(s) - A.evSet(s.N, s.t); }; // + = trop de lumière
  function latitude(d) {   // le négatif pardonne la surexposition (~+2 IL), pas la sous-exposition
    if (d <= 0) return d * 0.92;
    if (d <= 2) return d * 0.12;
    return 0.24 + (d - 2) * 0.6;
  }
  A.latitude = latitude;
  function vfov(f) { return 2 * Math.atan(12 / f) * 180 / Math.PI; }
  A.vfov = vfov;
  A.cocPx = function (dM, N, focusM, f, widthPx) {
    var s = Math.min(focusM, 1e5) * 1000, D = Math.min(dM, 1e5) * 1000;
    return (f * f / (N * (s - f))) * Math.abs(D - s) / D / SENSOR_W * (widthPx || PW);
  };

  /* ---------- la pose de l'appareil dans le jardin ---------- */
  // Un seul endroit : hauteur, distance au buste, visée.
  var HEIGHTS = { oeil: 1.45, plongee: 3.1, contre: 0.42 };
  var AIM = { oeil: 1.345, plongee: 1.38, contre: 1.62 };
  function pose(s) {
    var d = s.dist, h = HEIGHTS[s.camH] || 1.45;
    if (s.preset === 'studio') { var f = A.FACE; return { pos: new T.Vector3(f.x, f.y + 0.02, f.z + d), aim: new T.Vector3(f.x, f.y - 0.08, f.z) }; }
    return { pos: new T.Vector3(0, h, SUBJECT_Z + d), aim: new T.Vector3(0, AIM[s.camH] || 1.345, SUBJECT_Z) };
  }
  A.subjectDistance = function (s) {
    s = s || state; var p = pose(s); var c = new T.Vector3(); bustBox.getCenter(c);
    return p.pos.distanceTo(A.FACE);
  };
  var qBase = new T.Quaternion(), qJ = new T.Quaternion(), eJ = new T.Euler(0, 0, 0, 'YXZ');
  var poseKey = '';
  function placeCam(s) {
    var k = s.camH + '|' + s.dist + '|' + s.focal + '|' + (s.preset === 'studio');
    if (k !== poseKey) {
      poseKey = k;
      var p = pose(s);
      cam.position.copy(p.pos);
      cam.fov = vfov(s.focal); cam.updateProjectionMatrix();
      world.updateMatrixWorld(true);
      var a = p.aim.clone(); world.localToWorld(a);
      cam.lookAt(a);
      qBase.copy(cam.quaternion);
    }
  }

  /* ---------- la lumière ---------- */
  // direction vers le soleil, dans le repère du jardin (l'appareil regarde vers -z)
  var SUN_DIRS = {
    face: { az: -25, el: 38 },     // soleil dans le dos du photographe
    cote: { az: 72, el: 30 },      // de côté, trois quarts
    contre: { az: 152, el: 13 }    // derrière le buste, vers l'objectif
  };
  function sunLocal(angle) {
    var d = SUN_DIRS[angle] || SUN_DIRS.cote, a = d.az * Math.PI / 180, e = d.el * Math.PI / 180;
    return new T.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
  }
  function sunWorld(angle) { return sunLocal(angle).applyAxisAngle(new T.Vector3(0, 1, 0), world.rotation.y); }

  /* ---------- shaders ---------- */
  var VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
  var DEPTH_FN = [
    'uniform float cNear; uniform float cFar;',
    'float distM(float d){ float z=d*2.0-1.0; return (2.0*cNear*cFar)/(cFar+cNear-z*(cFar-cNear)); }'
  ].join('\n');
  var COC_FN = [
    'uniform float uN; uniform float uFocus; uniform float uF; uniform vec2 res;',
    'float cocPx(float dm){ float f=uF; float s=min(uFocus,1e5)*1000.0; float D=min(dm,1e5)*1000.0;',
    '  return (f*f/(uN*(s-f)))*abs(D-s)/D/36.0*res.x; }'
  ].join('\n');

  function makeMaterials() {
    mats.accum = new T.ShaderMaterial({
      uniforms: { tPrev: { value: null }, tNew: { value: null }, w: { value: 1 } },
      vertexShader: VS,
      fragmentShader: 'uniform sampler2D tPrev,tNew; uniform float w; varying vec2 vUv; void main(){ gl_FragColor=texture2D(tPrev,vUv)+texture2D(tNew,vUv)*w; }',
      depthTest: false, depthWrite: false
    });
    mats.scale = new T.ShaderMaterial({
      uniforms: { tSrc: { value: null }, k: { value: 1 } }, vertexShader: VS,
      fragmentShader: 'uniform sampler2D tSrc; uniform float k; varying vec2 vUv; void main(){ gl_FragColor=texture2D(tSrc,vUv)*k; }',
      depthTest: false, depthWrite: false
    });
    mats.dof = new T.ShaderMaterial({
      defines: { NS: 96 },
      uniforms: { tColor: { value: null }, tDepth: { value: null }, cNear: { value: 0.05 }, cFar: { value: 1200 },
        uN: { value: 2 }, uFocus: { value: 3 }, uF: { value: 50 }, res: { value: new T.Vector2(PW, PH) }, seed: { value: 0 } },
      vertexShader: VS,
      fragmentShader: [
        'uniform sampler2D tColor,tDepth; uniform float seed; varying vec2 vUv;', DEPTH_FN, COC_FN,
        'float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(0.06711056,0.00583715))+seed)); }',
        'void main(){',
        '  float d0=distM(texture2D(tDepth,vUv).x); float r0=min(0.5*cocPx(d0),90.0);',
        '  vec3 acc=texture2D(tColor,vUv).rgb; float ws=1.0;',
        '  if(r0>0.45){',
        '    float a0=ign(gl_FragCoord.xy)*6.2831853;',
        '    for(int i=0;i<NS;i++){',
        '      float fi=(float(i)+0.5)/float(NS); float r=sqrt(fi)*r0; float a=a0+float(i)*2.3999632;',
        '      vec2 suv=vUv+vec2(cos(a),sin(a))*r/res;',
        '      float ds=distM(texture2D(tDepth,suv).x);',
        '      float w=1.0;',
        '      if(ds<d0*0.93){ float rs=0.5*cocPx(ds); w=smoothstep(r-1.0,r+0.25,rs); }',
        '      acc+=texture2D(tColor,suv).rgb*w; ws+=w;',
        '    }',
        '  }',
        '  gl_FragColor=vec4(acc/ws,1.0);',
        '}'
      ].join('\n'),
      depthTest: false, depthWrite: false
    });
    // halo : les hautes lumières qui débordent (seuil, puis flou séparable)
    mats.bright = new T.ShaderMaterial({
      uniforms: { tSrc: { value: null }, k: { value: 1 }, thr: { value: 3.0 } }, vertexShader: VS,
      fragmentShader: 'uniform sampler2D tSrc; uniform float k,thr; varying vec2 vUv; void main(){ vec3 c=texture2D(tSrc,vUv).rgb*k; float l=dot(c,vec3(0.2126,0.7152,0.0722)); gl_FragColor=vec4(c*max(l-thr,0.0)/max(l,1e-4),1.0); }',
      depthTest: false, depthWrite: false
    });
    mats.blur = new T.ShaderMaterial({
      uniforms: { tSrc: { value: null }, dir: { value: new T.Vector2(1, 0) } }, vertexShader: VS,
      fragmentShader: [
        'uniform sampler2D tSrc; uniform vec2 dir; varying vec2 vUv;',
        'void main(){ vec3 a=vec3(0.0); float ws=0.0; for(int i=-12;i<=12;i++){ float x=float(i); float w=exp(-x*x/60.0); a+=texture2D(tSrc,vUv+dir*x).rgb*w; ws+=w; } gl_FragColor=vec4(a/ws,1.0); }'
      ].join('\n'),
      depthTest: false, depthWrite: false
    });
    mats.film = new T.ShaderMaterial({
      uniforms: { tHDR: { value: null }, tHalo: { value: null }, halo: { value: 0 }, expo: { value: 1 }, under: { value: 0 }, over: { value: 0 },
        grain: { value: 0.03 }, gsize: { value: 1 }, seed: { value: 0 }, vig: { value: 0.2 }, bw: { value: 0 }, res: { value: new T.Vector2(PW, PH) },
        ca: { value: 1 }, wb: { value: new T.Vector3(1, 1, 1) }, gam: { value: 1 }, sat: { value: 1 }, lift: { value: 0.01 },
        lo: { value: new T.Vector3(1, 1, 1) }, hi: { value: new T.Vector3(1, 1, 1) }, veil: { value: 0 } },
      vertexShader: VS,
      fragmentShader: [
        'uniform sampler2D tHDR,tHalo; uniform float halo,expo,under,over,grain,gsize,seed,vig,bw,ca,gam,sat,lift,veil; uniform vec3 wb,lo,hi; uniform vec2 res; varying vec2 vUv;',
        'vec3 RRT(vec3 v){ vec3 a=v*(v+0.0245786)-0.000090537; vec3 b=v*(0.983729*v+0.4329510)+0.238081; return a/b; }',
        'vec3 aces(vec3 c){ const mat3 I=mat3(0.59719,0.07600,0.02840,0.35458,0.90834,0.13383,0.04823,0.01566,0.83777);',
        '  const mat3 O=mat3(1.60475,-0.10208,-0.00327,-0.53108,1.10813,-0.07276,-0.07367,-0.00605,1.07602);',
        '  c*=1.0/0.6; c=I*c; c=RRT(c); c=O*c; return clamp(c,0.0,1.0); }',
        'float h12(vec2 p){ vec3 p3=fract(vec3(p.xyx)*0.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }',
        'float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);',
        '  return mix(mix(h12(i),h12(i+vec2(1,0)),f.x),mix(h12(i+vec2(0,1)),h12(i+vec2(1,1)),f.x),f.y); }',
        'vec3 toSRGB(vec3 c){ return mix(c*12.92, 1.055*pow(c,vec3(1.0/2.4))-0.055, step(0.0031308,c)); }',
        'void main(){',
        '  vec2 cc=vUv-0.5; float r2=dot(cc*vec2(1.5,1.0),cc*vec2(1.5,1.0))/0.8125;',
        '  vec2 k=cc*0.0011*ca*r2;',
        '  vec3 c=vec3(texture2D(tHDR,vUv+k).r, texture2D(tHDR,vUv).g, texture2D(tHDR,vUv-k).b);',
        '  float v=1.0-vig*r2; v*=1.0-0.12*r2; c*=max(v,0.0)*expo;',
        // halo : la lumière traverse l'émulsion, se réfléchit sur la base, revient par la couche rouge
        '  c+=veil*vec3(1.0,0.96,0.9);',
        '  c*=wb;',
        '  if(halo>0.0){ vec3 h=texture2D(tHalo,vUv).rgb; float hl=dot(h,vec3(0.3,0.5,0.2)); c+=halo*hl*vec3(1.0,0.12,0.03)*0.6; }',
        // courbe de la pellicule : contraste autour du gris moyen, puis l\'épaule
        '  c=0.18*pow(max(c,vec3(1e-6))/0.18,vec3(gam));',
        '  vec3 t=aces(c);',
        '  float l=dot(t,vec3(0.2126,0.7152,0.0722));',
        '  t=mix(t, mix(vec3(l),t,0.85)*0.92+0.08, over);',
        '  t=mix(t, (mix(vec3(l),t,0.7)*0.9)+vec3(0.03,0.028,0.024), under);',
        '  l=dot(t,vec3(0.2126,0.7152,0.0722));',
        '  t=max(mix(vec3(l),t,sat),0.0);',
        '  t*=mix(lo,hi,smoothstep(0.12,0.85,l));',
        '  t=t*(1.0-lift)+lift*lo;',
        '  if(bw>0.5){ float g=dot(t,vec3(0.24,0.62,0.14)); t=vec3(g); }',
        // le grain : taille et force propres à chaque pellicule, surtout dans les tons moyens
        '  vec2 gp=(gl_FragCoord.xy+seed*17.0)/gsize;',
        '  float n=(vnoise(gp*0.85)+vnoise(gp*1.9+11.0)*0.6+h12(gp)*0.5)/2.1-0.5;',
        '  float mid=0.35+2.6*l*(1.0-l);',
        '  t+= n*grain*mid*(bw>0.5?vec3(1.0):vec3(1.0,0.96,1.05));',
        '  gl_FragColor=vec4(toSRGB(clamp(t,0.0,1.0)),1.0);',
        '}'
      ].join('\n'),
      depthTest: false, depthWrite: false
    });
    mats.logLum = new T.ShaderMaterial({
      uniforms: { tHDR: { value: null }, scale: { value: 1 } },
      vertexShader: VS,
      fragmentShader: 'uniform sampler2D tHDR; uniform float scale; varying vec2 vUv; void main(){ vec3 c=texture2D(tHDR,vUv).rgb*scale; float L=max(dot(c,vec3(0.2126,0.7152,0.0722)),1e-6); gl_FragColor=vec4(clamp((log2(L)+20.0)/32.0,0.0,1.0),0.,0.,1.); }',
      depthTest: false, depthWrite: false
    });
    mats.cocRead = new T.ShaderMaterial({
      uniforms: { tDepth: { value: null }, cNear: { value: 0.05 }, cFar: { value: 1200 }, uN: { value: 2 }, uFocus: { value: 3 }, uF: { value: 50 }, res: { value: new T.Vector2(PW, PH) } },
      vertexShader: VS,
      fragmentShader: ['uniform sampler2D tDepth; varying vec2 vUv;', DEPTH_FN, COC_FN,
        'void main(){ float d=distM(texture2D(tDepth,vUv).x); gl_FragColor=vec4(min(cocPx(d)/64.0,1.0), min(d/25.5,1.0), 0., 1.); }'].join('\n'),
      depthTest: false, depthWrite: false
    });
  }

  /* ---------- la scène ---------- */
  function backdropMaterial() {
    return new T.ShaderMaterial({
      uniforms: { tBack: { value: null }, tEnv: { value: envTex }, crop: { value: new T.Vector4() }, S: { value: 16 },
        sunD: { value: new T.Vector3(0, 1, 0) }, sunOn: { value: 0 }, dusk: { value: 0 } },
      vertexShader: 'varying vec3 vDir; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vDir=w.xyz-cameraPosition; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: [
        'uniform sampler2D tBack,tEnv; uniform vec4 crop; uniform float S,sunOn,dusk; uniform vec3 sunD; varying vec3 vDir;',
        'void main(){ vec3 d=normalize(vDir); float u=atan(d.z,d.x)*0.15915494+0.5; float e=asin(clamp(d.y,-1.0,1.0));',
        '  vec3 env=texture2D(tEnv,vec2(u,e*0.31830989+0.5)).rgb;',
        '  float uu=u>0.5?u-1.0:u; float cu=(uu-crop.x)/(crop.y-crop.x); float ce=(e-crop.z)/(crop.w-crop.z);',
        '  vec3 b=S*pow(texture2D(tBack,vec2(cu,ce)).rgb,vec3(4.0));',
        '  float m=smoothstep(0.0,0.04,cu)*smoothstep(1.0,0.96,cu)*smoothstep(0.0,0.05,ce)*smoothstep(1.0,0.95,ce);',
        '  vec3 c=mix(env,b,m);',
        // le disque du soleil et son auréole (0,27° de rayon apparent)
        '  float k=max(dot(d,sunD),0.0);',
        '  c+=sunOn*(step(0.99999,k)*4000.0+pow(k,2000.0)*30.0+pow(k,120.0)*1.5)*vec3(1.0,0.95,0.85);',
        // le soir : un ciel bleu nuit, les arbres en silhouette
        '  float lum=dot(c,vec3(0.2126,0.7152,0.0722));',
        '  vec3 night=vec3(0.05,0.08,0.16)*(0.15+0.85*smoothstep(-0.05,0.35,e))*0.004+lum*0.0006*vec3(0.5,0.6,1.0);',
        '  c=mix(c,night,dusk);',
        '  gl_FragColor=vec4(c,1.0); }'
      ].join('\n'),
      side: T.BackSide, depthWrite: false, depthTest: false
    });
  }

  function leafyShadowTexture() {
    var c = document.createElement('canvas'); c.width = c.height = 512;
    var g = c.getContext('2d'), rnd = mulberry(7);
    g.fillStyle = '#000'; g.fillRect(0, 0, 512, 512);
    g.fillStyle = '#fff';
    g.beginPath(); g.arc(256, 256, 215, 0, 6.3); g.fill();
    for (var i = 0; i < 700; i++) {
      var a = rnd() * 6.283, rr = 200 + rnd() * 50, x = 256 + Math.cos(a) * rr, y = 256 + Math.sin(a) * rr;
      g.beginPath(); g.ellipse(x, y, 7 + rnd() * 16, 5 + rnd() * 10, rnd() * 3, 0, 6.3); g.fill();
    }
    g.fillStyle = '#000';
    for (i = 0; i < 26; i++) { g.beginPath(); g.arc(80 + rnd() * 352, 80 + rnd() * 352, 1 + rnd() * 2.2, 0, 6.3); g.fill(); }
    return new T.CanvasTexture(c);
  }

  // l'équirectangulaire tourné, pour que le ciel lumineux suive le soleil
  function rotatedEnv(src, dphi) {
    var img = src.image, w = img.width, h = img.height, d = img.data, out = new d.constructor(d.length);
    var sh = Math.round(dphi / (2 * Math.PI) * w);
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var sx = ((x - sh) % w + w) % w, o = (y * w + x) * 4, so = (y * w + sx) * 4;
      out[o] = d[so]; out[o + 1] = d[so + 1]; out[o + 2] = d[so + 2]; out[o + 3] = d[so + 3];
    }
    var t = new T.DataTexture(out, w, h, T.RGBAFormat, src.type);
    t.encoding = src.encoding; t.flipY = src.flipY; t.minFilter = t.magFilter = T.LinearFilter; t.generateMipmaps = false;
    t.mapping = T.EquirectangularReflectionMapping; t.needsUpdate = true;
    return t;
  }

  function buildScene(models) {
    scene = new T.Scene();
    world = new T.Group(); scene.add(world);
    var phi = (meta.view_u - 0.5) * 2 * Math.PI, dir = new T.Vector3(Math.cos(phi), 0, Math.sin(phi));
    world.rotation.y = Math.atan2(-dir.x, -dir.z);
    world.updateMatrixWorld(true);

    cam = new T.PerspectiveCamera(vfov(50), PW / PH, 0.05, 1200);
    world.add(cam);

    // sol : gravier, assez grand pour reculer jusqu'à 8 m au 135 mm
    var rep = [16, 16];
    var gm = new T.MeshStandardMaterial({
      map: loadTex('assets/textures/bicolour_gravel_diff.jpg', true, rep),
      normalMap: loadTex('assets/textures/bicolour_gravel_nor.jpg', false, rep),
      roughnessMap: loadTex('assets/textures/bicolour_gravel_arm.jpg', false, rep),
      aoMap: loadTex('assets/textures/bicolour_gravel_arm.jpg', false, rep),
      roughness: 1, metalness: 0
    });
    var gg = new T.PlaneGeometry(40, 40); gg.setAttribute('uv2', gg.attributes.uv);
    var ground = new T.Mesh(gg, gm); ground.rotation.x = -Math.PI / 2; ground.position.z = -6; ground.receiveShadow = true;
    world.add(ground); garden.push(ground);

    person = buildPerson(models.head);
    person.position.set(0.32, 0, SUBJECT_Z); person.rotation.y = PERSON_ROT.jardin;
    world.add(person);
    measurePerson();

    var wrep = [5, 0.6];
    var wm = new T.MeshStandardMaterial({
      map: loadTex('assets/textures/old_stone_wall_diff.jpg', true, wrep),
      normalMap: loadTex('assets/textures/old_stone_wall_nor.jpg', false, wrep),
      roughnessMap: loadTex('assets/textures/old_stone_wall_arm.jpg', false, wrep),
      roughness: 1
    });
    var wall = new T.Mesh(new T.BoxGeometry(16, 1.62, 0.45), wm);
    wall.position.set(0, 0.81, -9.6); shadows(wall, true, true); world.add(wall); garden.push(wall);

    var rnd = mulberry(3);
    var ferns = []; models.fern.traverse(function (c) { if (c.isMesh) ferns.push(c); });
    for (var i = 0; i < 16; i++) {
      var f = ferns[i % ferns.length].clone();
      f.position.set(-6.2 + i * 0.8 + rnd() * 0.35, 0, -9.0 - rnd() * 0.25);
      f.rotation.y = rnd() * 6.28; f.scale.setScalar(1.6 + rnd() * 0.9);
      shadows(f, true, true); world.add(f); garden.push(f);
    }
    ferns.forEach(function (m) { m.material.side = T.DoubleSide; });

    var bench = models.bench; bench.position.set(-1.45, 0, -6.4); bench.rotation.y = 0.3; shadows(bench, true, true); world.add(bench); garden.push(bench);
    var plant = models.plant; plant.position.set(-0.35, 0, -5.6); plant.scale.setScalar(1.25); plant.rotation.y = 1.2; shadows(plant, true, true); world.add(plant); garden.push(plant);
    plant.traverse(function (c) { if (c.isMesh && c.material.alphaTest) c.material.side = T.DoubleSide; });
    var plant2 = plant.clone(); plant2.position.set(1.55, 0, -6.6); plant2.rotation.y = -0.6; plant2.scale.setScalar(1.05); world.add(plant2); garden.push(plant2);

    // le lampadaire du jardin : éteint le jour, la seule lumière le soir
    lamp = new T.Group(); lamp.position.set(-0.72, 0, -2.45); lamp.visible = false; world.add(lamp);
    var metal = new T.MeshStandardMaterial({ color: 0x23221f, metalness: 0.7, roughness: 0.45 });
    var pole = new T.Mesh(new T.CylinderGeometry(0.026, 0.038, 1.86, 16), metal); pole.position.y = 0.93; lamp.add(pole);
    var foot = new T.Mesh(new T.CylinderGeometry(0.09, 0.12, 0.14, 20), metal); foot.position.y = 0.07; lamp.add(foot);
    var collar = new T.Mesh(new T.CylinderGeometry(0.05, 0.035, 0.08, 16), metal); collar.position.y = 1.88; lamp.add(collar);
    globe = new T.Mesh(new T.SphereGeometry(0.12, 32, 16), new T.MeshStandardMaterial({ color: 0xefe9dd, roughness: 0.25, emissive: 0xffd2a0, emissiveIntensity: 0 }));
    globe.position.y = 2.02; lamp.add(globe);
    shadows(lamp, true, false); globe.castShadow = false;
    // ampoule à incandescence, environ 3200 K (rouge 1, vert 0,56, bleu 0,25 en linéaire)
    lampLight = new T.PointLight(0xffffff, 0, 0, 2); lampLight.color.setRGB(1, 0.56, 0.25); lampLight.position.set(0, 2.02, 0); lamp.add(lampLight);

    // ombres de contact
    var blob = (function () {
      var c = document.createElement('canvas'); c.width = c.height = 128; var g = c.getContext('2d');
      var gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.45, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c);
    })();
    function decal(x, z, sx, sz, op, rot) {
      var m = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: blob, color: 0x000000, transparent: true, opacity: op, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.rotation.z = rot || 0; m.scale.set(sx, sz, 1); m.position.set(x, 0.004, z); m.renderOrder = 1; world.add(m); garden.push(m);
    }
    decal(0.32, SUBJECT_Z, 0.55, 0.55, 0.6);
    decal(-0.35, -5.6, 1.0, 1.0, 0.7); decal(1.55, -6.6, 0.85, 0.85, 0.7);
    decal(-1.45, -6.4, 1.6, 0.75, 0.5, 0.3);
    for (i = 0; i < 12; i++) decal(-7 + i * 1.3, -9.25, 2.2, 0.9, 0.55);
    for (i = 0; i < 26; i++) decal(-6 + rnd() * 12, -3.5 - rnd() * 6, 1 + rnd() * 2.5, 0.6 + rnd() * 1.6, 0.08 + rnd() * 0.12, rnd() * 3);

    ball = new T.Group(); var fb = models.ball; fb.position.set(0, -0.11, 0); ball.add(fb); shadows(ball, true, true);
    ball.visible = false; world.add(ball);

    backdrop = new T.Mesh(new T.SphereGeometry(500, 64, 32), backdropMaterial());
    backdrop.frustumCulled = false; backdrop.renderOrder = -1;
    scene.add(backdrop);

    sun = new T.DirectionalLight(0xfff2e0, meta.sunIntensity);
    sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
    var sc = sun.shadow.camera; sc.left = -9; sc.right = 9; sc.top = 9; sc.bottom = -9; sc.near = 1; sc.far = 80;
    sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.015;
    scene.add(sun); scene.add(sun.target);
    var target = new T.Vector3(0, 1, -5); world.localToWorld(target); sun.target.position.copy(target);

    // le réflecteur : un panneau blanc mat qui renvoie le soleil dans les ombres
    refl = new T.RectAreaLight(0xffffff, 0, 0.9, 0.9);
    world.add(refl);

    // la nuit : un peu de ciel bleu, presque rien
    hemi = new T.HemisphereLight(0x5f78b8, 0x0a0a0a, 0); scene.add(hemi);

    var om = new T.MeshBasicMaterial({ alphaMap: leafyShadowTexture(), alphaTest: 0.5, colorWrite: false, depthWrite: false, side: T.DoubleSide });
    occluder = new T.Mesh(new T.PlaneGeometry(17, 17), om);
    occluder.castShadow = true; occluder.visible = false;
    world.add(occluder);
    buildStudio();
  }

  /* ---------- la personne : une tête scannée sur un buste de mannequin en tissu ---------- */
  // Tête : « Infinite, 3D Head Scan » de Lee Perry-Smith (CC BY 3.0), via les exemples three.js. Le maillage
  // va du sommet du crâne (y = 3,97) à la naissance des épaules (y = −3,97), visage vers +z.
  var HEAD_S = 0.047, HEAD_Y = 1.47;            // échelle (unités du scan → m), hauteur du centre du scan
  var PERSON_ROT = { jardin: -0.35, studio: 0 };
  var person, personUpper, headMesh;
  A.FACE = new T.Vector3();                     // centre du visage (entre les yeux), repère du jardin
  function buildPerson(head) {
    var g = new T.Group(), up = new T.Group(); g.add(up);
    var skin = new T.MeshStandardMaterial({
      map: loadTex('assets/models/lee_perry_smith/Map-COL.jpg', true),

      roughness: 0.52, metalness: 0
    });
    head.traverse(function (c) { if (c.isMesh) { headMesh = c; c.material = skin; } });
    head.scale.setScalar(HEAD_S); head.position.set(0, HEAD_Y, 0.0);
    up.add(head);
    var cloth = new T.MeshStandardMaterial({ color: 0x302f2d, roughness: 0.97, metalness: 0, side: T.DoubleSide });
    // le buste du mannequin, comme un pull à col rond : un dôme pour les épaules, puis le torse
    var prof = [[0.075, 0.07], [0.14, 0.09], [0.185, 0.11], [0.212, 0.13], [0.226, 0.17], [0.222, 0.24], [0.2, 0.4], [0.176, 0.55]];
    var torso = new T.Mesh(new T.LatheGeometry(prof.map(function (p) { return new T.Vector2(p[0], -p[1]); }).reverse(), 48), cloth);
    torso.scale.set(1, 1, 0.6); torso.position.set(0, HEAD_Y + 0.0, -0.02); up.add(torso);
    var lid = new T.Mesh(new T.CircleGeometry(0.075, 32), cloth); lid.rotation.x = -Math.PI / 2; lid.scale.set(1, 0.6, 1); lid.position.set(0, HEAD_Y - 0.07, -0.02); up.add(lid);
    // le pied du mannequin : une tige et un socle rond
    var steel = new T.MeshStandardMaterial({ color: 0x2a2a28, metalness: 0.6, roughness: 0.45 });
    var pole = new T.Mesh(new T.CylinderGeometry(0.018, 0.018, HEAD_Y - 0.55, 16), steel); pole.position.y = (HEAD_Y - 0.55) / 2; g.add(pole);
    var foot = new T.Mesh(new T.CylinderGeometry(0.16, 0.19, 0.04, 40), steel); foot.position.y = 0.02; g.add(foot);
    shadows(g, true, true);
    personUpper = up;
    return g;
  }
  // la boîte du sujet (tête et épaules) et le centre du visage, dans le repère du jardin
  function measurePerson() {
    world.updateMatrixWorld(true);
    var inv = new T.Matrix4().copy(world.matrixWorld).invert();
    bustBox.setFromObject(personUpper); bustBox.applyMatrix4(inv);
    var f = new T.Vector3(0, 1.75, 1.9);                    // entre les yeux, en unités du scan
    headMesh.localToWorld(f); A.FACE.copy(f.applyMatrix4(inv));
  }
  function setPersonRot(r) { if (person.rotation.y !== r) { person.rotation.y = r; measurePerson(); } }

  function placeBall(x) {
    var s = 2.6;
    ball.position.set(x, 1.22 + 0.28 * (1 - (x / s) * (x / s)), BALL_Z);
    ball.rotation.z = -x / 0.11;
  }

  /* ---------- le studio : fond gris uni, sources posées par l'élève ---------- */
  // Plan d'éclairage : x vers la droite de l'image, z vers l'appareil, en mètres depuis le visage ; y = hauteur au sol.
  var PAPER_Z = -2.6;          // le fond papier, derrière le sujet
  A.LIGHT_TYPES = {
    // size : côté de la surface qui éclaire (m) ; angle : demi-ouverture du faisceau ; k : éclairement à 1,5 m, en part du soleil
    nue: { size: 0.03, angle: 0.7, pen: 0.25, k: 0.05 },
    softbox: { size: 0.55, angle: 1.15, pen: 0.85, k: 0.05 },
    dish: { size: 0.3, angle: 0.85, pen: 0.5, k: 0.05 },
    reflecteur: { size: 0.8, angle: 1.3, pen: 1, k: 0 },
    fond: { size: 0.1, angle: 0.5, pen: 0.8, k: 0.04 }
  };
  var MAXL = 6;
  function buildStudio() {
    var g = new T.Group(); g.visible = false; g.position.set(0.32, 0, SUBJECT_Z); world.add(g);
    var pm = new T.MeshStandardMaterial({ color: 0x8e8e8a, roughness: 1, metalness: 0, side: T.DoubleSide });
    var W = 10, r = 0.8;
    var floor = new T.Mesh(new T.PlaneGeometry(W, 9), pm); floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, PAPER_Z + r + 4.5);
    var wall = new T.Mesh(new T.PlaneGeometry(W, 5), pm); wall.position.set(0, r + 2.5, PAPER_Z);
    var cove = new T.Mesh(new T.CylinderGeometry(r, r, W, 24, 1, true, Math.PI, Math.PI / 2), pm);
    cove.rotation.z = Math.PI / 2; cove.position.set(0, r, PAPER_Z + r);
    [floor, wall, cove].forEach(function (m) { m.receiveShadow = true; g.add(m); });
    var pool = [];
    for (var i = 0; i < MAXL; i++) {
      var sp = new T.SpotLight(0xffffff, 0, 0, 0.8, 0.5, 2);
      sp.castShadow = true; sp.shadow.mapSize.set(2048, 2048); sp.shadow.bias = -0.0004; sp.shadow.normalBias = 0.02;
      sp.shadow.camera.near = 0.1; sp.shadow.camera.far = 15; sp.visible = false;
      var tg = new T.Object3D(); g.add(tg); sp.target = tg; g.add(sp);
      pool.push({ sp: sp, tg: tg, base: new T.Vector3(), size: 0 });
    }
    studioRig = { g: g, pool: pool };
  }
  // la face du sujet dans le repère du studio
  function faceLocal() { return A.FACE.clone().sub(studioRig.g.position); }
  function lightTarget(l, f) { return l.type === 'fond' ? new T.Vector3(l.x * 0.5 + f.x, f.y - 0.25, PAPER_Z) : f.clone(); }
  function placeStudioLights(list) {
    var f = faceLocal(), pool = studioRig.pool, sunI = meta.sunIntensity, em = [];
    list = (list || []).slice(0, MAXL);
    pool.forEach(function (q, i) {
      var l = list[i];
      q.sp.visible = !!l; q.sp.intensity = 0; if (!l) return;
      var ty = A.LIGHT_TYPES[l.type] || A.LIGHT_TYPES.softbox;
      q.base.set(f.x + l.x, l.y, f.z + l.z); q.sp.position.copy(q.base); q.size = ty.size;
      q.tg.position.copy(lightTarget(l, f)); q.sp.angle = ty.angle; q.sp.penumbra = ty.pen;
      q.sp.shadow.focus = Math.min(1, 0.36 / ty.angle);   // la carte d'ombre serrée sur le sujet : sinon l'ombre du nez se perd
      if (l.type !== 'reflecteur') { q.sp.intensity = sunI * ty.k * 2.25; em.push(q); }
    });
    // le réflecteur ne produit rien : il renvoie (albédo 0,85, 0,6 m²) ce qu'il reçoit des autres sources
    pool.forEach(function (q, i) {
      var l = list[i]; if (!l || l.type !== 'reflecteur') return;
      var n = q.tg.position.clone().sub(q.base).normalize(), E = 0;
      em.forEach(function (e) {
        var v = q.base.clone().sub(e.sp.position), d2 = Math.max(0.05, v.lengthSq()); v.normalize();
        var aim = e.tg.position.clone().sub(e.sp.position).normalize();
        var cone = Math.acos(Math.min(1, Math.max(-1, aim.dot(v)))) < e.sp.angle ? 1 : 0;
        E += e.sp.intensity * cone * Math.max(0, -n.dot(v)) / d2;
      });
      q.sp.intensity = 0.85 * E * 0.6 / Math.PI;
    });
  }
  // une source a une taille : à chaque pose accumulée, sa position est tirée au hasard sur sa surface (ombres douces vraies)
  function jitterStudio(j) {
    var up = new T.Vector3(0, 1, 0);
    studioRig.pool.forEach(function (q, i) {
      if (!q.sp.visible) return;
      var dir = q.tg.position.clone().sub(q.base).normalize();
      var u = new T.Vector3().crossVectors(dir, up); if (u.lengthSq() < 1e-4) u.set(1, 0, 0); u.normalize();
      var v = new T.Vector3().crossVectors(u, dir);
      q.sp.position.copy(q.base).addScaledVector(u, (j[2 * i] - 0.5) * q.size).addScaledVector(v, (j[2 * i + 1] - 0.5) * q.size);
    });
  }
  function unjitterStudio() { studioRig.pool.forEach(function (q) { q.sp.position.copy(q.base); }); }

  // les schémas connus : azimut a (degrés depuis l'axe de l'appareil, + vers la droite de l'image), distance d, hauteur dy au-dessus des yeux
  A.SCHEMES = {
    papillon: [{ type: 'dish', a: 0, d: 1.1, dy: 0.6 }],
    loop: [{ type: 'dish', a: 38, d: 1.4, dy: 0.45 }],
    rembrandt: [{ type: 'dish', a: 58, d: 1.4, dy: 0.7 }],
    split: [{ type: 'softbox', a: 90, d: 1.3, dy: 0.05 }],
    clamshell: [{ type: 'dish', a: 0, d: 1.05, dy: 0.55 }, { type: 'reflecteur', a: 0, d: 0.75, dy: -0.5 }],
    contour: [{ type: 'nue', a: 135, d: 1.1, dy: 0.35 }, { type: 'nue', a: -135, d: 1.1, dy: 0.35 }, { type: 'reflecteur', a: 0, d: 0.9, dy: -0.3 }]
  };
  A.SCHEME_KEYS = ['papillon', 'loop', 'rembrandt', 'split', 'clamshell', 'contour'];
  A.fromPolar = function (o) {
    var a = o.a * Math.PI / 180;
    return { type: o.type, x: Math.round(Math.sin(a) * o.d * 100) / 100, z: Math.round(Math.cos(a) * o.d * 100) / 100, y: Math.round((A.FACE.y + o.dy) * 100) / 100 };
  };
  A.toPolar = function (l) { return { a: Math.atan2(l.x, l.z) * 180 / Math.PI, d: Math.hypot(l.x, l.z), dy: l.y - A.FACE.y }; };
  A.schemeLights = function (name) { return (A.SCHEMES[name] || []).map(A.fromPolar); };
  // reconnaître un schéma d'après la place des sources : c'est la géométrie qui définit chaque schéma
  A.classify = function (list) {
    var em = (list || []).filter(function (l) { return l.type !== 'reflecteur' && l.type !== 'fond'; });
    if (!em.length) return { nom: null, rim: false };
    var pol = em.map(function (l) { var p = A.toPolar(l); p.E = A.LIGHT_TYPES[l.type].k * 2.25 / Math.max(0.1, p.d * p.d + p.dy * p.dy); p.l = l; return p; });
    var rim = pol.some(function (p) { return Math.abs(p.a) > 110; });
    var front = pol.filter(function (p) { return Math.abs(p.a) <= 110; });
    if (!front.length) return { nom: 'contour', rim: true, key: pol[0] };
    var key = front.sort(function (p, q) { return q.E - p.E; })[0], a = Math.abs(key.a), e = Math.atan2(key.dy, key.d) * 180 / Math.PI;
    var below = (list || []).some(function (l) { var p = A.toPolar(l); return l !== key.l && p.dy < -0.15 && Math.abs(p.a) < 45; });
    var nom = null;
    if (a < 22 && e > 12) nom = below ? 'clamshell' : 'papillon';
    else if (a >= 20 && a <= 46 && e > 5) nom = 'loop';
    else if (a > 46 && a <= 72 && e > 12) nom = 'rembrandt';
    else if (a > 72 && a <= 110 && Math.abs(e) < 25) nom = 'split';
    return { nom: nom, rim: rim, key: key, az: a, el: e };
  };

  /* ---------- appliquer une configuration de lumière ---------- */
  var litMats = null, cfgKey = '';
  function lightsKey(s) { return s.preset === 'studio' ? JSON.stringify(s.lights || []) : ''; }
  function applyConfig(s) {
    var studio = s.preset === 'studio';
    setPersonRot(studio ? PERSON_ROT.studio : PERSON_ROT.jardin);
    placeCam(s);
    var k = s.preset + '|' + s.angle + '|' + (s.reflector ? 1 : 0) + '|' + lightsKey(s);
    if (k === cfgKey) return;
    cfgKey = k; shadowDirty = true;
    if (!litMats) { litMats = []; world.traverse(function (c) { if (c.isMesh && c.material && c.material.isMeshStandardMaterial && litMats.indexOf(c.material) < 0) litMats.push(c.material); }); }
    garden.forEach(function (o) { o.visible = !studio; });
    studioRig.g.visible = studio; backdrop.visible = !studio;
    if (studio) {
      sun.intensity = 0; scene.environment = null; refl.intensity = 0; occluder.visible = false;
      lampLight.intensity = 0; globe.material.emissiveIntensity = 0; lamp.visible = false;
      litMats.forEach(function (m) { m.envMapIntensity = 0; });
      hemi.color.setHex(0xffffff); hemi.groundColor.setHex(0x8e8e8a); hemi.intensity = meta.sunIntensity * 0.0012;   // le rebond du studio, très faible
      placeStudioLights(s.lights);
      A.sunDir = new T.Vector3(0, 1, 0);
      return;
    }
    hemi.color.setHex(0x5f78b8); hemi.groundColor.setHex(0x0a0a0a);
    studioRig.pool.forEach(function (q) { q.sp.visible = false; });
    var night = s.preset === 'soir', shade = s.preset === 'ombre';
    var sd = sunWorld(s.angle); A.sunDir = sd;
    var target = sun.target.position;
    sun.position.copy(target).addScaledVector(sd, 40);
    sun.intensity = night ? 0 : meta.sunIntensity;
    scene.environment = pmrem[s.angle];
    litMats.forEach(function (m) { m.envMapIntensity = night ? 0 : shade ? 0.12 : 1; });
    hemi.intensity = night ? 0.0007 : 0;
    lampLight.intensity = night ? 0.16 : 0;
    globe.material.emissiveIntensity = night ? 0.9 : 0;
    lamp.visible = night;   // le lampadaire, posé pour la nuit
    var bu = backdrop.material.uniforms;
    bu.sunD.value.copy(sd); bu.sunOn.value = (s.preset === 'soleil') ? 1 : 0; bu.dusk.value = night ? 1 : 0;
    // l'ombre d'un arbre hors champ
    occluder.visible = shade;
    var hit = new T.Vector3(0, 1.0, -6.0); world.localToWorld(hit);
    var c3 = hit.clone().addScaledVector(sd, 4.5 / Math.max(sd.y, 0.2));
    world.worldToLocal(c3); occluder.position.copy(c3); occluder.rotation.set(-Math.PI / 2, 0, 0);
    // le réflecteur, à 1 m du buste du côté de l'ombre, hors du cadre
    var sl = sunLocal(s.angle);
    var side = sl.x >= 0 ? -1 : 1;
    var rp = new T.Vector3(0.32 + side * 0.85, 1.25, SUBJECT_Z + 0.75);
    if (s.angle === 'contre') rp.set(0.0, 1.0, SUBJECT_Z + 1.0);
    if (s.angle === 'face') rp.set(0.32 + side * 0.9, 1.1, SUBJECT_Z - 0.2);
    refl.position.copy(rp);
    refl.lookAt(world.localToWorld(new T.Vector3(0.32, 1.45, SUBJECT_Z)));
    var nrm = new T.Vector3(0.32, 1.45, SUBJECT_Z).sub(rp).normalize();
    var cosI = Math.max(0, nrm.dot(sl));            // le soleil frappe la face blanche, tournée vers le buste
    var on = s.reflector && s.preset === 'soleil';
    refl.intensity = on ? meta.sunIntensity * Math.max(cosI, 0.35) * 0.85 / Math.PI * 1.0 : 0;
  }

  // tirage stratifié sur la surface de chaque source (grille n points, décalée par source)
  function jit12(rnd, i, n) {
    var g = Math.ceil(Math.sqrt(n)), out = [];
    for (var k = 0; k < MAXL; k++) { var c = (i * 7 + k * 3) % (g * g); out.push(((c % g) + rnd()) / g, (Math.floor(c / g) + rnd()) / g); }
    return out;
  }
  /* ---------- rendus ---------- */
  function renderHDR(target, s, opt) {
    opt = opt || {};
    applyConfig(s);
    ball.visible = !!s.ball && opt.ballX !== undefined;
    if (ball.visible) { placeBall(opt.ballX); shadowDirty = true; }
    var w = target.width, h = target.height;
    cam.aspect = w / h;
    if (opt.jx || opt.jy) cam.setViewOffset(w, h, opt.jx || 0, opt.jy || 0, w, h); else cam.clearViewOffset();
    cam.updateProjectionMatrix();
    eJ.set(opt.pitch || 0, opt.yaw || 0, 0, 'YXZ'); qJ.setFromEuler(eJ);
    cam.quaternion.copy(qBase).multiply(qJ);
    if (opt.sunJ) {
      var p = sun.target.position.clone().addScaledVector(A.sunDir, 40);
      p.x += opt.sunJ[0]; p.z += opt.sunJ[1]; sun.position.copy(p); shadowDirty = true;
    }
    cam.updateMatrixWorld(true);
    backdrop.position.setFromMatrixPosition(cam.matrixWorld);
    var jit = opt.areaJ && s.preset === 'studio';
    if (jit) { jitterStudio(opt.areaJ); shadowDirty = true; }
    if (shadowDirty) { R.shadowMap.needsUpdate = true; shadowDirty = !!opt.sunJ || jit; }
    R.setRenderTarget(target);
    R.render(scene, cam);
    if (opt.sunJ) { sun.position.copy(sun.target.position).addScaledVector(A.sunDir, 40); }
    if (jit) unjitterStudio();
    cam.clearViewOffset();
  }

  function readBuf(target) {
    var w = target.width, h = target.height, buf = new Uint8Array(w * h * 4);
    R.readRenderTargetPixels(target, 0, 0, w, h, buf); return buf;
  }
  function readLogLum(src, scale, weightFn) {
    mats.logLum.uniforms.tHDR.value = src.texture; mats.logLum.uniforms.scale.value = scale || 1;
    pass(mats.logLum, rtRead);
    var w = rtRead.width, h = rtRead.height, buf = readBuf(rtRead);
    var s = 0, ws = 0;
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var u = (x + 0.5) / w - 0.5, v = (y + 0.5) / h - 0.5;
      var wt = weightFn ? weightFn(u, v) : 1;
      s += (buf[(y * w + x) * 4] / 255 * 32 - 20) * wt; ws += wt;
    }
    return s / ws;
  }
  function centerWeight(u, v) { return 0.4 + 2.2 * Math.exp(-(u * u * 2.25 + v * v) / 0.035); }

  // posemètre : ce que mesure l'appareil dans cette configuration, en IL par rapport au plein soleil de référence
  var REF = { preset: 'soleil', angle: 'cote', reflector: false, camH: 'oeil', dist: 3, focal: 50 };
  function meterKey(s) { return [s.preset, s.angle, s.reflector ? 1 : 0, s.camH, s.dist, s.focal, lightsKey(s)].join('|'); }
  function meterRaw(s) {
    var k = meterKey(s);
    if (meterCache[k] === undefined) {
      var ms = { preset: s.preset, angle: s.angle, reflector: s.reflector, camH: s.camH, dist: s.dist, focal: s.focal, lights: s.lights, ball: false };
      renderHDR(rtMeter, ms, {});
      if (s.preset === 'studio') {
        // au studio, on mesure la lumière sur le visage (comme une cellule à main posée sous le menton) ;
        // la peau claire se place un cran au-dessus du gris moyen
        var fp = A.FACE.clone(); world.localToWorld(fp); fp.project(cam);
        var fu = fp.x / 2, fv = fp.y / 2;
        meterCache[k] = readLogLum(rtMeter, 1, function (u, v) { return Math.exp(-((u - fu) * (u - fu) * 2.25 + (v - fv) * (v - fv)) / 0.003); }) - 1;
      } else meterCache[k] = readLogLum(rtMeter, 1, centerWeight);
    }
    return meterCache[k];
  }
  function meterOffset(s) { return meterRaw(s) - logRef; }
  A.meterOffset = meterOffset;

  function dofTo(color, depth, target, s, ns, seed, band) {
    var u = mats.dof.uniforms;
    u.tColor.value = color.texture; u.tDepth.value = depth.depthTexture;
    u.uN.value = s.N; u.uFocus.value = s.focus; u.uF.value = s.focal; u.res.value.set(target.width, target.height); u.seed.value = seed || 0;
    if (mats.dof.defines.NS !== ns) { mats.dof.defines.NS = ns; mats.dof.needsUpdate = true; }
    if (band) { target.scissor.set(0, band[0], target.width, band[1] - band[0]); target.scissorTest = true; }
    pass(mats.dof, target);
    target.scissorTest = false;
  }

  function haloFrom(src, k) {
    mats.bright.uniforms.tSrc.value = src.texture; mats.bright.uniforms.k.value = k;
    pass(mats.bright, rtH1);
    for (var i = 0; i < 2; i++) {
      mats.blur.uniforms.tSrc.value = rtH1.texture; mats.blur.uniforms.dir.value.set(1 / rtH1.width, 0); pass(mats.blur, rtH2);
      mats.blur.uniforms.tSrc.value = rtH2.texture; mats.blur.uniforms.dir.value.set(0, 1 / rtH1.height); pass(mats.blur, rtH1);
    }
    return rtH1;
  }

  function filmToScreen(src, w, h, o) {
    var u = mats.film.uniforms, F = o.filmDef || A.FILMS.portra;
    u.tHDR.value = src.texture; u.expo.value = o.expo; u.under.value = o.under || 0; u.over.value = o.over || 0;
    u.grain.value = o.grain !== undefined ? o.grain : F.grain; u.gsize.value = F.gsize * (w / PW < 0.6 ? 0.7 : 1);
    u.seed.value = o.seed || 0; u.vig.value = o.vig; u.bw.value = F.bw;
    u.res.value.set(w, h); u.ca.value = o.ca === undefined ? 1 : o.ca;
    var wb = o.wb || [1, 1, 1];
    u.wb.value.set(wb[0] * F.wb[0], wb[1] * F.wb[1], wb[2] * F.wb[2]);
    u.gam.value = F.gamma; u.sat.value = F.sat; u.lift.value = F.lift;
    u.lo.value.set(F.lo[0], F.lo[1], F.lo[2]); u.hi.value.set(F.hi[0], F.hi[1], F.hi[2]);
    u.veil.value = o.veil || 0;
    u.halo.value = 0;
    if (F.halo && !o.noHalo) { u.tHalo.value = haloFrom(src, o.expo).texture; u.halo.value = F.halo; }
    R.setRenderTarget(null);
    R.setViewport(0, 0, w, h);
    quad.material = mats.film; R.render(quadScene, quadCam);
  }

  function vignetteFor(N) { return 0.04 + 0.30 * Math.pow(2 / N, 1.6); }
  // le voile du contre-jour : soleil proche de l'axe, lumière parasite dans l'objectif
  function veilFor(s) {
    if (s.preset !== 'soleil') return 0;
    var fwd = new T.Vector3(0, 0, -1).applyQuaternion(qBase);
    var c = fwd.dot(A.sunDir);
    return Math.max(0, (c - 0.55) / 0.45) * 0.035;
  }
  // la lumière du soir est chaude, l'ombre bleutée ; les pellicules lumière du jour l'enregistrent telle quelle
  function sceneWB(s) { return s.preset === 'studio' ? [1, 1, 1] : s.preset === 'ombre' ? [1.08, 1.0, 0.88] : s.preset === 'soir' ? [1, 1, 1] : [1.02, 1.0, 0.97]; }

  /* ---------- le viseur : toujours à pleine ouverture ---------- */
  A.renderViewfinder = function (canvas, opts) {
    opts = opts || {};
    var s = Object.assign({}, state);
    var N = opts.preview ? s.N : 2;
    var sv = Object.assign({}, s, { N: N });
    renderHDR(rtVfS, s, { ballX: s.ball ? opts.ballX : undefined });
    renderHDR(rtVfD, s, { ballX: s.ball ? opts.ballX : undefined });
    dofTo(rtVfS, rtVfD, rtVfDof, sv, 20, 0);
    var bright = opts.preview ? Math.pow(2 / s.N, 2) : 1;
    var expo = Math.pow(2, -logRef) * 0.18 * bright * Math.pow(2, -meterOffset(s));
    filmToScreen(rtVfDof, VW, VH, { expo: expo, grain: 0, vig: 0.12, ca: 0, wb: sceneWB(s), filmDef: VF_FILM, noHalo: true, veil: veilFor(s) });
    var g = canvas.getContext('2d');
    g.drawImage(R.domElement, 0, PH - VH, VW, VH, 0, 0, canvas.width, canvas.height);
  };
  var VF_FILM = { bw: 0, gamma: 1, sat: 1, lift: 0.01, lo: [1, 1, 1], hi: [1, 1, 1], wb: [1, 1, 1], grain: 0, gsize: 1, halo: 0 };

  /* ---------- la prise de vue ---------- */
  var lastExp = null, shotToken = 0;
  // expose : le négatif latent (HDR + flou), progressif. onDraft reçoit une première version en moins d'une seconde.
  A.shoot = async function (s, opt) {
    opt = opt || {};
    var my = ++shotToken;
    s = Object.assign({}, state, s || {});
    var t = trueT(s.t), N = s.N;
    var rnd = mulberry((opt.seed || Date.now()) & 0xffff);
    applyConfig(s);
    var dSubj = A.subjectDistance(s);
    var xc = -0.42;
    var travel = BALL_SPEED * t;
    var hfovT = 18 / s.focal;
    var ballDist = s.dist + (SUBJECT_Z - BALL_Z);
    var pxPerM = PW / (2 * ballDist * hfovT);
    var ballPx = s.ball ? travel * pxPerM : 0;
    var vf = vfov(s.focal) * Math.PI / 180, radPerPx = vf / PH;
    var omega = 0.02, ang = rnd() * 6.283;
    var shakeRad = omega * t, shakePx = shakeRad / radPerPx;
    var blurPx = Math.max(ballPx, shakePx);
    var n = Math.min(64, Math.max(s.preset === 'studio' ? 25 : 10, Math.ceil(blurPx / 3)));
    var sunR = 0.42;
    renderHDR(rtDepth, s, { ballX: s.ball ? xc : undefined });
    R.setRenderTarget(rtA); R.clear(); R.setRenderTarget(rtB); R.clear();
    var src = rtA, dst = rtB;
    var d = A.delta(s), de = latitude(d), off = meterOffset(s);
    var expoBase = Math.pow(2, -logRef) * 0.18;
    var dev = {
      expo: expoBase * Math.pow(2, de - off), under: Math.min(1, Math.max(0, -d) / 3), over: Math.min(1, Math.max(0, d - 2) / 4),
      vig: vignetteFor(N), wb: sceneWB(s), veil: veilFor(s), underBoost: 1 + Math.max(0, -d) * 0.35
    };
    var drafted = false;
    for (var i = 0; i < n; i++) {
      if (my !== shotToken) return null;
      var tau = (i + rnd()) / n - 0.5;
      var r = Math.sqrt(rnd()) * sunR, a = rnd() * 6.283;
      var sh = shakeRad * (tau + 0.5);
      renderHDR(rtScene, s, {
        ballX: s.ball ? xc + travel * tau : undefined,
        jx: rnd() - 0.5, jy: rnd() - 0.5,
        yaw: Math.cos(ang) * sh + Math.sin(i * 1.7) * sh * 0.08,
        pitch: Math.sin(ang) * sh,
        sunJ: s.preset === 'soleil' ? [Math.cos(a) * r, Math.sin(a) * r] : null,
        areaJ: s.preset === 'studio' ? jit12(rnd, i, n) : null
      });
      mats.accum.uniforms.tPrev.value = src.texture; mats.accum.uniforms.tNew.value = rtScene.texture; mats.accum.uniforms.w.value = 1;
      pass(mats.accum, dst);
      var tmp = src; src = dst; dst = tmp;
      // première version : la moyenne courante, flou rapide
      if (!drafted && (i === 1 || n <= 2) && opt.onDraft) {
        drafted = true;
        mats.scale.uniforms.tSrc.value = src.texture; mats.scale.uniforms.k.value = 1 / (i + 1); pass(mats.scale, rtScene);
        dofTo(rtScene, rtDepth, rtDof, s, 20, rnd());
        opt.onDraft(develop(rtDof, s, dev, rnd() * 100, true));
        await yieldUI();
      }
      if (opt.onProgress) opt.onProgress(0.1 + 0.6 * (i + 1) / n);
      if (i % 2 === 1) await yieldUI();
    }
    if (my !== shotToken) return null;
    mats.scale.uniforms.tSrc.value = src.texture; mats.scale.uniforms.k.value = 1 / n; pass(mats.scale, rtScene);
    // flou final en quatre bandes, l'écran reste vivant entre chaque
    for (var b = 0; b < 4; b++) {
      if (my !== shotToken) return null;
      dofTo(rtScene, rtDepth, rtDof, s, 96, 0.37, [b * PH / 4, (b + 1) * PH / 4]);
      if (opt.onProgress) opt.onProgress(0.7 + 0.075 * (b + 1));
      await yieldUI();
    }
    var measured = readLogLum(rtDof, expoBase * Math.pow(2, d - off), centerWeight) - Math.log2(0.18);
    var reg = regions(rtDof, s, dSubj, expoBase * Math.pow(2, d - off));   // en IL sur le négatif, 0,18 = gris moyen
    var seed = rnd() * 100;
    lastExp = { s: s, dev: dev, seed: seed };
    var out = develop(rtDof, s, dev, seed, false);
    var m = cocStats(s, dSubj);
    if (opt.onProgress) opt.onProgress(1);
    return {
      canvas: out,
      settings: s,
      metrics: Object.assign({ bgCoc: m.bg, subjCoc: m.subj, ballPx: ballPx, shakePx: shakePx, delta: d, measured: measured, dSubj: dSubj,
        bustFrac: bustFrac(s), wallWidth: wallWidth(s) }, reg)
    };
  };

  function develop(srcRT, s, dev, seed, draft) {
    var F = A.FILMS[s.film] || A.FILMS.portra;
    filmToScreen(srcRT, PW, PH, Object.assign({}, dev, { filmDef: F, seed: seed, grain: F.grain * dev.underBoost }));
    var out = document.createElement('canvas'); out.width = draft ? PW / 2 : PW; out.height = draft ? PH / 2 : PH;
    out.getContext('2d').drawImage(R.domElement, 0, 0, PW, PH, 0, 0, out.width, out.height);
    return out;
  }
  // la même vue, développée sur une autre pellicule (exposée juste pour elle)
  A.redevelop = function (film, w) {
    if (!lastExp) return null;
    var s = Object.assign({}, lastExp.s, { film: film });
    var dev = Object.assign({}, lastExp.dev);
    var off = meterOffset(s);
    dev.expo = Math.pow(2, -logRef) * 0.18 * Math.pow(2, -off); dev.under = 0; dev.over = 0; dev.underBoost = 1;
    var F = A.FILMS[film];
    filmToScreen(rtDof, PW, PH, Object.assign({}, dev, { filmDef: F, seed: lastExp.seed, grain: F.grain }));
    var out = document.createElement('canvas'); out.width = w || 750; out.height = Math.round(out.width * PH / PW);
    out.getContext('2d').drawImage(R.domElement, 0, 0, PW, PH, 0, 0, out.width, out.height);
    return out;
  };

  /* ---------- le clip cinéma : quelques images à 24 images/s ---------- */
  A.clip = async function (s, opt) {
    opt = opt || {};
    var my = ++shotToken;
    s = Object.assign({}, state, s || {}, { ball: true });
    if (!clipRT) clipRT = { a: rt(CW, CH, { depth: false }), b: rt(CW, CH, { depth: false }), s: rt(CW, CH), d: rt(CW, CH, { depthTex: true }), o: rt(CW, CH, { depth: false }) };
    var C = clipRT, t = s.t, frames = opt.frames || 18, fps = 24;
    var hfovT = 18 / s.focal, ballDist = s.dist + (SUBJECT_Z - BALL_Z);
    var pxPerM = CW / (2 * ballDist * hfovT);
    var stepPx = BALL_SPEED / fps * pxPerM, blurPx = BALL_SPEED * t * pxPerM;
    var n = Math.min(12, Math.max(1, Math.ceil(blurPx / 3)));
    var d = A.delta(s), de = latitude(d), off = meterOffset(s);
    var dev = { expo: Math.pow(2, -logRef) * 0.18 * Math.pow(2, de - off), under: Math.min(1, Math.max(0, -d) / 3), over: Math.min(1, Math.max(0, d - 2) / 4),
      vig: vignetteFor(s.N), wb: sceneWB(s), veil: veilFor(s), underBoost: 1 };
    var F = A.FILMS[s.film], out = [];
    var x0 = -2.9;
    for (var f = 0; f < frames; f++) {
      if (my !== shotToken) return null;
      var tf = f / fps;
      renderHDR(C.d, s, { ballX: x0 + BALL_SPEED * (tf + t / 2) });
      R.setRenderTarget(C.a); R.clear();
      var src = C.a, dst = C.b;
      for (var i = 0; i < n; i++) {
        var tau = (i + 0.5) / n;
        renderHDR(C.s, s, { ballX: x0 + BALL_SPEED * (tf + tau * t) });
        mats.accum.uniforms.tPrev.value = src.texture; mats.accum.uniforms.tNew.value = C.s.texture; mats.accum.uniforms.w.value = 1 / n;
        pass(mats.accum, dst); var tmp = src; src = dst; dst = tmp;
      }
      dofTo(src, C.d, C.o, s, 16, f * 0.13);
      filmToScreen(C.o, CW, CH, Object.assign({}, dev, { filmDef: F, seed: f * 3.7, grain: F.grain, noHalo: true }));
      var c = document.createElement('canvas'); c.width = CW; c.height = CH;
      c.getContext('2d').drawImage(R.domElement, 0, PH - CH, CW, CH, 0, 0, CW, CH);
      out.push(c);
      if (opt.onProgress) opt.onProgress((f + 1) / frames);
      await yieldUI();
    }
    return { frames: out, fps: fps, metrics: { stepPx: stepPx * PW / CW, blurPx: blurPx * PW / CW, ratio: t * fps, delta: d } };
  };

  /* ---------- les mesures sur le rendu ---------- */
  function bustRect(s) {
    var corners = [], b = bustBox, v = new T.Vector3();
    applyConfig(s); cam.aspect = PW / PH; cam.clearViewOffset(); cam.updateProjectionMatrix();
    cam.quaternion.copy(qBase); cam.updateMatrixWorld(true);
    for (var k = 0; k < 8; k++) {
      v.set(k & 1 ? b.max.x : b.min.x, k & 2 ? b.max.y : b.min.y, k & 4 ? b.max.z : b.min.z);
      world.localToWorld(v); v.project(cam); corners.push(v.clone());
    }
    var xs = corners.map(function (c) { return c.x; }), ys = corners.map(function (c) { return c.y; });
    return { x0: Math.min.apply(null, xs), x1: Math.max.apply(null, xs), y0: Math.min.apply(null, ys), y1: Math.max.apply(null, ys) };
  }
  A.bustRect = function (s) { return bustRect(s || state); };
  function bustFrac(s) { var r = bustRect(s); return (r.y1 - r.y0) / 2; }
  // largeur du mur du fond visible dans le cadre (m)
  function wallWidth(s) { var dw = s.dist + (SUBJECT_Z - -9.6); return 2 * dw * 18 / s.focal; }
  A.wallWidth = function (s) { return wallWidth(s || state); };

  function cocRead(s) {
    var u = mats.cocRead.uniforms;
    u.tDepth.value = rtDepth.depthTexture; u.uN.value = s.N; u.uFocus.value = s.focus; u.uF.value = s.focal; u.res.value.set(PW, PH);
    pass(mats.cocRead, rtRead2);
    return readBuf(rtRead2);
  }
  function cocStats(s, dSubj) {
    var buf = cocRead(s), w = rtRead2.width, h = rtRead2.height, r = bustRect(s);
    var bg = [], subj = [];
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var i = (y * w + x) * 4, coc = buf[i] / 255 * 64, dist = buf[i + 1] / 255 * 25.5;
      var nx = (x + 0.5) / w * 2 - 1, ny = (y + 0.5) / h * 2 - 1;
      if (dist > dSubj + 3.5) bg.push(coc);
      else if (nx > r.x0 && nx < r.x1 && ny > r.y0 && ny < r.y1 && Math.abs(dist - dSubj) < 0.6) subj.push(coc);
    }
    return { bg: med(bg), subj: med(subj) };
  }
  function med(a) { if (!a.length) return 0; a.sort(function (p, q) { return p - q; }); return a[a.length >> 1]; }
  function pct(a, p) { if (!a.length) return 0; a.sort(function (x, y) { return x - y; }); return a[Math.min(a.length - 1, Math.floor(a.length * p))]; }
  // lumière sur le buste (IL) : p10, médiane, p90 ; fond ; part de lointain (ciel et arbres) dans le cadre
  function regions(src, s, dSubj, scale) {
    mats.logLum.uniforms.tHDR.value = src.texture; mats.logLum.uniforms.scale.value = scale || 1;
    pass(mats.logLum, rtRead);
    var L = readBuf(rtRead), D = cocRead(s), w = rtRead.width, h = rtRead.height, r = bustRect(s);
    var bust = [], bg = [], far = 0, tot = 0;
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var i = (y * w + x) * 4, l = L[i] / 255 * 32 - 20, dist = D[i + 1] / 255 * 25.5;
      var nx = (x + 0.5) / w * 2 - 1, ny = (y + 0.5) / h * 2 - 1;
      tot++; if (dist >= 25.4) far++;
      if (nx > r.x0 && nx < r.x1 && ny > r.y0 && ny < r.y1 && Math.abs(dist - dSubj) < 0.6) bust.push(l);
      else if (dist > dSubj + 3) bg.push(l);
    }
    return { bustLo: pct(bust, 0.1), bustMid: pct(bust, 0.5), bustHi: pct(bust, 0.92), bgMid: med(bg), farFrac: far / tot };
  }

  A.state = state;
  A.set = function (o) { Object.assign(state, o); };
  A.ballLoopX = function (time) {
    var period = 1.6, span = 2.6 * 2;
    var p = (time % period) / period;
    return -2.6 + p * span * 1.25;
  };

  A.init = async function () {
    R = new T.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    R.setPixelRatio(1); R.setSize(PW, PH, false);
    R.outputEncoding = T.LinearEncoding; R.toneMapping = T.NoToneMapping;
    R.physicallyCorrectLights = true;
    R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.shadowMap.autoUpdate = false;
    R.autoClear = true;
    if (T.RectAreaLightUniformsLib) T.RectAreaLightUniformsLib.init();

    quadScene = new T.Scene(); quadCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    quad = new T.Mesh(new T.PlaneGeometry(2, 2)); quad.frustumCulled = false; quadScene.add(quad);
    makeMaterials();

    rtA = rt(PW, PH, { depth: false }); rtB = rt(PW, PH, { depth: false });
    rtScene = rt(PW, PH); rtDepth = rt(PW, PH, { depthTex: true }); rtDof = rt(PW, PH, { depth: false });
    rtVfS = rt(VW, VH); rtVfD = rt(VW, VH, { depthTex: true }); rtVfDof = rt(VW, VH, { depth: false });
    rtMeter = rt(96, 64); rtRead = rt(150, 100, { byte: true, depth: false }); rtRead2 = rt(150, 100, { byte: true, depth: false });
    rtH1 = rt(PW / 4, PH / 4, { depth: false }); rtH2 = rt(PW / 4, PH / 4, { depth: false });

    meta = await (await fetch('assets/backdrop.json')).json();
    var res = await Promise.all([
      rgbe('assets/env_1k.hdr'),
      gltf('assets/models/lee_perry_smith/LeePerrySmith.glb'),
      gltf('assets/models/fern_02/fern_02.gltf'),
      gltf('assets/models/painted_wooden_bench/painted_wooden_bench.gltf'),
      gltf('assets/models/potted_plant_02/potted_plant_02.gltf'),
      gltf('assets/models/dirty_football/dirty_football.gltf'),
      new Promise(function (ok) { new T.TextureLoader().load('assets/backdrop.jpg', ok); })
    ]);
    envTex = res[0]; envTex.mapping = T.EquirectangularReflectionMapping;
    envTex.minFilter = T.LinearFilter; envTex.magFilter = T.LinearFilter;
    buildScene({ head: res[1], fern: res[2], bench: res[3], plant: res[4], ball: res[5] });
    // un éclairage de ciel par angle de soleil : le panorama tourné pour que son côté lumineux suive le soleil
    var pm = new T.PMREMGenerator(R);
    var phiOrig = (meta.sun_u - 0.5) * 2 * Math.PI;
    Object.keys(SUN_DIRS).forEach(function (k) {
      var sd = sunWorld(k), phiNew = Math.atan2(sd.z, sd.x);
      pmrem[k] = pm.fromEquirectangular(rotatedEnv(envTex, phiNew - phiOrig)).texture;
    });
    await Promise.all(pending);
    var bm = backdrop.material.uniforms;
    bm.tBack.value = res[6]; bm.tEnv.value = envTex;
    bm.crop.value.set(meta.u0, meta.u1, meta.e0 * Math.PI / 180, meta.e1 * Math.PI / 180); bm.S.value = meta.S;

    // étalonnage du posemètre : plein soleil de côté, à hauteur d'œil, 50 mm = IL 15 à ISO 100
    logRef = meterRaw(REF);
    A.logRef = logRef;
    return A;
  };

  window.Photo = A;
})();
