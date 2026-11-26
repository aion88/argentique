/* Argentique, v2 : le lecteur. Chapitres, réglages, prise de vue progressive, carte prompt. */
(function () {
  'use strict';
  var P = window.Photo, Cam = window.Camera3D, K = window.CONTENU;
  var $ = function (id) { return document.getElementById(id); };
  var q = new URLSearchParams(location.search);
  var S = {
    ai: 6, si: 5, fi: 7, ci: 1, preset: 'ombre', angle: 'cote', reflector: false, camH: 'oeil', dist: 3, focal: 50, film: 'portra', ball: false,
    lieu: 'jardin', lights: [], studio: { mode: 'decouvre', cible: null, ok1: false, bons: 0, cache: false, sel: 0 }, load: null,
    chap: 0, preview: false, busy: false, ready: false, frame: 1, armed: true, shots: [], done: {}, quiz: null, inv: 0, clipTimer: null
  };
  var CH = function () { return K.chapitres[S.chap]; };

  /* ---------- formats ---------- */
  function fr(x, d) { return (d === undefined ? String(x) : x.toFixed(d)).replace('.', ','); }
  function N() { return P.APERTURES[S.ai]; }
  function cine() { return !!CH().cine; }
  function T_() { return cine() ? P.CINE[S.ci] : P.SPEEDS[S.si]; }
  function F() { return CH().autoFocus && S.ready ? Math.round(P.subjectDistance(base()) * 10) / 10 : P.FOCUS[S.fi]; }
  function fmtN(n) { return 'f/' + fr(n); }
  function fmtT(t, c) { var i = P.SPEEDS.indexOf(t); if ((c || cine()) && P.CINE.indexOf(t) >= 0 || i < 0) return P.CINE_LABELS[P.CINE.indexOf(t)]; return P.SPEED_LABELS[i]; }
  function fmtF(f) { return f === Infinity ? '∞' : fr(f) + ' m'; }
  function fmtIL(d) { var r = Math.round(d * 10) / 10; return (r > 0 ? '+' : r < 0 ? '−' : '') + fr(Math.abs(r)) + ' IL'; }
  function studioOn() { return !!CH().studio || (CH().id === 'libre' && S.lieu === 'studio'); }
  function base() { return { N: N(), t: T_(), focus: P.FOCUS[S.fi], preset: studioOn() ? 'studio' : S.preset, lights: studioOn() ? S.lights : [], angle: S.angle, reflector: S.reflector, camH: S.camH, dist: S.dist, focal: S.focal, film: S.film, ball: S.ball }; }
  function settings() { var b = base(); b.focus = F(); return b; }
  var FILM = function (k) { return P.FILMS[k || S.film]; };

  /* ---------- le son du rideau ---------- */
  var ac;
  function clack(at, gain) {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      var n = ac.createBuffer(1, ac.sampleRate * 0.04, ac.sampleRate), d = n.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
      var s = ac.createBufferSource(); s.buffer = n;
      var f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = 0.8;
      var g = ac.createGain(); g.gain.value = gain || 0.5;
      s.connect(f); f.connect(g); g.connect(ac.destination); s.start(ac.currentTime + at);
    } catch (e) { /* pas de son, pas grave */ }
  }

  /* ---------- affichage des réglages ---------- */
  function refresh() {
    $('v-ai').textContent = fmtN(N());
    $('l-si').textContent = cine() ? 'Obturateur (24 i/s)' : 'Vitesse';
    $('v-si').textContent = fmtT(T_());
    $('v-fi').textContent = fmtF(F());
    $('l-fi').textContent = CH().autoFocus ? 'Mise au point auto' : 'Mise au point';
    document.querySelector('.dial[data-k="fi"]').classList.toggle('off', !!CH().autoFocus);
    $('shoot').textContent = CH().charge ? 'Charge d\'abord' : cine() ? 'Tourner' : 'Déclencher';
    P.set(settings());
    var d = S.ready ? P.delta() : 0, c = Math.max(-2.5, Math.min(2.5, d));
    $('needle').style.top = (50 - c / 2.5 * 46) + '%';
    $('vfread').textContent = fmtN(N()) + ' · ' + fmtT(T_()) + ' · ' + S.focal + ' mm';
    $('vfnote').textContent = Math.abs(d) < 0.5 ? 'juste' : d > 2 ? 'trop de lumière' : d > 0 ? 'un peu trop' : d > -1 ? 'un peu sombre' : 'pas assez de lumière';
    $('roll').textContent = 'Vue ' + Math.min(36, S.frame) + ' / 36 · ' + FILM().type + ' · ISO ' + FILM().iso;
    document.querySelectorAll('.dial').forEach(function (el) { el.classList.toggle('guide', el.dataset.k === guideKey()); });
    vfDirty = true;
  }
  function guideKey() { return { aperture: 'ai', speed: 'si', focus: 'fi' }[CH().guide]; }

  /* ---------- le viseur ---------- */
  var vfDirty = true, vfLast = 0;
  function vfLoop(now) {
    requestAnimationFrame(vfLoop);
    if (!S.ready || S.busy) return;
    var anim = S.ball && now - vfLast > 110;
    if (!vfDirty && !anim) return;
    vfLast = now; vfDirty = false;
    P.renderViewfinder($('vfc'), { preview: S.preview, ballX: P.ballLoopX(now / 1000) });
  }
  function setPreview(on) { S.preview = on; $('pv').classList.toggle('on', on); $('vf').classList.toggle('preview', on); vfDirty = true; }

  /* ---------- les options du chapitre (doublure des gestes) ---------- */
  var OPTS = {
    preset2: ['Lumière', 'preset', [['soleil', 'Soleil direct'], ['ombre', 'Ombre douce']]],
    preset3: ['Lumière', 'preset', [['soleil', 'Soleil'], ['ombre', 'Ombre'], ['soir', 'Soir, lampadaire']]],
    reflector: ['Réflecteur', 'reflector', [[false, 'Sans'], [true, 'Réflecteur blanc']]],
    angle: ['Soleil', 'angle', [['face', 'De face'], ['cote', 'De côté'], ['contre', 'Contre-jour']]],
    camH: ['Hauteur', 'camH', [['plongee', 'Plongée'], ['oeil', 'Œil'], ['contre', 'Contre-plongée']]],
    dist: ['Distance', 'dist', [[1.5, '1,5 m'], [3, '3 m'], [6, '6 m']]],
    focal: ['Objectif', 'focal', [[24, '24 mm'], [50, '50 mm'], [85, '85 mm'], [135, '135 mm']]],
    film: ['Pellicule', 'film', P.FILM_KEYS.map(function (k) { return [k, P.FILMS[k].type.replace('type ', '')]; })],
    ball: ['Balle', 'ball', [[false, 'Sans'], [true, 'Avec']]],
    lieu: ['Lieu', 'lieu', [['jardin', 'Jardin'], ['studio', 'Studio']]]
  };
  var GARDEN_ONLY = ['preset2', 'preset3', 'reflector', 'angle', 'ball'];
  function renderOpts() {
    $('opts').innerHTML = (CH().options || []).filter(function (o) { return !(studioOn() && GARDEN_ONLY.indexOf(o) >= 0); }).map(function (o) {
      var d = OPTS[o];
      return '<div class="opt"><span>' + d[0] + '</span><div class="seg" data-k="' + d[1] + '">' + d[2].map(function (v) {
        return '<button data-v="' + v[0] + '" class="' + (String(S[d[1]]) === String(v[0]) ? 'on' : '') + '">' + v[1] + '</button>';
      }).join('') + '</div></div>';
    }).join('');
    $('opts').querySelectorAll('.seg button').forEach(function (b) {
      b.onclick = function () {
        var k = b.parentNode.dataset.k, v = b.dataset.v;
        setOpt(k, v === 'true' ? true : v === 'false' ? false : isNaN(+v) ? v : +v);
      };
    });
  }
  function setOpt(k, v) {
    S[k] = v;
    if (k === 'focal' && CH().id !== 'angle-camera') S.dist = (studioOn() ? P.DIST_STUDIO : P.DIST_FOR)[v];
    if (k === 'lieu') { S.dist = (studioOn() ? P.DIST_STUDIO : P.DIST_FOR)[S.focal]; if (studioOn() && !S.lights.length) S.lights = P.schemeLights('rembrandt'); if (studioOn()) S.ball = false; Plan.show(studioOn()); }
    renderOpts(); refresh(); Plan.draw();
  }

  /* ---------- la leçon ---------- */
  var lastResult = '';
  function renderLesson(result) {
    if (result !== undefined) lastResult = result;
    var ch = CH(), i = S.chap, h = '';
    var open = $('lesson').querySelector('details'); open = open ? open.open : true;
    h += '<details ' + (open ? 'open' : '') + '><summary><span class="num">' + (ch.id === 'libre' ? '∞' : i + 1) + '</span><h2>' + ch.titre + '</h2><p>' + ch.intro + '</p><span class="fold"></span></summary>';
    h += '<div class="lrow"><ol class="do">' + ch.gestes.map(function (g) { return '<li>' + g + '</li>'; }).join('') + '</ol><div class="lside">';
    if (ch.id === 'inverse') h += '<div class="box know"><b>Le prompt</b><code style="font-size:12.5px">' + K.inverses[S.inv].prompt + '</code> <button class="next" id="otherInv" style="padding:3px 10px;font-size:12px;margin:0 0 0 4px">Un autre</button></div>';
    if (ch.charge && S.load) h += Charge.boites();
    else if (ch.cestBon) h += '<div class="box cb"><b>C\'est bon si</b> ' + ch.cestBon.replace(/^C'est bon si,? /, '') + '</div>';
    if (lastResult) h += lastResult;
    h += '</div></div></details>';
    $('lesson').innerHTML = h;
    $('hint').textContent = ch.viseur; $('hint').hidden = ch.id === 'inverse';
    var nx = $('lesson').querySelector('.box .next:not(#otherInv):not(.step)'); if (nx) nx.onclick = function () { setChapter(S.chap + 1); };
    var ns = $('lesson').querySelector('.box .next.step'); if (ns) ns.onclick = function () { Charge.suivant(); };
    var oi = $('otherInv'); if (oi) oi.onclick = function () { S.inv = (S.inv + 1) % K.inverses.length; renderLesson(''); };
  }
  function renderNav() {
    $('chaps').innerHTML = K.chapitres.map(function (c, i) {
      return '<button class="' + (i === S.chap ? 'on ' : '') + (S.done[c.id] ? 'done' : '') + '" data-i="' + i + '">' + (c.id === 'libre' ? '' : '<b>' + (i + 1) + '</b>') + c.court + '</button>';
    }).join('');
    $('chaps').querySelectorAll('button').forEach(function (b) { b.onclick = function () { setChapter(+b.dataset.i); }; });
    var on = $('chaps').querySelector('.on'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
  function setChapter(i) {
    S.chap = Math.max(0, Math.min(K.chapitres.length - 1, i));
    var ch = CH(), d = ch.depart;
    var keep = { focal: 50, dist: 3, camH: 'oeil', film: 'portra', reflector: false };
    Object.keys(keep).forEach(function (k) { S[k] = keep[k]; });
    Object.keys(d).forEach(function (k) { S[k] = d[k]; });
    if (ch.id === 'libre' || ch.id === 'inverse') { S.focal = S.focal || 50; S.dist = (studioOn() ? P.DIST_STUDIO : P.DIST_FOR)[S.focal]; }
    if (ch.studio) { S.studio = { mode: 'decouvre', cible: null, ok1: false, bons: 0, cache: false, sel: 0 }; if (P.FACE && P.FACE.y) S.lights = P.schemeLights('rembrandt'); }
    Cam.set({ ai: S.ai, si: S.si, fi: S.fi });
    Cam.guide(ch.guide);
    Charge.quitter();
    Plan.show(studioOn());
    stopClip(); $('cmp').hidden = true; $('printlab').textContent = ch.cine ? 'Le plan tourné' : 'La photo';
    S.quiz = null; $('quiz').classList.remove('on');
    if (ch.id === 'pieces') startQuiz();
    renderNav(); renderOpts(); renderLesson(''); refresh();
    if (ch.charge) Charge.entrer();
    $('shoot').disabled = !S.ready || !!ch.charge;
  }

  /* ---------- chapitre 1 : retrouver les pièces ---------- */
  var QUIZ = ['aperture', 'focus', 'speed', 'shutter', 'advance', 'counter', 'viewfinder', 'rewind', 'dof', 'lens', 'back'];
  function startQuiz() {
    var pool = QUIZ.slice().sort(function () { return Math.random() - 0.5; });
    S.quiz = { pool: pool, i: 0, ok: 0 };
    askQuiz();
  }
  function askQuiz() {
    var z = S.quiz; if (!z) return;
    var p = z.pool[z.i % z.pool.length];
    $('quiz').textContent = (z.ok + 1) + ' / 5 · Touche : ' + (Cam.NAMES[p] ? Cam.NAMES[p][0].toLowerCase() : p);
    $('quiz').classList.add('on');
  }
  function answerQuiz(part) {
    var z = S.quiz; if (!z || !part) return;
    var want = z.pool[z.i % z.pool.length];
    if (part === want) {
      z.ok++; z.i++;
      if (z.ok >= 5) {
        S.quiz = null; $('quiz').classList.remove('on'); S.done.pieces = true; renderNav();
        renderLesson('<div class="box ok">' + CH().bravo + ' <button class="next">Chapitre suivant</button></div>');
        return;
      }
      renderLesson('<div class="box ok">Oui, c\'est ' + Cam.NAMES[want][0].toLowerCase() + '.</div>');
    } else {
      renderLesson('<div class="box ko">Ça, c\'est ' + (Cam.NAMES[part] ? Cam.NAMES[part][0].toLowerCase() : 'le boîtier') + '. Cherche encore.</div>');
    }
    askQuiz();
  }
  // la pièce touchée : l'appareil l'annonce s'il sait le faire, sinon la plus proche de l'endroit touché
  function nearestPart(ev) {
    var best = null, bd = 1e9;
    QUIZ.forEach(function (p) {
      var s = Cam.screenPos && Cam.screenPos(p); if (!s) return;
      var d = Math.hypot(s.x - ev.clientX, s.y - ev.clientY); if (d < bd) { bd = d; best = p; }
    });
    return bd < 70 ? best : null;
  }

  /* ---------- la carte prompt ---------- */
  var FOCAL_FR = { 24: 'grand-angle : beaucoup de décor, perspectives tirées', 50: 'focale normale, proche de l\'œil', 85: 'focale portrait : fond resserré, visage flatté', 135: 'téléobjectif : fond compressé, sujet isolé' };
  function promptFor(st, m, clip) {
    var p = [], frame = m && m.bustFrac;
    var shot = frame > 0.9 ? ['close-up portrait', 'gros plan : le visage remplit le cadre'] : frame > 0.4 ? ['medium shot', 'plan moyen : le haut du corps et un peu de décor'] : ['wide shot', 'plan large : le décor compte autant que le sujet'];
    var studio = st.preset === 'studio';
    p.push([shot[0] + (studio ? ' of a man, seamless grey studio backdrop' : ' of a man standing in a formal garden'), shot[1] + (studio ? ', sur un fond gris uni' : '')]);
    p.push([{ oeil: 'eye-level shot', plongee: 'high angle shot, looking down', contre: 'low angle shot, looking up' }[st.camH],
      { oeil: 'appareil à hauteur d\'œil', plongee: 'plongée : l\'appareil au-dessus du sujet', contre: 'contre-plongée : l\'appareil sous le sujet' }[st.camH]]);
    p.push([st.focal + 'mm lens', FOCAL_FR[st.focal]]);
    if (st.N <= 2.8) p.push(['shallow depth of field, f/' + st.N + ', soft bokeh background', 'grande ouverture : fond flou']);
    else if (st.N >= 8) p.push(['deep focus, f/' + st.N + ', everything sharp', 'petite ouverture : tout est net']);
    else p.push(['moderate depth of field, f/' + st.N, 'ouverture moyenne : fond un peu adouci']);
    if (clip) {
      var ang = Math.round(st.t * 24 * 360);
      if (ang === 180) p.push(['24fps, 180-degree shutter, natural motion blur', 'cadence cinéma, flou de mouvement naturel']);
      else if (ang > 180) p.push(['24fps, ' + ang + '-degree shutter, heavy smeared motion blur', 'obturateur grand ouvert : mouvement très traîné']);
      else p.push(['24fps, ' + ang + '-degree shutter, crisp staccato motion', 'obturateur fermé : images nettes, mouvement saccadé']);
    } else if (st.ball) {
      if (st.t <= 1 / 500) p.push(['frozen motion, fast shutter speed 1/' + Math.round(1 / st.t) + 's', 'vitesse rapide : la balle est figée']);
      else if (st.t >= 1 / 125) p.push(['motion blur on the flying ball, slow shutter ' + fmtT(st.t) + 's', 'vitesse lente : la balle file']);
    }
    var L;
    if (studio) { studioPrompt(st).forEach(function (x) { p.push(x); }); L = null; }
    else if (st.preset === 'soir') L = ['night, warm tungsten street lamp as the only light, deep blue sky', 'nuit : une lampe chaude, le ciel bleu sombre'];
    else if (st.preset === 'ombre') L = ['open shade, soft diffused light, gentle shadows', 'à l\'ombre : lumière douce, ombres légères'];
    else L = { face: ['hard direct sunlight, front lit, flat light', 'soleil direct de face : peu de relief'],
      cote: ['hard direct sunlight, side light, strong chiaroscuro', 'soleil de côté : relief et ombres franches'],
      contre: ['backlit, rim light, sun behind the subject, soft lens flare haze', 'contre-jour : liseré de lumière, voile dans l\'objectif'] }[st.angle];
    if (L) p.push(L);
    if (st.reflector && st.preset === 'soleil') p.push(['white reflector fill light, open shadows', 'réflecteur : les ombres sont débouchées']);
    if (m && m.delta > 1.5) p.push(['slightly overexposed, airy highlights', 'surexposée : lumineuse, aérée']);
    else if (m && m.delta < -0.8) p.push(['underexposed, moody dark tones', 'sous-exposée : sombre, dense']);
    p.push([FILM(st.film).prompt, FILM(st.film).nom.toLowerCase() + ' : courbe, couleurs et grain de cette pellicule']);
    p.push([clip ? 'cinematic 35mm motion picture still' : '35mm film photograph, 3:2', clip ? 'image tirée d\'un film tourné en 35 mm' : 'photo argentique 24x36']);
    return p;
  }
  var SCHEME_PROMPT = {
    papillon: ['butterfly lighting', 'papillon : la source en face, au-dessus des yeux, une petite ombre en papillon sous le nez'],
    loop: ['loop lighting', 'loop : la source à 30 ou 40°, l\'ombre du nez fait une petite boucle vers la joue'],
    rembrandt: ['Rembrandt lighting', 'Rembrandt : la source à 45 ou 60°, haute, un triangle de lumière sur la joue dans l\'ombre'],
    split: ['split lighting', 'split : la source à 90°, une moitié du visage dans l\'ombre'],
    clamshell: ['clamshell lighting', 'clamshell : une source au-dessus, un réflecteur en dessous, comme une coquille ouverte'],
    contour: ['rim light only, dark silhouette', 'contour : les sources derrière lui dessinent un liseré, le visage reste sombre']
  };
  var SCHEME_NOM = { papillon: 'Papillon', loop: 'Loop', rembrandt: 'Rembrandt', split: 'Split', clamshell: 'Clamshell', contour: 'Contour' };
  var TYPE_NOM = { nue: 'Lumière nue', softbox: 'Softbox', dish: 'Beauty dish', reflecteur: 'Réflecteur', fond: 'Lumière de fond' };
  function studioPrompt(st) {
    var c = P.classify(st.lights), out = [], list = st.lights || [];
    if (c.nom) out.push(SCHEME_PROMPT[c.nom]);
    var key = c.key && c.key.l ? c.key.l.type : null;
    if (key === 'softbox') out.push(['softbox key light', 'softbox en lumière principale : grande source, ombres douces']);
    else if (key === 'dish') out.push(['beauty dish key light', 'beauty dish : lumière ciselée, entre dure et douce']);
    else if (key === 'nue') out.push(['hard light', 'lumière nue : petite source, ombres nettes']);
    if (c.rim && c.nom !== 'contour') out.push(['rim light', 'une source derrière lui : un liseré sur le contour']);
    if (list.some(function (l) { return l.type === 'reflecteur'; }) && c.nom !== 'clamshell') out.push(['reflector fill', 'réflecteur : il renvoie la lumière dans les ombres']);
    if (list.some(function (l) { return l.type === 'fond'; })) out.push(['background light', 'lumière de fond : une tache claire derrière lui, il se détache']);
    if (!out.length) out.push(['low-key studio lighting', 'peu de lumière sur le visage : une image sombre']);
    return out;
  }
  function showPrompt(st, m, clip) {
    if (CH().studio && S.studio.cache) { $('prompt').hidden = true; return; }
    var p = promptFor(st, m, clip), en = p.map(function (x) { return x[0]; }).join(', ');
    $('prompt').hidden = false;
    $('prompt').innerHTML = '<h3>Le prompt de photographe<button id="copy">Copier</button></h3><pre id="ptext">' + en + '</pre>' +
      '<dl>' + p.map(function (x) { var t = x[0].split(',')[0]; if (t.length > 26) t = t.split(' ').slice(0, 2).join(' '); return '<dt>' + t + '</dt><dd>' + x[1] + '</dd>'; }).join('') + '</dl>';
    $('copy').onclick = function () {
      var b = $('copy');
      function done() { b.textContent = 'Copié'; setTimeout(function () { b.textContent = 'Copier'; }, 1500); }
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(en).then(done, fallback); else fallback();
      function fallback() { var r = document.createRange(); r.selectNodeContents($('ptext')); var sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); try { document.execCommand('copy'); done(); } catch (e) { /* sélectionné, à copier à la main */ } }
    };
  }

  /* ---------- le contrôle « c'est bon si » ---------- */
  function judge(m, st, shot) {
    var ch = CH(), ok = null, msg = '', info = false;
    if (ch.id === 'ouverture') {
      if (m.subjCoc > 2.5) { ok = false; msg = 'Son visage est flou (' + fr(m.subjCoc, 1) + ' px) : remets la mise au point sur 3 m.'; }
      else if (m.bgCoc >= 8) { ok = true; msg = ch.bravo + ' Flou du fond : ' + fr(m.bgCoc, 0) + ' px.'; }
      else { ok = false; msg = 'Le fond est encore net (flou du fond : ' + fr(m.bgCoc, 1) + ' px, il en faut 8). Ouvre plus, vers f/2.'; }
    } else if (ch.id === 'vitesse') {
      if (m.ballPx <= 4 && m.shakePx <= 1.5) { ok = true; msg = ch.bravo + ' Déplacement mesuré : ' + fr(m.ballPx, 1) + ' px.'; }
      else if (m.ballPx <= 4) { ok = false; msg = 'La balle est figée, mais ta main a bougé (' + fr(m.shakePx, 1) + ' px). Va plus vite que 1/60.'; }
      else { ok = false; msg = 'La balle a avancé de ' + fr(m.ballPx, 0) + ' px pendant la pose. Tourne la molette vers 1000.'; }
    } else if (ch.id === 'posemetre') {
      var x = m.measured;
      if (Math.abs(x) <= 0.55) { ok = true; msg = ch.bravo + ' Écart mesuré : ' + fmtIL(x) + '.'; }
      else if (x < 0) { ok = false; msg = 'Trop sombre de ' + fr(Math.abs(Math.round(x * 10) / 10)) + ' IL. Ouvre, ou ralentis la vitesse.'; }
      else { ok = false; msg = 'Trop clair de ' + fr(Math.round(x * 10) / 10) + ' IL. Ferme, ou accélère la vitesse.'; }
    } else if (ch.id === 'lumiere') {
      var c = m.bustHi - m.bustLo;
      var t = 'Écart lumière-ombre sur le visage : ' + fr(c, 1) + ' IL.';
      if (st.preset === 'soleil' && c < 2.5) { ok = true; msg = ch.bravo + ' ' + t; }
      else if (st.preset === 'soleil') { ok = false; msg = t + ' Ombres dures : pose le réflecteur côté ombre.'; }
      else { ok = false; msg = t + ' L\'ombre adoucit tout, mais le soleil est parti. Reviens au soleil avec le réflecteur.'; }
    } else if (ch.id === 'angle-lumiere') {
      var rim = m.bustHi - m.bustMid, face = m.bustMid - Math.log2(0.18) + (m.expoOff || 0);
      var tt = 'Liseré : +' + fr(rim, 1) + ' IL au-dessus du visage, visage à ' + fmtIL(face) + '.';
      if (st.angle !== 'contre') { ok = false; msg = (st.angle === 'face' ? 'De face, le visage est plat. ' : 'De côté, le relief apparaît. ') + 'Passe en contre-jour.'; }
      else if (rim >= 1 && face > -2) { ok = true; msg = ch.bravo + ' ' + tt; }
      else if (face <= -2) { ok = false; msg = tt + ' Le visage est bouché : ouvre d\'un ou deux crans.'; }
      else { ok = false; msg = tt + ' Le liseré ne ressort pas assez : ferme d\'un cran.'; }
    } else if (ch.id === 'angle-camera') {
      var pc = Math.round(m.farFrac * 100);
      if (st.camH === 'contre' && m.farFrac >= 0.4) { ok = true; msg = ch.bravo + ' Ciel et arbres : ' + pc + ' % du cadre.'; }
      else if (st.camH === 'contre') { ok = false; msg = 'Ciel et arbres : ' + pc + ' % du cadre. Approche-toi pour lever davantage la tête de l\'appareil.'; }
      else { ok = false; msg = (st.camH === 'plongee' ? 'Plongée : le sol remplit le fond, ' : 'Hauteur d\'œil : ') + 'ciel et arbres à ' + pc + ' % du cadre. Essaie la contre-plongée.'; }
    } else if (ch.id === 'objectifs') {
      var w24 = lastAt(24), w135 = lastAt(135);
      var info = st.focal + ' mm à ' + fr(st.dist) + ' m : on voit ' + fr(m.wallWidth, 1) + ' m de mur, flou du fond ' + fr(m.bgCoc, 0) + ' px.';
      if (w24 && w135) {
        var e = Math.abs(w24.m.bustFrac - w135.m.bustFrac) / w135.m.bustFrac;
        ok = e < 0.15; msg = (ok ? ch.bravo + ' ' : 'Il n\'a pas la même taille (' + Math.round(e * 100) + ' % d\'écart). ') + info;
      } else { ok = false; msg = info + (w24 ? ' Passe au 135.' : ' Passe au 24.'); }
    } else if (ch.id === 'pellicules') {
      if (st.preset !== 'soir') { ok = null; msg = ''; }
      else {
        var rb = shot.rb, tx = 'Rouge sur bleu sur le visage : ' + fr(rb, 2) + '.';
        if (rb < 1.15) { ok = true; msg = ch.bravo + ' ' + tx; }
        else { ok = false; msg = tx + ' La lampe sort orange : ' + FILM(st.film).type + ' est faite pour le jour. Prends la pellicule pour lampes.'; }
      }
    } else if (ch.id === 'inverse') {
      return judgeInverse(st, m);
    } else if (ch.studio) {
      var c2 = P.classify(st.lights), z = S.studio, nom = c2.nom ? 'un ' + SCHEME_NOM[c2.nom] : 'un éclairage sans nom';
      var expl = function (k) { return SCHEME_PROMPT[k][1].split(' : ')[1]; };
      if (z.mode === 'refais') {
        if (c2.nom === z.cible) { z.ok1 = true; ok = z.bons >= 3 ? true : null; info = ok === null; msg = 'Oui : ton plan donne ' + nom + '.' + (ok ? ' ' + ch.bravo : ' Passe à « Reconnais ».'); }
        else { ok = false; msg = 'Ton plan donne ' + nom + '. Il faut un ' + SCHEME_NOM[z.cible] + ' : ' + expl(z.cible) + '.'; }
      } else if (z.mode === 'reconnais') { ok = null; msg = ''; }
      else { info = true; msg = c2.nom ? 'Ton plan : ' + SCHEME_NOM[c2.nom] + ', ' + expl(c2.nom) + '.' : 'Ton plan ne correspond à aucun schéma connu.'; }
    }
    var d = m.delta, ex = '';
    if (ch.id !== 'posemetre' && ch.id !== 'angle-lumiere') {
      if (d > 3) ex = 'Photo très claire (' + fmtIL(d) + ') : même le négatif ne rattrape plus. Accélère la vitesse ou ferme.';
      else if (d > 1.5) ex = 'Un peu trop de lumière (' + fmtIL(d) + ') : le négatif le pardonne.';
      else if (d < -0.8) ex = 'Photo sombre (' + fmtIL(d) + ') : le négatif ne rattrape pas le manque de lumière.';
    }
    return { ok: ok, msg: msg, ex: ex, info: info };
  }
  function lastAt(f) { for (var i = S.shots.length - 1; i >= 0; i--) if (S.shots[i].chap === S.chap && S.shots[i].st.focal === f) return S.shots[i]; return null; }
  function judgeInverse(st, m) {
    var v = K.inverses[S.inv].veut, rows = [], ok = true;
    function chk(good, label) { rows.push((good ? '✓ ' : '✗ ') + label); if (!good) ok = false; }
    if (v.focal) chk(st.focal === v.focal, v.focal + 'mm lens : objectif de ' + v.focal + ' mm');
    if (v.ouvert) chk(m.bgCoc >= 8, 'shallow depth of field : fond flou mesuré ' + fr(m.bgCoc, 0) + ' px (8 au moins)');
    if (v.ferme) chk(st.N >= 11, 'deep focus : ouverture f/11 ou plus fermée');
    if (v.angle) chk(st.angle === v.angle, { contre: 'backlit', cote: 'side light', face: 'front lit' }[v.angle] + ' : soleil ' + { contre: 'en contre-jour', cote: 'de côté', face: 'de face' }[v.angle]);
    if (v.preset) chk(st.preset === v.preset, v.preset === 'soir' ? 'night, street lamp : le soir' : 'sunlight : le soleil direct');
    if (v.camH) chk(st.camH === v.camH, 'low angle shot : contre-plongée');
    if (v.film) chk(st.film === v.film, FILM(v.film).prompt.split(',')[0] + ' : ' + FILM(v.film).type);
    chk(m.delta >= -1 && m.delta <= 2.5, 'exposition dans la latitude du négatif (−1 à +2,5 IL) : ' + fmtIL(m.delta));
    return { ok: ok, msg: (ok ? CH().bravo : 'Pas encore.') + '<ul>' + rows.map(function (r) { return '<li>' + r + '</li>'; }).join('') + '</ul>', ex: '' };
  }

  /* ---------- la prise de vue ---------- */
  // la couleur de la lumière sur le visage : rouge sur bleu, mesuré sur le quart le plus éclairé du sujet
  function rbOf(canvas, st) {
    var r = P.bustRect(st), g = canvas.getContext('2d'), W = canvas.width, H = canvas.height;
    var x0 = Math.max(0, Math.round((r.x0 + 1) / 2 * W)), x1 = Math.min(W, Math.round((r.x1 + 1) / 2 * W));
    var y0 = Math.max(0, Math.round((1 - r.y1) / 2 * H)), y1 = Math.min(H, Math.round((1 - r.y0) / 2 * H));
    var d = g.getImageData(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0)).data, px = [];
    for (var i = 0; i < d.length; i += 16) if (Math.max(d[i], d[i + 1], d[i + 2]) < 248) px.push([d[i] + d[i + 1] + d[i + 2], d[i], d[i + 2]]);   // sans les blancs brûlés
    px.sort(function (a, b) { return b[0] - a[0]; });
    var R = 0, B = 0, n = Math.max(1, Math.floor(px.length / 4));
    for (i = 0; i < n; i++) { R += px[i][1]; B += px[i][2]; }
    return R / Math.max(1, B);
  }
  async function shoot() {
    if (S.busy || !S.ready || S.quiz || CH().charge) return;
    if (cine()) return roll();
    var st = settings(), frame = S.frame, t0 = performance.now();
    S.busy = true; $('shoot').disabled = true;
    Cam.fire(); clack(0, 0.55); clack(Math.max(0.03, st.t), 0.4);
    $('print').classList.add('busy'); $('devbar').style.width = '0%';
    $('devtxt').textContent = st.t >= 0.25 ? 'Pose de ' + fmtT(st.t) + '…' : 'Développement…';
    $('cmp').hidden = true;
    await new Promise(function (k) { setTimeout(k, 30); });
    var r;
    try {
      r = await P.shoot(st, {
        seed: frame * 7919 + 13,
        onDraft: function (c) {
          drawPhoto(c, true); $('devtxt').textContent = 'On affine…';
          window.__temps = { brouillon: Math.round(performance.now() - t0) };
          S.busy = false; $('shoot').disabled = false; vfDirty = true;
        },
        onProgress: function (p) { $('devbar').style.width = Math.round(p * 100) + '%'; }
      });
    } catch (e) { console.error(e); S.busy = false; $('shoot').disabled = false; $('print').classList.remove('busy'); return; }
    if (!r) return;   // une nouvelle photo a pris la place
    if (window.__temps) window.__temps.final = Math.round(performance.now() - t0);
    var shot = { canvas: r.canvas, st: st, m: r.metrics, frame: frame, chap: S.chap };
    shot.rb = rbOf(r.canvas, st);
    window.__mesures = Object.assign({ rb: shot.rb }, r.metrics);   // pour les tests
    r.metrics.expoOff = P.latitude(r.metrics.delta) - r.metrics.delta;
    S.shots.push(shot); S.frame++;
    var j = judge(r.metrics, st, shot); shot.ok = j.ok;
    showShot(shot, false);
    addThumb(shot);
    var res = '';
    var ex = j.ex ? '<span class="ex">' + j.ex + '</span>' : '';
    var last = S.chap === K.chapitres.length - 1;
    if (j.msg) res += '<div class="box ' + (j.info ? 'know' : j.ok ? 'ok' : 'ko') + '">' + j.msg + ex + (j.ok && !last ? ' <button class="next">' + (S.chap === K.chapitres.length - 2 ? 'Appareil libre' : 'Chapitre suivant') + '</button>' : '') + '</div>';
    else if (j.ex) res += '<div class="box ko" style="font-weight:500">' + j.ex + '</div>';
    if (j.ok) S.done[CH().id] = true;
    renderNav(); renderLesson(res);
    showPrompt(st, r.metrics, false);
    if (CH().id === 'objectifs') compareFocals();
    if (CH().id === 'pellicules' || q.get('demo') === 'films') filmSheet(shot);
    $('print').classList.remove('busy');
    S.busy = false; $('shoot').disabled = false; vfDirty = true;
    if (window.innerWidth <= 900 && !q.get('demo')) $('print').scrollIntoView({ behavior: 'smooth', block: 'center' });
    refresh();
    document.title = 'Argentique · prêt ' + frame;
  }
  function drawPhoto(c, fresh) {
    var cv = $('photo'), g = cv.getContext('2d');
    g.drawImage(c, 0, 0, cv.width, cv.height);
    $('empty').style.display = 'none';
    if (fresh) cv.animate([{ opacity: 0, filter: 'brightness(2.2) saturate(.2)' }, { opacity: 1, filter: 'none' }], { duration: 600, easing: 'ease-out' });
  }
  function showShot(s, fresh) {
    stopClip();
    drawPhoto(s.canvas, fresh);
    var m = s.m, st = s.st, bits = [];
    if (st.N <= 4 || CH().id === 'objectifs') bits.push('flou du fond ' + fr(m.bgCoc, 0) + ' px');
    if (st.ball) bits.push('balle ' + fr(m.ballPx, m.ballPx < 10 ? 1 : 0) + ' px');
    bits.push('exposition ' + fmtIL(m.measured));
    $('cap').innerHTML = '<span><b>Vue ' + s.frame + '</b> · ' + st.focal + ' mm · ' + fmtN(st.N) + ' · ' + fmtT(st.t) + ' · ' + FILM(st.film).type + '</span><span>' + bits.join(' · ') + '</span>';
    document.querySelectorAll('.strip button').forEach(function (b) { b.classList.toggle('sel', +b.dataset.f === s.frame); });
  }
  function addThumb(s) {
    var t = document.createElement('canvas'); t.width = 240; t.height = 160;
    t.getContext('2d').drawImage(s.canvas, 0, 0, 240, 160);
    var b = document.createElement('button'); b.dataset.f = s.frame; if (s.ok) b.className = 'ok';
    var lab = s.frame + ' · ' + (s.clip ? 'plan ' + fmtT(s.st.t, true).split(' ')[0] : s.st.focal + ' mm · ' + fmtN(s.st.N));
    b.title = 'Vue ' + lab;
    b.innerHTML = '<img alt="Vue ' + s.frame + '" src="' + t.toDataURL('image/jpeg', 0.82) + '"><span>' + lab + '</span>';
    b.onclick = function () { if (s.clip) playClip(s.clip); else { showShot(s, false); showPrompt(s.st, s.m, false); } };
    var strip = $('strip'), none = strip.querySelector('.none'); if (none) none.remove();
    strip.appendChild(b); strip.scrollLeft = strip.scrollWidth;
  }
  function fig(canvas, cap) {
    var f = document.createElement('figure'), c = document.createElement('canvas');
    c.width = 480; c.height = 320; c.getContext('2d').drawImage(canvas, 0, 0, 480, 320);
    f.appendChild(c); var fc = document.createElement('figcaption'); fc.innerHTML = cap; f.appendChild(fc); return f;
  }
  function compareFocals() {
    var a = lastAt(24), b = lastAt(135); if (!a || !b) return;
    var el = $('cmp'); el.innerHTML = ''; el.hidden = false;
    window.__planche = [[a.canvas, a.st.focal + ' mm à ' + fr(a.st.dist) + ' m'], [b.canvas, b.st.focal + ' mm à ' + fr(b.st.dist) + ' m']];
    [a, b].forEach(function (s) {
      el.appendChild(fig(s.canvas, '<b>' + s.st.focal + ' mm</b> à ' + fr(s.st.dist) + ' m · ' + fr(s.m.wallWidth, 1) + ' m de mur · fond ' + fr(s.m.bgCoc, 0) + ' px'));
    });
  }
  function filmSheet(s) {
    var el = $('cmp'); el.innerHTML = ''; el.hidden = false; window.__planche = [];
    P.FILM_KEYS.forEach(function (k) {
      var c = P.redevelop(k, 750); if (!c) return;
      window.__planche.push([c, P.FILMS[k].nom + ' (' + P.FILMS[k].type + ', ISO ' + P.FILMS[k].iso + ')']);
      el.appendChild(fig(c, '<b>' + P.FILMS[k].nom + '</b> · ' + P.FILMS[k].type + ' · ISO ' + P.FILMS[k].iso));
    });
  }

  /* ---------- le cinéma : un plan court, en boucle ---------- */
  function stopClip() { if (S.clipTimer) { cancelAnimationFrame(S.clipTimer); S.clipTimer = null; } }
  function playClip(clip) {
    stopClip();
    var cv = $('photo'), g = cv.getContext('2d'), t0 = performance.now();
    $('empty').style.display = 'none';
    (function loop(now) {
      var i = Math.max(0, Math.floor((now - t0) / 1000 * clip.fps)) % (clip.frames.length + 6);   // une courte pause entre deux passages
      g.drawImage(clip.frames[Math.min(i, clip.frames.length - 1)], 0, 0, cv.width, cv.height);
      S.clipTimer = requestAnimationFrame(loop);
    })(t0);
    var m = clip.metrics;
    $('cap').innerHTML = '<span><b>Plan</b> · 24 i/s · ' + fmtT(clip.st.t, true) + ' · ' + fmtN(clip.st.N) + '</span><span>flou par image ' + fr(m.blurPx, 0) + ' px · pas entre images ' + fr(m.stepPx, 0) + ' px</span>';
  }
  async function roll() {
    var st = settings(), frame = S.frame;
    S.busy = true; $('shoot').disabled = true; stopClip();
    $('print').classList.add('busy'); $('devbar').style.width = '0%'; $('devtxt').textContent = 'On tourne…';
    var cv = $('photo'), g = cv.getContext('2d');
    var r = await P.clip(st, { frames: 18, onProgress: function (p) { $('devbar').style.width = Math.round(p * 100) + '%'; } });
    if (!r) return;
    var clip = { frames: r.frames, fps: r.fps, metrics: r.metrics, st: st };
    window.__clip = clip;   // pour les tests
    g.drawImage(r.frames[0], 0, 0, cv.width, cv.height);
    var ratio = r.metrics.blurPx / r.metrics.stepPx, ch = CH(), ok, msg;
    window.__mesures = r.metrics;
    var t = 'Flou par image : ' + fr(ratio * 100, 0) + ' % du pas entre deux images.';
    if (Math.abs(ratio - 0.5) <= 0.06) { ok = true; msg = ch.bravo + ' ' + t; }
    else if (ratio < 0.5) { ok = false; msg = t + ' Le mouvement saccade : ralentis l\'obturateur vers 1/48.'; }
    else { ok = false; msg = t + ' Le mouvement bave : accélère vers 1/48.'; }
    if (ok) S.done[ch.id] = true;
    var shot = { canvas: r.frames[Math.floor(r.frames.length / 2)], st: st, m: r.metrics, frame: frame, chap: S.chap, ok: ok, clip: clip };
    S.shots.push(shot); S.frame++; addThumb(shot);
    playClip(clip);
    renderNav(); renderLesson('<div class="box ' + (ok ? 'ok' : 'ko') + '">' + msg + (ok ? ' <button class="next">Chapitre suivant</button>' : '') + '</div>');
    showPrompt(st, { bustFrac: P.bustRect(st) ? (P.bustRect(st).y1 - P.bustRect(st).y0) / 2 : 0.3, delta: r.metrics.delta }, true);
    $('print').classList.remove('busy'); S.busy = false; $('shoot').disabled = false; refresh();
    document.title = 'Argentique · prêt ' + frame;
  }

  /* ---------- charger une pellicule : un geste à la fois, sur l'appareil ---------- */
  var Charge = (function () {
    var RP = Cam.REPERES, wait = function (ms) { return new Promise(function (k) { setTimeout(k, ms); }); };
    function ET() { return CH().etapes[S.load.i]; }
    function etat(o, instant) { return Cam.etatChargement(o, instant); }
    function pill(t) { $('quiz').textContent = t; $('quiz').classList.add('on'); }
    function entrer() {
      S.load = { i: 0, fait: false, msg: '', arme: false, coups: 0 };
      Cam.chargement(true); Cam.armementManuel(true);
      etat({ back: 0, knob: 0, cart: 0, lead: RP.amorceDepart, feed: 0, engaged: false, ghost: 0, fog: 0, release: 0, tirer: false }, true);
      Cam.setCounter('S');
      etape(0);
    }
    function quitter() {
      if (!S.load) return;
      S.load = null; Cam.chargement(false); Cam.armementManuel(false); Cam.setCounter(S.frame); Cam.guide(null);
      $('quiz').classList.remove('on'); $('printlab').textContent = 'La photo';
    }
    function etape(i) {
      var L = S.load; L.i = i; L.fait = false; L.msg = '';
      var et = ET();
      if (et.id === 'amorce') etat({ tirer: true });
      if (et.id === 'debrayer') {   // un autre rouleau, exposé jusqu'au bout
        etat({ back: 0, knob: 0, cart: 1, engaged: true, lead: RP.finRouleau, feed: 0, ghost: 0, fog: 0, release: 0, tirer: false }, true);
        Cam.setCounter(36); $('printlab').textContent = 'La photo';
      }
      if (et.id === 'rembobiner') etat({ ghost: 1 });
      Cam.view(et.vue); Cam.guide(et.touche);
      pill((i + 1) + ' / ' + CH().etapes.length + ' · ' + et.geste);
      renderLesson('');
    }
    function boites() {
      var L = S.load, et = ET(), n = CH().etapes.length, h = '';
      h += '<div class="box know"><b>Geste ' + (L.i + 1) + ' / ' + n + '</b> ' + et.geste + '</div>';
      if (L.fait) {
        var last = L.i === n - 1;
        h += '<div class="box ok">C\'est bon si ' + et.bon + (last ? ' ' + CH().bravo + ' <button class="next">Chapitre suivant</button>' : ' <button class="next step">Geste suivant</button>') + '</div>';
      } else {
        h += '<div class="box cb"><b>C\'est bon si</b> ' + et.bon + '</div>';
        if (L.msg) h += '<div class="box ko">' + L.msg + '</div>';
      }
      return h;
    }
    function fini() {
      var L = S.load; L.fait = true; Cam.guide(null);
      if (L.i === CH().etapes.length - 1) { S.done.charger = true; renderNav(); $('quiz').classList.remove('on'); }
      renderLesson('');
    }
    function dire(t) { S.load.msg = t; renderLesson(''); }
    function suivant() { if (S.load && S.load.i < CH().etapes.length - 1) etape(S.load.i + 1); }
    // le négatif d'un rouleau ouvert en cours de route : ce qui était sorti de la cartouche est noir
    function voile() {
      var cv = $('photo'), g = cv.getContext('2d'), W = cv.width, H = cv.height;
      g.fillStyle = '#e9e7e1'; g.fillRect(0, 0, W, H);
      var y0 = H * 0.3, h = H * 0.4, fw = W / 4.6;
      g.fillStyle = '#c98a4e'; g.fillRect(0, y0, W, h);
      for (var k = 0; k < 5; k++) {
        var x = W * 0.04 + k * fw * 1.06, fog = k < 3;
        g.fillStyle = fog ? '#1b120c' : '#d9a066'; g.fillRect(x, y0 + h * 0.16, fw, h * 0.68);
        if (!fog) { g.fillStyle = 'rgba(70,40,20,.35)'; g.beginPath(); g.ellipse(x + fw / 2, y0 + h * 0.48, fw * 0.16, h * 0.22, 0, 0, 7); g.fill(); }
      }
      g.fillStyle = '#f3e2c8';
      for (var xx = 10; xx < W; xx += 38) { g.fillRect(xx, y0 + h * 0.03, 18, h * 0.08); g.fillRect(xx, y0 + h * 0.89, 18, h * 0.08); }
      g.fillStyle = '#141414'; g.font = '700 38px Helvetica, Arial, sans-serif';
      g.fillText('Voilé : sorti de la cartouche quand le dos s\'est ouvert', W * 0.04, y0 - 30);
      g.textAlign = 'right'; g.fillText('Intact : encore roulé dans la cartouche', W * 0.96, y0 + h + 60); g.textAlign = 'left';
      $('empty').style.display = 'none'; $('printlab').textContent = 'Le négatif développé';
      $('cap').innerHTML = '<span><b>Dos ouvert en cours de rouleau</b></span><span>noir sur le négatif, blanc sur le tirage</span>';
    }
    async function geste(p) {
      var L = S.load; if (!L || L.fait || L.busy) return;
      var et = ET(), id = et.id;
      L.busy = true;
      try {
        if (id === 'ouvrir' || id === 'erreur' || id === 'sortir') {
          if (p !== 'rewind') return dire('Le dos s\'ouvre en tirant la manivelle de rembobinage vers le haut.');
          etat({ knob: 1, ghost: 0 }); await wait(450); etat({ back: 1 }); await wait(700);
          if (id === 'erreur') { etat({ fog: 1 }); voile(); }
          if (id === 'sortir') { etat({ cart: 0 }); await wait(600); }
          return fini();
        }
        if (id === 'cartouche') { if (p !== 'cartridge') return dire('Touche la cartouche : elle entre dans sa chambre, à gauche.'); etat({ cart: 1 }); await wait(700); return fini(); }
        if (id === 'repousser') { if (p !== 'rewind') return dire('Repousse la manivelle de rembobinage, en haut à gauche.'); etat({ knob: 0 }); await wait(500); return fini(); }
        if (id === 'amorce') { if (p === 'film') return dire('Garde le doigt sur l\'amorce et fais-la glisser vers la droite.'); return dire('Fais glisser l\'amorce, la languette qui dépasse de la cartouche.'); }
        if (id === 'fente') { if (p !== 'spool' && p !== 'film') return dire('La fente est sur la bobine réceptrice, tout à droite.'); etat({ engaged: true, lead: RP.fente, tirer: false }); await wait(500); return fini(); }
        if (id === 'armer') { if (p !== 'advance') return dire('Le levier d\'armement est sur le capot, à droite.'); Cam.armerChargement(); L.arme = true; await wait(800); return fini(); }
        if (id === 'fermer') { if (p !== 'back') return dire('Touche le dos pour le refermer.'); etat({ back: 0 }); await wait(800); return fini(); }
        if (id === 'vide') {
          if (p === 'shutter') {
            if (!L.arme) return dire('Le déclencheur est bloqué : arme d\'abord.');
            Cam.fire(); clack(0, 0.55); clack(0.05, 0.4); L.arme = false; Cam.guide('advance'); return dire('Clac. Arme maintenant.');
          }
          if (p === 'advance') {
            if (L.arme) return dire('Déjà armé : déclenche d\'abord.');
            Cam.armerChargement(); L.arme = true; L.coups++; Cam.setCounter(L.coups >= 2 ? 1 : '•');
            if (L.coups >= 2) { await wait(700); return fini(); }
            Cam.guide('shutter'); return dire('Le compteur avance d\'un cran. Encore une fois : déclenche, puis arme.');
          }
          return dire(L.arme ? 'Déclenche : le déclencheur est sur le capot, au centre de la molette.' : 'Arme avec le levier.');
        }
        if (id === 'verifier') { if (p !== 'rewind') return dire('Regarde la manivelle de rembobinage, en haut à gauche.'); return fini(); }
        if (id === 'debrayer') { if (p !== 'rewindRelease') return dire('Le bouton de débrayage est sous l\'appareil, près de la bobine.'); etat({ release: 1 }); await wait(400); return fini(); }
        if (id === 'rembobiner') {
          if (p !== 'rewind') return dire('Tourne la manivelle de rembobinage.');
          Cam.rembobiner(6);
          await wait(250);
          var c = Cam.lireChargement().cible, x = c.lead - c.feed;
          if (x >= RP.bobine - 0.3) {
            etat({ engaged: false, feed: c.lead - (RP.levre + 0.6) }); await wait(1200); etat({ ghost: 0 });
            return fini();
          }
          return dire('Encore. La pellicule rentre dans la cartouche, tour après tour.');
        }
      } finally { L.busy = false; }
    }
    function tire(x) {
      var L = S.load; if (!L || L.fait || ET().id !== 'amorce') return;
      if (x <= RP.bobine + 0.25) { Cam.etatChargement({ tirer: false }); fini(); }
      else dire('Encore un peu : l\'amorce doit atteindre la bobine.');
    }
    return { entrer: entrer, quitter: quitter, boites: boites, suivant: suivant, geste: geste, tire: tire, etape: etape };
  })();

  /* ---------- le plan d'éclairage du studio ---------- */
  var Plan = (function () {
    var el, svg, side, on = false, view = 'plan', drag = null;
    var TYPES = ['nue', 'softbox', 'dish', 'reflecteur', 'fond'];
    var DEF = { nue: { a: 45, d: 1.3, dy: 0.4 }, softbox: { a: 45, d: 1.3, dy: 0.4 }, dish: { a: 45, d: 1.3, dy: 0.5 }, reflecteur: { a: -60, d: 0.9, dy: 0 }, fond: { a: 170, d: 0.8, dy: -0.9 } };
    var NS = 'http://www.w3.org/2000/svg';
    function build() {
      el = document.createElement('div'); el.className = 'plan'; el.id = 'plan';
      el.innerHTML = '<div class="pl-svg"><svg viewBox="-260 -235 520 500" role="img" aria-label="Plan d\'éclairage vu de dessus"></svg></div><div class="pl-side" id="plside"></div>';
      $('stage').appendChild(el);
      svg = el.querySelector('svg'); side = $('plside');
      var tg = document.createElement('div'); tg.className = 'pl-toggle seg'; tg.id = 'pltoggle';
      tg.innerHTML = '<button data-v="plan" class="on">Plan d\'éclairage</button><button data-v="cam">Appareil</button>';
      $('stage').appendChild(tg);
      tg.querySelectorAll('button').forEach(function (b) { b.onclick = function () { view = b.dataset.v; show(on); }; });
      svg.addEventListener('pointermove', move); svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
    }
    function show(v) {
      if (!el) build();
      on = !!v;
      el.hidden = !on || view !== 'plan';
      $('pltoggle').hidden = !on;
      $('pltoggle').querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', b.dataset.v === view); });
      if (document.body.classList.contains('studio') !== on) { document.body.classList.toggle('studio', on); setTimeout(Cam.resize, 0); }
      if (on) draw();
    }
    function pt(ev) { var p = svg.createSVGPoint(); p.x = ev.clientX; p.y = ev.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); }
    function mk(tag, at, parent) { var e = document.createElementNS(NS, tag); Object.keys(at).forEach(function (k) { e.setAttribute(k, at[k]); }); (parent || svg).appendChild(e); return e; }
    function icon(g, type, sel) {
      var w = sel ? 3.2 : 2;
      if (type === 'softbox') { mk('rect', { x: -30, y: -7, width: 60, height: 14, rx: 2, class: 'lt', 'stroke-width': w }, g); mk('line', { x1: -30, y1: 7, x2: 30, y2: 7, class: 'ln' }, g); }
      else if (type === 'dish') { mk('path', { d: 'M-20 -8 A20 20 0 0 0 20 -8 Z', class: 'lt', 'stroke-width': w }, g); mk('circle', { cx: 0, cy: 0, r: 4, class: 'ln' }, g); }
      else if (type === 'reflecteur') { mk('rect', { x: -38, y: -4, width: 76, height: 8, rx: 2, class: 'rf', 'stroke-width': w }, g); }
      else if (type === 'fond') { mk('circle', { cx: 0, cy: 0, r: 10, class: 'lt', 'stroke-width': w }, g); mk('path', { d: 'M0 -10 L0 -24 M-5 -18 L0 -24 L5 -18', class: 'ln' }, g); }
      else { mk('circle', { cx: 0, cy: 0, r: 9, class: 'lt', 'stroke-width': w }, g); mk('path', { d: 'M-6 -12 L-14 -22 M0 -14 L0 -26 M6 -12 L14 -22', class: 'ln' }, g); }
    }
    var K_ = 130, WALL = -1.62;   // 130 unités par mètre ; le fond est dessiné plus près qu'en vrai (2,7 m), pour tenir sur le plan
    function draw() {
      if (!on || !svg) return;
      var hide = CH().studio && S.studio.mode === 'reconnais' && S.studio.cache;
      svg.innerHTML = '';
      for (var gx = -2; gx <= 2; gx += 0.5) mk('line', { x1: gx * K_, y1: WALL * K_, x2: gx * K_, y2: 265, class: 'grid' });
      for (var gz = -1.5; gz <= 2; gz += 0.5) mk('line', { x1: -260, y1: gz * K_, x2: 260, y2: gz * K_, class: 'grid' });
      mk('text', { x: 252, y: 2 * K_ - 6, class: 'lbl', 'text-anchor': 'end' }).textContent = 'un carreau = 50 cm';
      mk('rect', { x: -260, y: WALL * K_ - 14, width: 520, height: 14, class: 'paper' });
      mk('text', { x: -252, y: WALL * K_ + 18, class: 'lbl' }).textContent = 'fond papier gris, 2,7 m derrière lui';
      var cz = Math.min(1.9, S.dist), cam = mk('g', { transform: 'translate(0,' + cz * K_ + ')', class: 'camg' });
      mk('line', { x1: 0, y1: cz * K_ - 22, x2: -40, y2: 0, class: 'fov' }); mk('line', { x1: 0, y1: cz * K_ - 22, x2: 40, y2: 0, class: 'fov' });
      mk('rect', { x: -26, y: -12, width: 52, height: 30, rx: 5, class: 'cam' }, cam); mk('rect', { x: -12, y: -26, width: 24, height: 15, class: 'cam' }, cam);
      mk('text', { x: 34, y: 10, class: 'lbl' }, cam).textContent = 'appareil · ' + S.focal + ' mm à ' + fr(S.dist) + ' m';
      var sub = mk('g', { transform: 'scale(1.5)' });
      mk('ellipse', { cx: 0, cy: 0, rx: 23, ry: 11, class: 'subj' }, sub); mk('circle', { cx: 0, cy: -1, r: 10, class: 'head' }, sub); mk('path', { d: 'M-4 8 L0 15 L4 8', class: 'head' }, sub);
      if (hide) { mk('text', { x: 0, y: -90, class: 'big c' }).textContent = 'Les lumières sont cachées'; panel(); return; }
      S.lights.forEach(function (l, i) {
        var x = l.x * K_, z = l.z * K_, ang = Math.atan2(-z, -x) * 180 / Math.PI - 90;
        var tx = l.type === 'fond' ? x * 0.5 : 0, ty = l.type === 'fond' ? WALL * K_ : 0;
        if (l.type !== 'reflecteur') mk('line', { x1: x, y1: z, x2: tx, y2: ty, class: 'beam' + (l.type === 'nue' ? ' hard' : '') });
        var g = mk('g', { transform: 'translate(' + x + ',' + z + ')', class: 'src' + (i === S.studio.sel ? ' sel' : ''), 'data-i': i });
        mk('circle', { cx: 0, cy: 0, r: 36, class: 'hit' }, g);
        var gi = mk('g', { transform: 'rotate(' + (l.type === 'fond' ? Math.atan2(ty - z, tx - x) * 180 / Math.PI + 90 : ang) + ') scale(1.35)' }, g);
        icon(gi, l.type, i === S.studio.sel);
        var r = Math.hypot(x, z) || 1, ox = x / r * 48, oz = z / r * 48;
        mk('text', { x: ox, y: oz + 5, class: 'lbl c tag' }, g).textContent = (i + 1);
        g.addEventListener('pointerdown', function (ev) { ev.preventDefault(); S.studio.sel = i; drag = { i: i }; svg.setPointerCapture(ev.pointerId); draw(); });
      });
      panel();
    }
    function move(ev) {
      if (!drag) return;
      var p = pt(ev), l = S.lights[drag.i]; if (!l) return;
      var x = Math.max(-1.9, Math.min(1.9, p.x / K_)), z = Math.max(-1.5, Math.min(1.9, p.y / K_)), d = Math.hypot(x, z);
      if (d < 0.45) { x *= 0.45 / d; z *= 0.45 / d; }
      l.x = Math.round(x * 20) / 20; l.z = Math.round(z * 20) / 20;
      if (!drag.raf) drag.raf = requestAnimationFrame(function () { if (drag) drag.raf = 0; draw(); refresh(); });
    }
    function up() { if (drag) { drag = null; draw(); refresh(); } }
    function panel() {
      var z = S.studio, ch = CH(), h = '', c = P.classify(S.lights), sel = S.lights[z.sel];
      if (ch.studio) {
        h += '<div class="seg pl-mode">' + [['decouvre', 'Découvre'], ['refais', 'Refais'], ['reconnais', 'Reconnais']].map(function (m) { return '<button data-m="' + m[0] + '" class="' + (z.mode === m[0] ? 'on' : '') + '">' + m[1] + '</button>'; }).join('') + '</div>';
      }
      if (ch.studio && z.mode === 'reconnais') {
        h += '<p class="pl-ask">' + (z.cache ? 'Regarde la photo : quel schéma ?' : 'Bonnes réponses : ' + z.bons + ' / 3') + '</p>';
        h += '<div class="pl-grid g3">' + P.SCHEME_KEYS.map(function (k) { return '<button class="pl-b" data-ans="' + k + '"' + (z.cache ? '' : ' disabled') + '>' + SCHEME_NOM[k] + '</button>'; }).join('') + '</div>';
        if (z.rep) h += '<div class="box ' + (z.rep.ok ? 'ok' : 'ko') + '">' + z.rep.t + '</div>';
        if (!z.cache) h += '<button class="pl-b wide" id="plnext">' + (z.rep ? 'Une autre photo' : 'Sortir une photo') + '</button>';
      } else {
        if (ch.studio && z.mode === 'refais') h += '<p class="pl-ask">Refais un <b>' + SCHEME_NOM[z.cible] + '</b>, sans les boutons.</p>';
        else {
          h += '<div class="pl-h">Schémas connus</div><div class="pl-grid g3">' + P.SCHEME_KEYS.map(function (k) { return '<button class="pl-b' + (c.nom === k ? ' on' : '') + '" data-sch="' + k + '">' + SCHEME_NOM[k] + '</button>'; }).join('') + '</div>';
        }
        h += '<p class="pl-now">Ton schéma : <b>' + (c.nom ? SCHEME_NOM[c.nom] : 'sans nom') + '</b>' + (c.rim && c.nom !== 'contour' ? ' + contour' : '') + '</p>';
        if (sel) {
          var dy = sel.y - P.FACE.y;
          h += '<div class="pl-h">Source ' + (z.sel + 1) + '</div><div class="pl-sel"><select id="pltype" aria-label="Type de source">' + TYPES.map(function (t) { return '<option value="' + t + '"' + (t === sel.type ? ' selected' : '') + '>' + TYPE_NOM[t] + '</option>'; }).join('') + '</select><button class="pl-b" id="pldel">Retirer</button></div>';
          h += '<label class="pl-hgt">Hauteur <b>' + fr(Math.round(sel.y * 100) / 100) + ' m</b> <span>' + (Math.abs(dy) < 0.05 ? 'à hauteur des yeux' : fr(Math.round(Math.abs(dy) * 100)) + ' cm ' + (dy > 0 ? 'au-dessus' : 'en dessous') + ' des yeux') + '</span><input type="range" id="plh" min="0.3" max="2.8" step="0.05" value="' + sel.y + '"></label>';
        } else h += '<p class="pl-now">Touche une source sur le plan pour la régler.</p>';
        h += '<div class="pl-h">Ajouter une source</div><div class="pl-grid g3">' + TYPES.map(function (t) { return '<button class="pl-b" data-add="' + t + '"' + (S.lights.length >= 6 ? ' disabled' : '') + '>' + TYPE_NOM[t] + '</button>'; }).join('') + '</div>';
      }
      side.innerHTML = h;
      side.querySelectorAll('[data-m]').forEach(function (b) { b.onclick = function () { mode(b.dataset.m); }; });
      side.querySelectorAll('[data-sch]').forEach(function (b) { b.onclick = function () { S.lights = P.schemeLights(b.dataset.sch); z.sel = 0; draw(); refresh(); }; });
      side.querySelectorAll('[data-add]').forEach(function (b) { b.onclick = function () { var o = DEF[b.dataset.add]; S.lights.push(P.fromPolar({ type: b.dataset.add, a: o.a, d: o.d, dy: o.dy })); z.sel = S.lights.length - 1; draw(); refresh(); }; });
      side.querySelectorAll('[data-ans]').forEach(function (b) { b.onclick = function () { answer(b.dataset.ans); }; });
      var t = $('pltype'); if (t) t.onchange = function () { sel.type = t.value; draw(); refresh(); };
      var dl = $('pldel'); if (dl) dl.onclick = function () { S.lights.splice(z.sel, 1); z.sel = Math.max(0, z.sel - 1); draw(); refresh(); };
      var hg = $('plh'); if (hg) hg.oninput = function () { sel.y = +hg.value; refresh(); panelSoon(); };
      var nx = $('plnext'); if (nx) nx.onclick = function () { quiz(); };
    }
    var pt2 = 0; function panelSoon() { clearTimeout(pt2); pt2 = setTimeout(function () { draw(); }, 120); }
    function mode(m) {
      var z = S.studio; z.mode = m; z.rep = null; z.cache = false;
      if (m === 'refais') { var pool = P.SCHEME_KEYS.filter(function (k) { return k !== P.classify(S.lights).nom; }); z.cible = pool[Math.floor(Math.random() * pool.length)]; S.lights = [P.fromPolar({ type: 'softbox', a: -20, d: 1.6, dy: 0 })]; z.sel = 0; }
      draw(); refresh(); renderLesson('');
    }
    async function quiz() {
      var z = S.studio, pool = P.SCHEME_KEYS.filter(function (x) { return x !== z.secret; }), k = pool[Math.floor(Math.random() * pool.length)];
      z.secret = k; z.cache = true; z.rep = null; S.lights = P.schemeLights(k);
      draw(); refresh(); bestAperture(); refresh();
      await shoot();
      draw();
    }
    function answer(k) {
      var z = S.studio; if (!z.cache) return;
      var ok = k === z.secret; z.cache = false;
      if (ok) z.bons++;
      z.rep = { ok: ok, t: ok ? 'Oui, un ' + SCHEME_NOM[k] + '.' : 'Non, c\'est un ' + SCHEME_NOM[z.secret] + ' : ' + SCHEME_PROMPT[z.secret][1].split(' : ')[1] + '.' };
      var last = S.shots[S.shots.length - 1]; if (last) showPrompt(last.st, last.m, false);
      draw();
      if (z.ok1 && z.bons >= 3) { S.done.studio = true; renderNav(); renderLesson('<div class="box ok">' + CH().bravo + ' <button class="next">Chapitre suivant</button></div>'); }
      else if (z.bons >= 3) renderLesson('<div class="box know">Trois schémas reconnus. Reste « Refais ».</div>');
    }
    return { show: show, draw: draw, mode: mode, quiz: quiz, answer: answer };
  })();

  /* ---------- branchements ---------- */
  function setVal(k, v) { S[k] = v; Cam.set({ ai: S.ai, si: S.si, fi: S.fi }); refresh(); }
  var MAX = { ai: 6, si: 10, fi: 13, ci: 3 };
  document.querySelectorAll('.dial').forEach(function (el) {
    el.querySelectorAll('button').forEach(function (b) {
      b.onclick = function () {
        var k = el.dataset.k; if (k === 'si' && cine()) k = 'ci';
        if (k === 'fi' && CH().autoFocus) return;
        setVal(k, Math.max(0, Math.min(MAX[k], S[k] + (+b.dataset.d))));
      };
    });
  });
  var pv = $('pv');
  pv.addEventListener('pointerdown', function (e) { e.preventDefault(); setPreview(true); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { pv.addEventListener(ev, function () { if (S.preview) setPreview(false); }); });
  $('shoot').onclick = shoot;
  window.addEventListener('keydown', function (e) { if (e.code === 'Space' && e.target === document.body) { e.preventDefault(); shoot(); } });

  Cam.init($('stage'), $('tip'));
  $('loading').remove();
  Cam.on('change', function (v) { S.ai = v.ai; S.si = v.si; S.fi = v.fi; refresh(); });
  Cam.on('shoot', shoot);
  Cam.on('preview', setPreview);
  Cam.on('geste', function (p) { if (CH().charge) Charge.geste(p); });
  Cam.on('tireFin', function (x) { if (CH().charge) Charge.tire(x); });
  // la pièce touchée sur l'appareil (pour le chapitre des pièces)
  var gotPart = false;
  Cam.on('part', function (p) { gotPart = true; answerQuiz(p); });
  var downAt = null;
  $('stage').addEventListener('pointerdown', function (e) { downAt = { x: e.clientX, y: e.clientY }; }, true);
  $('stage').addEventListener('pointerup', function (e) {
    if (!S.quiz || !downAt || gotPart) return;
    if (Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 6) return;
    var p = nearestPart(e); if (p) answerQuiz(p);
  }, true);

  // ?chap=objectifs ou ?chap=8
  var cq = q.get('chap'), ci = 0;
  if (cq) { K.chapitres.forEach(function (c, i) { if (c.id === cq || String(i + 1) === cq) ci = i; }); }
  setChapter(ci);
  $('empty').textContent = 'La scène se prépare…';
  requestAnimationFrame(vfLoop);

  P.init().then(async function () {
    S.ready = true; $('shoot').disabled = !!CH().charge; $('empty').textContent = 'Ta photo sortira ici.';
    if (studioOn() && !S.lights.length) { S.lights = P.schemeLights('rembrandt'); Plan.draw(); }
    refresh(); vfDirty = true;
    await demo(q.get('demo'));
  }).catch(function (e) { console.error(e); $('empty').textContent = 'La scène n\'a pas pu se charger.'; });

  /* ---------- ?demo=… pose les réglages et déclenche (captures, vidéos) ---------- */
  function chapIdx(id) { for (var i = 0; i < K.chapitres.length; i++) if (K.chapitres[i].id === id) return i; return 0; }
  function bestAperture() { var best = 1e9, a0 = 0; for (var a = 0; a < 7; a++) { S.ai = a; var d = Math.abs(P.delta(settings())); if (d < best) { best = d; a0 = a; } } S.ai = a0; }
  function bestSpeed() { var best = 1e9, s0 = 0; for (var s = 0; s < 11; s++) { S.si = s; var d = Math.abs(P.delta(settings())); if (d < best) { best = d; s0 = s; } } S.si = s0; }
  function pose(id, o) { setChapter(chapIdx(id)); Object.keys(o || {}).forEach(function (k) { S[k] = o[k]; }); if (o && o.focal && !o.dist) S.dist = (studioOn() ? P.DIST_STUDIO : P.DIST_FOR)[o.focal]; Cam.set({ ai: S.ai, si: S.si, fi: S.fi }); renderOpts(); refresh(); }
  async function demo(name) {
    if (!name) { document.title = 'Argentique'; return; }
    var D = {
      pieces: async function () { pose('pieces'); },
      f2: async function () { pose('ouverture', { ai: 0, si: 10 }); await shoot(); },
      f16: async function () { pose('ouverture', { ai: 6, si: 4 }); await shoot(); },
      balle: async function () { pose('vitesse', { ai: 6, si: 10 }); await shoot(); },
      juste: async function () { pose('posemetre', { si: 9 }); bestAperture(); refresh(); await shoot(); },
      soleil: async function () { pose('lumiere', { si: 9 }); bestAperture(); refresh(); await shoot(); },
      reflecteur: async function () { pose('lumiere', { si: 9, reflector: true }); bestAperture(); refresh(); await shoot(); },
      face: async function () { pose('angle-lumiere', { angle: 'face', si: 9 }); bestAperture(); refresh(); await shoot(); },
      contre: async function () { pose('angle-lumiere', { angle: 'contre', si: 9 }); bestAperture(); S.ai = Math.max(0, S.ai - 2); refresh(); await shoot(); },
      plongee: async function () { pose('angle-camera', { camH: 'plongee', si: 9 }); bestAperture(); refresh(); await shoot(); },
      'contre-plongee': async function () { pose('angle-camera', { camH: 'contre', dist: 1.5, si: 9 }); bestAperture(); refresh(); await shoot(); },
      objectifs: async function () {
        pose('objectifs', { focal: 24, ai: 1 }); bestSpeed(); refresh(); await shoot();
        S.focal = 135; S.dist = P.DIST_FOR[135]; renderOpts(); bestSpeed(); refresh(); await shoot();
        $('cmp').scrollIntoView({ block: 'center' });
      },
      films: async function () { pose('pellicules', { film: 'portra', si: 10 }); bestAperture(); refresh(); await shoot(); $('cmp').scrollIntoView({ block: 'center' }); },
      soir: async function () { pose('pellicules', { film: q.get('film') || 'cine', preset: 'soir', ai: 0 }); bestSpeed(); refresh(); await shoot(); },
      cinema: async function () { pose('cinema', { ci: +(q.get('ci') || 1) }); bestAperture(); refresh(); await shoot(); await new Promise(function (k) { setTimeout(k, +(q.get('t') || 400)); }); },
      inverse: async function () { pose('inverse', { focal: 85, angle: 'contre', ai: 1, film: 'ektar' }); bestSpeed(); refresh(); await shoot(); },
      charge1: async function () { await gestes(['rewind', 'cartridge']); Cam.view('charge'); },
      charge2: async function () { await gestes(['rewind', 'cartridge', 'rewind', 'tire', 'spool', 'advance']); Cam.view('pignon'); },
      charge3: async function () { await gestes(['rewind', 'cartridge', 'rewind', 'tire', 'spool', 'advance', 'back', 'shutter', 'advance', 'shutter', 'advance']); Cam.view('compteur'); },
      voile: async function () { await gestes(['rewind', 'cartridge', 'rewind', 'tire', 'spool', 'advance', 'back', 'shutter', 'advance', 'shutter', 'advance', 'rewind', 'rewind']); },
      fin: async function () { await gestes(['rewind', 'cartridge', 'rewind', 'tire', 'spool', 'advance', 'back', 'shutter', 'advance', 'shutter', 'advance', 'rewind', 'rewind', 'rewindRelease', 'rewind', 'rewind', 'rewind', 'rewind', 'rewind']); },
      plan: async function () { pose('studio'); S.lights = P.schemeLights(q.get('s') || 'rembrandt'); Plan.draw(); refresh(); },
      schema: async function () { pose('studio', { focal: +(q.get('f') || 85) }); S.lights = P.schemeLights(q.get('s') || 'rembrandt'); Plan.draw(); bestAperture(); refresh(); await shoot(); },
      prompt: async function () { pose('libre', { angle: 'contre', ai: 2, focal: 85, film: 'ektar' }); bestSpeed(); refresh(); await shoot(); $('prompt').scrollIntoView({ block: 'end' }); }
    }[name];
    // rejoue les gestes du chargement, dans l'ordre, comme un élève ; « tire » fait glisser l'amorce jusqu'à la bobine
    async function gestes(list) {
      pose('charger');
      for (var i = 0; i < list.length; i++) {
        if (S.load.fait) Charge.suivant();
        if (list[i] === 'tire') { Cam.etatChargement({ lead: Cam.REPERES.bobine }); await new Promise(function (k) { setTimeout(k, 500); }); Charge.tire(Cam.REPERES.bobine); }
        else await Charge.geste(list[i]);
        await new Promise(function (k) { setTimeout(k, 300); });
      }
    }
    if (D) { await D(); document.title = 'Argentique · fini'; }
    else document.title = 'Argentique';
  }
})();
