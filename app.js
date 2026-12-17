/* 可能性星图 · app.js —— 3D × AI 可能性星图 */
(function () {
  'use strict';

  var D = DATA;
  function $(s, r) { return (r || document).querySelector(s); }
  function $all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }

  var SK = {}, SW = {}, DIR = {}, META = {}, ABID = {};
  D.skills.forEach(function (s) { SK[s.id] = s; });
  D.abilities.forEach(function (a) { ABID[a.id] = a; });
  D.software.forEach(function (s) { SW[s.id] = s; });
  D.meta.forEach(function (m) { META[m.id] = m; });
  D.directions.forEach(function (d) { DIR[d.id] = d; });

  // ============================================================
  // state
  // ============================================================
  var SAVE_KEY = "kx-star-v1";
  function defaults() { return { meta: '3d', added: [], lv: {}, focus: null, goal: null, sound: true, intro: false, cond: { time: 'mid', money: '0', market: 'cn', face: 'yes' }, partner: null }; }

  function load() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return defaults();
      var o = JSON.parse(raw), s = defaults(), k;
      for (k in o) if (Object.prototype.hasOwnProperty.call(o, k)) s[k] = o[k];
      s.added = (s.added || []).filter(function (id) { return !!SW[id]; });
      if (!s.focus || s.added.indexOf(s.focus) < 0) s.focus = s.added.length ? s.added[s.added.length - 1] : null;
      s.lv = s.lv || {};
      for (k in s.lv) { if (!SK[k] || !(s.lv[k] > 0)) delete s.lv[k]; }
      if (!META[s.meta]) s.meta = '3d';
      if (!s.goal || !DIR[s.goal]) s.goal = null;
      if (typeof s.sound !== 'boolean') s.sound = true;
      if (!s.cond) s.cond = { time: 'mid', money: '0', market: 'cn', face: 'yes' };
      return s;
    } catch (e) { return defaults(); }
  }
  function b64uEnc(s) { return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function b64uDec(s) { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return decodeURIComponent(escape(atob(s))); }
  var state = load();
  (function () {
    try {
      var m = location.hash.match(/[#&]p=1\.([A-Za-z0-9_-]+)/);
      if (m) {
        var o = JSON.parse(b64uDec(m[1]));
        if (o && o.lv) state.partner = { n: String(o.n || '朋友'), lv: o.lv, c: o.c || null };
        history.replaceState(null, '', location.pathname + location.search);
      }
    } catch (e) {}
  })();
  var saveTimer = 0;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) {}
    }, 100);
  }
  window.addEventListener('beforeunload', function () {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) {}
  });

  // ============================================================
  // geometry
  // ============================================================
  var HUB_R = 128, DIR_R = 610, DIR_RINGS = [470, 610, 740];
  var ROW_U0 = 46, ROW_DU = 30, COL_V = 62;
  var FAN_CAPS = [4, 5, 5, 5, 4, 3, 3, 3, 3, 3];
  var DIR_C = 116.24;

  var fanCache = {};
  var mctx = document.createElement('canvas').getContext('2d');
  var MFONT = '12px "Inter","Segoe UI","PingFang SC","微软雅黑",system-ui,sans-serif';
  function textW(s) { mctx.font = MFONT; return mctx.measureText(s).width; }
  var FAN_MAXW = 352, FAN_GAP = 12;

  function fanPts(swId) {
    if (fanCache[swId]) return fanCache[swId];
    var ids = D.bySw[swId] || [];
    var rows = [], cur = [], w = 0;
    ids.forEach(function (id) {
      var pw = textW(SK[id].name) + 45 + FAN_GAP;
      if (cur.length && w + pw > FAN_MAXW) { rows.push(cur); cur = []; w = 0; }
      cur.push(id); w += pw;
    });
    if (cur.length) rows.push(cur);
    var map = {};
    rows.forEach(function (row, ri) {
      var ws = row.map(function (id) { return textW(SK[id].name) + 45; });
      var total = 0;
      ws.forEach(function (x) { total += x; });
      total += (row.length - 1) * FAN_GAP;
      var x = -total / 2;
      var u = ROW_U0 + ri * ROW_DU;
      row.forEach(function (id, i) {
        map[id] = [x + ws[i] / 2, u];
        x += ws[i] + FAN_GAP;
      });
    });
    var out = ids.map(function (id) { return map[id]; });
    fanCache[swId] = out;
    return out;
  }

  var layout = {};
  var HUB_FONT = '700 13px "Inter","Segoe UI","PingFang SC","微软雅黑",system-ui,sans-serif';
  var HUB_CFONT = '500 10px "Inter","Segoe UI","PingFang SC","微软雅黑",system-ui,sans-serif';
  function textWf(s, font) { mctx.font = font; return mctx.measureText(s).width; }
  function hubEstW(swId) {
    var nw = textWf(SW[swId].name, HUB_FONT);
    var cw = textWf('已点亮 99', HUB_CFONT);
    return Math.ceil(42 + nw + cw) + 10;
  }

  var comboList = [], comboByKey = {};
  function abilityLvOf(lv, abId) {
    var ids = D.abSkills[abId] || [], m = 0;
    for (var i = 0; i < ids.length; i++) { var v = lv[ids[i]] || 0; if (v > m) m = v; }
    return m;
  }
  function abilityLv(abId) { return abilityLvOf(state.lv, abId); }
  function buildCombosFor(lv, cond) {
    var out = [];
    cond = cond || state.cond || {};
    D.abilities.forEach(function (ab) {
      if (!ab.offer) return;
      var L = abilityLvOf(lv, ab.id);
      if (!L) return;
      D.comboModes.forEach(function (m) {
        if (m.id === 'oversea' && cond.market !== 'abroad') return;
        var bN = 0, bH = 0;
        m.boosts.forEach(function (id) { bN++; if (abilityLvOf(lv, id) >= 1) bH++; });
        var mc = Math.min(L, m.mlv) / m.mlv;
        var bc = bN ? bH / bN : 1;
        var sc = mc * 0.55 + bc * 0.35 + 0.10;
        if (m.id === 'studio' && (cond.time === 'low' || cond.money === '0')) sc *= 0.55;
        if (m.id === 'content' && cond.face === 'no' && !(abilityLvOf(lv, 'ab-write') > 0)) sc *= 0.8;
        if (m.id === 'oversea') sc += 0.12;
        if (sc < 0.30) return;
        out.push({ key: ab.id + '|' + m.id, ab: ab, m: m, L: L, score: sc, pct: Math.round(sc * 100), name: ab.offer + m.suffix });
      });
    });
    out.sort(function (x, y) { return y.score - x.score; });
    return out;
  }
  function buildCombos() { return buildCombosFor(state.lv, state.cond); }

  function computeLayout() {
    layout = {};
    var focus = state.focus;
    if (focus && state.added.indexOf(focus) >= 0) {
      var hx = 0, hy = -HUB_R;
      layout[focus] = { x: hx, y: hy };
      var ids = D.bySw[focus] || [];
      var pts = fanPts(focus);
      ids.forEach(function (sid, j) {
        var v = pts[j][0], u = pts[j][1];
        layout[sid] = { x: hx + v, y: hy - u };
      });
    }
    // 其余软件：在中心下方排成居中的「坞」，按宽度流式换行，永不叠在一起
    var others = state.added.filter(function (id) { return id !== focus; });
    var gapX = 16, rowH = 42, maxW = 500, startY = 100;
    var rows = [], cur = [], cw = 0;
    others.forEach(function (id) {
      var w = hubEstW(id);
      if (cur.length && cw + w > maxW) { rows.push(cur); cur = []; cw = 0; }
      cur.push([id, w]); cw += w + gapX;
    });
    if (cur.length) rows.push(cur);
    var rowStep = rowH;
    if (rows.length > 1) {
      var avail = 330 - startY;
      rowStep = Math.min(rowH, Math.max(36, avail / (rows.length - 1)));
    }
    rows.forEach(function (row, ri) {
      var total = -gapX;
      row.forEach(function (it) { total += it[1] + gapX; });
      var x = -total / 2;
      var y = startY + ri * rowStep;
      row.forEach(function (it) {
        layout[it[0]] = { x: x + it[1] / 2, y: y };
        x += it[1] + gapX;
      });
    });
    // 出路 = 岗位方向 + 能力组合：自适应排布 —— 每个节点按自己标签宽度占角度，一圈塞不下自动开下一圈
    var exits = [];
    D.directions.forEach(function (d) { exits.push({ id: d.id, label: d.name }); });
    comboList.forEach(function (c) { exits.push({ id: c.key, label: c.name }); });
    var RINGS = [470, 610, 740, 870, 1000, 1130];
    var GAPX = 18;
    var ri = 0, ang = -Math.PI / 2, began = ang;
    var LABFONT = '10px "Inter","Segoe UI","PingFang SC","微软雅黑",system-ui,sans-serif';
    exits.forEach(function (ex) {
      var w = Math.max(textWf(ex.label, LABFONT) + 4, 34) + GAPX;
      var R = RINGS[ri] || RINGS[RINGS.length - 1];
      var th = w / R;
      if (ang + th > began + Math.PI * 2 && ri < RINGS.length - 1) { ri++; ang = began; R = RINGS[ri]; th = w / R; }
      var mid = ang + th / 2;
      layout[ex.id] = { x: Math.cos(mid) * R, y: Math.sin(mid) * R };
      ang += th;
    });
  }

  // ============================================================
  // DOM
  // ============================================================
  var stage = $('#stage'), world = $('#world'), nodesEl = $('#nodes'), linksEl = $('#links');
  var hintEl = $('#hint'), inspectorEl = $('#inspector'), codexEl = $('#codex'), routeEl = $('#route');
  var tipEl = $('#tooltip'), discWrap = $('#discWrap'), toastsEl = $('#toasts');
  var fxc = $('#fx'), fxCtx = fxc.getContext('2d');
  var swListEl = $('#swList'), metaListEl = $('#metaList');
  var palEl = $('#palette'), palInput = $('#palInput'), palResults = $('#palResults');
  var welcomeEl = $('#welcome'), helpEl = $('#help');
  var firstHintEl = $('#firstHint');
  var view = { x: 0, y: 0, k: 1 };
  var viewAnim = null;
  var userMoved = false;

  // ============================================================
  // view transform
  // ============================================================
  function applyView(anim) {
    var t = 'translate(' + view.x + 'px, ' + view.y + 'px) scale(' + view.k + ')';
    var from = world.style.transform || t;
    world.style.transform = t;
    if (anim && world.animate && from !== t) {
      try {
        if (viewAnim) viewAnim.cancel();
        viewAnim = world.animate([{ transform: from }, { transform: t }], { duration: 480, easing: 'cubic-bezier(.22,.8,.25,1)' });
      } catch (e) {}
    }
  }

  function fitView(anim) {
    var W = stage.clientWidth, H = stage.clientHeight;
    if (!W || !H) return;
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    function add(p, pad) {
      if (!p) return;
      x0 = Math.min(x0, p.x - pad); x1 = Math.max(x1, p.x + pad);
      y0 = Math.min(y0, p.y - pad); y1 = Math.max(y1, p.y + pad);
    }
    D.directions.forEach(function (d) { add(layout[d.id], 32); });
    comboList.forEach(function (c) { add(layout[c.key], 40); });
    add({ x: 0, y: 0 }, 46);
    state.added.forEach(function (sw) {
      add(layout[sw], 86);
      (D.bySw[sw] || []).forEach(function (sid) { add(layout[sid], 56); });
    });
    var bw = Math.max(1, x1 - x0), bh = Math.max(1, y1 - y0);
    var topBand = 98;
    var H2 = Math.max(140, H - topBand);
    view.k = clamp(Math.min(W / (bw + 60), H2 / (bh + 40)), 0.3, 1.12);
    view.x = W / 2 - (x0 + x1) / 2 * view.k;
    view.y = topBand + H2 / 2 - (y0 + y1) / 2 * view.k;
    applyView(anim);
  }

  function focusWorld(wx, wy, k) {
    var W = stage.clientWidth, H = stage.clientHeight;
    view.k = clamp(k, 0.3, 2.2);
    view.x = W / 2 - wx * view.k;
    view.y = H / 2 - wy * view.k;
    applyView(true);
    userMoved = true;
  }

  function worldToScreen(wx, wy) { return { x: view.x + wx * view.k, y: view.y + wy * view.k }; }

  // ============================================================
  // FX (canvas particles + rings)
  // ============================================================
  var fxW = 0, fxH = 0;
  function sizeFx() {
    var r = stage.getBoundingClientRect();
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    fxW = Math.max(1, Math.round(r.width));
    fxH = Math.max(1, Math.round(r.height));
    fxc.width = Math.round(fxW * dpr); fxc.height = Math.round(fxH * dpr);
    fxc.style.width = fxW + 'px'; fxc.style.height = fxH + 'px';
    fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  var parts = [], rings = [], fxLast = 0;

  function fxBurst(sx, sy, o) {
    o = o || {};
    var n = o.n || 12, col = o.color || '#ffc53d', sp = o.speed || 130;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2;
      var v = 30 + Math.random() * sp;
      parts.push({
        x: sx, y: sy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 14,
        t: 0, life: 420 + Math.random() * 420, size: 1.2 + Math.random() * 2.2, col: col
      });
    }
  }

  function fxRing(sx, sy, o) {
    o = o || {};
    rings.push({ x: sx, y: sy, t: 0, life: o.life || 520, r0: o.r0 || 8, r1: o.r1 || 120, col: o.color || '#ffc53d', w: o.w || 2 });
  }

  function fxLoop(t) {
    requestAnimationFrame(fxLoop);
    if (!fxLast) fxLast = t;
    var dt = Math.min(48, t - fxLast); fxLast = t;
    if (!fxW || !fxH) return;
    fxCtx.clearRect(0, 0, fxW, fxH);
    if (!parts.length && !rings.length) return;
    fxCtx.globalCompositeOperation = 'lighter';
    for (var i = parts.length - 1; i >= 0; i--) {
      var p = parts[i];
      p.t += dt;
      if (p.t >= p.life) { parts.splice(i, 1); continue; }
      var k = dt / 16.7;
      p.x += p.vx * k; p.y += p.vy * k;
      p.vx *= Math.pow(0.985, k); p.vy = p.vy * Math.pow(0.985, k) + p.g * k;
      var a = 1 - p.t / p.life;
      fxCtx.globalAlpha = Math.max(0, a);
      fxCtx.fillStyle = p.col;
      fxCtx.beginPath(); fxCtx.arc(p.x, p.y, p.size * (0.4 + a * 0.6), 0, 6.2832); fxCtx.fill();
    }
    for (var j = rings.length - 1; j >= 0; j--) {
      var r = rings[j]; r.t += dt;
      if (r.t >= r.life) { rings.splice(j, 1); continue; }
      var u = r.t / r.life, e = 1 - Math.pow(1 - u, 3);
      fxCtx.globalAlpha = (1 - u) * 0.85;
      fxCtx.strokeStyle = r.col;
      fxCtx.lineWidth = r.w * (1 - u * 0.7);
      fxCtx.beginPath(); fxCtx.arc(r.x, r.y, r.r0 + (r.r1 - r.r0) * e, 0, 6.2832); fxCtx.stroke();
    }
    fxCtx.globalAlpha = 1;
    fxCtx.globalCompositeOperation = 'source-over';
  }

  function floatText(sx, sy, text, cls) {
    var d = document.createElement('div');
    d.className = 'float-text' + (cls ? ' ' + cls : '');
    d.textContent = text;
    d.style.left = sx + 'px'; d.style.top = sy + 'px';
    stage.appendChild(d);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 900);
  }

  // ============================================================
  // tooltip
  // ============================================================
  var tipFor = null;

  function tipShow(html, e) {
    tipEl.innerHTML = html;
    tipEl.classList.add('show');
    tipMove(e);
  }
  function tipMove(e) {
    var r = stage.getBoundingClientRect();
    var x = e.clientX - r.left + 18, y = e.clientY - r.top + 16;
    var tw = tipEl.offsetWidth || 300, th = tipEl.offsetHeight || 120;
    if (x + tw > r.width - 8) x = e.clientX - r.left - tw - 14;
    if (y + th > r.height - 8) y = Math.max(8, e.clientY - r.top - th - 12);
    tipEl.style.left = Math.max(6, x) + 'px';
    tipEl.style.top = Math.max(6, y) + 'px';
  }
  function tipHide() { tipEl.classList.remove('show'); tipFor = null; }

  // ============================================================
  // sidebar
  // ============================================================
  function paintMeta() {
    var html = '';
    D.meta.forEach(function (m) {
      html += '<button class="meta-btn' + (state.meta === m.id ? ' on' : '') + '" data-meta="' + m.id + '" title="' + esc(m.name + ' — ' + m.sub) + '" style="--mc:' + m.color + '">' +
        '<span class="mn">' + esc(m.name) + '</span><span class="ms">' + esc(m.sub) + '</span></button>';
    });
    metaListEl.innerHTML = html;
  }

  function paintSwList() {
    var st = swListEl.scrollTop;
    var html = '';
    D.software.filter(function (s) { return s.meta === state.meta; }).forEach(function (s) {
      var added = state.added.indexOf(s.id) >= 0;
      html += '<button class="sw-item' + (added ? ' added' : '') + '" data-sw="' + s.id + '" title="' + esc(s.blurb) + '" style="--c:' + s.color + '">' +
        '<span class="sw-dot"></span><span class="sw-name">' + esc(s.name) + '</span>' +
        (added ? '<span class="sw-n">' + D.bySw[s.id].length + '</span>' : '<span class="sw-add">＋ 接入</span>') +
        '</button>';
    });
    swListEl.innerHTML = html;
    swListEl.scrollTop = st;
  }

  function setMeta(id) {
    if (!META[id] || state.meta === id) return;
    state.meta = id;
    paintMeta(); paintSwList(); updateRoute(); save();
    Snd.tick();
  }

  // ============================================================
  // node elements
  // ============================================================
  var dirEls = new Map(), skEls = new Map(), hubEls = new Map(), comboEls = new Map();

  function renderDirectionNodes() {
    var html = '';
    D.directions.forEach(function (d) {
      var b = document.createElement('button');
      b.className = 'node dir d-fog';
      b.dataset.dir = d.id;
      b.innerHTML = '<span class="d-wrap"><span class="d-mark">' +
        '<svg viewBox="0 0 44 44" aria-hidden="true"><circle class="d-track" cx="22" cy="22" r="18.5"></circle>' +
        '<circle class="d-prog" cx="22" cy="22" r="18.5"></circle></svg>' +
        '<span class="d-q">?</span></span><span class="d-label"></span></span>';
      nodesEl.appendChild(b);
      dirEls.set(d.id, b);
    });
  }

  function createSoftwareNodes(swId, animate) {
    var sw = SW[swId];
    var hub = document.createElement('button');
    hub.className = 'node hub' + (animate ? ' enter' : '');
    hub.dataset.sw = swId;
    hub.style.setProperty('--c', sw.color);
    if (animate) hub.style.setProperty('--d', '0ms');
    hub.innerHTML = '<span class="n-inner"><i class="hub-dot"></i><span class="hub-name">' + esc(sw.name) + '</span><span class="hub-count">' + D.bySw[swId].length + '</span><span class="hub-del" role="button" title="删除该软件（连同已点亮的技能）">−</span><svg class="hub-trap" viewBox="0 0 240 60" preserveAspectRatio="none" aria-hidden="true"><path vector-effect="non-scaling-stroke" d="M30 4 C100 2 140 2 210 4 C229 5 236 14 232 26 C224 42 208 54 186 55 C150 58 90 58 54 55 C32 54 16 42 8 26 C4 14 11 5 30 4 Z"/></svg></span>';
    nodesEl.appendChild(hub);
    hubEls.set(swId, hub);

    var ids = D.bySw[swId] || [];
    ids.forEach(function (sid, j) {
      var s = SK[sid];
      var b = document.createElement('button');
      b.className = 'node skill lv0' + (animate ? ' enter' : '');
      b.dataset.skill = sid;
      b.style.setProperty('--c', sw.color);
      if (animate) b.style.setProperty('--d', (70 + j * 16) + 'ms');
      b.innerHTML = '<span class="n-inner"><span class="sk-name">' + esc(s.name) + '</span><span class="pips"><i></i><i></i><i></i></span></span>';
      nodesEl.appendChild(b);
      skEls.set(sid, b);
    });

    if (animate) {
      setTimeout(function () {
        var list = [hub];
        ids.forEach(function (sid) { list.push(skEls.get(sid)); });
        list.forEach(function (el) { if (el) el.classList.remove('enter'); });
      }, 70 + ids.length * 16 + 640);
    }
  }

  function renderComboNodes() {
    comboEls.forEach(function (el) { if (el.parentNode) el.parentNode.removeChild(el); });
    comboEls.clear();
    comboList.forEach(function (c) {
      var b = document.createElement('button');
      b.className = 'node dir cnode ' + (c.pct >= 70 ? 'd-unlocked' : 'd-near');
      b.dataset.combo = c.key;
      b.innerHTML = '<span class="d-wrap"><span class="d-mark">' +
        '<svg viewBox="0 0 44 44" aria-hidden="true"><circle class="d-track" cx="22" cy="22" r="18.5"></circle>' +
        '<circle class="d-prog" cx="22" cy="22" r="18.5"></circle></svg>' +
        '<span class="d-q">' + c.pct + '</span></span><span class="d-label">' + esc(c.name) + '</span></span>';
      nodesEl.appendChild(b);
      var prog = b.querySelector('.d-prog');
      if (prog) prog.style.strokeDashoffset = String(DIR_C * (1 - Math.min(1, c.pct / 100)));
      comboEls.set(c.key, b);
    });
  }
  var sparkCount = 0;
  function partnerLvMap() {
    var p = state.partner; if (!p || !p.lv) return null;
    var m = {}, k;
    for (k in state.lv) m[k] = state.lv[k];
    for (k in p.lv) { var v = p.lv[k] || 0; if (v > (m[k] || 0)) m[k] = v; }
    return m;
  }
  function partnerCond() {
    var a = state.cond || {}, b = (state.partner && state.partner.c) || {};
    var tr = { time: { low: 0, mid: 1, high: 2 }, money: { '0': 0, low: 1, high: 2 } };
    function pick(k) { return (tr[k][a[k]] || 0) >= (tr[k][b[k]] || 0) ? a[k] : b[k]; }
    return {
      time: pick('time'), money: pick('money'),
      market: (a.market === 'abroad' || b.market === 'abroad') ? 'abroad' : ((a.market === 'cn' || b.market === 'cn') ? 'cn' : (a.market || 'cn')),
      face: (a.face === 'yes' || b.face === 'yes') ? 'yes' : 'no'
    };
  }
  function refreshCombos() {
    var all;
    if (state.partner && state.partner.lv) {
      var duo = buildCombosFor(partnerLvMap(), partnerCond());
      var solo = buildCombosFor(state.lv, state.cond);
      var soloSet = {};
      solo.forEach(function (c) { soloSet[c.key] = 1; });
      all = duo.filter(function (c) { return !soloSet[c.key]; });
      sparkCount = all.length;
    } else { all = buildCombos(); sparkCount = 0; }
    var out = [], perAb = {}, perMode = {};
    for (var i = 0; i < all.length && out.length < 10; i++) {
      var c = all[i];
      var a = perAb[c.ab.id] || 0, m = perMode[c.m.id] || 0;
      if (a >= 2 || m >= 3) continue;
      perAb[c.ab.id] = a + 1; perMode[c.m.id] = m + 1;
      out.push(c);
    }
    comboList = out;
    comboByKey = {};
    comboList.forEach(function (c) { comboByKey[c.key] = c; });
    renderComboNodes();
  }
  function renderPairBar() {
    var el = document.getElementById('pairBar'); if (!el) return;
    if (!state.partner) { el.classList.remove('show'); el.innerHTML = ''; return; }
    el.classList.add('show');
    el.innerHTML = '<span class="pb-k">👥 搭档</span><span class="pb-t">你 × ' + esc(state.partner.n || '朋友') + '</span>' +
      '<span class="pb-n">火花 ' + sparkCount + ' 条</span>' +
      '<button type="button" id="pairExit" class="pb-x">退出</button>';
  }
  function renderCondList() {
    var box = document.getElementById('condList'); if (!box) return;
    var html = '';
    Object.keys(D.conditions).forEach(function (k) {
      var def = D.conditions[k];
      html += '<div class="cond-row"><span class="cond-k">' + esc(def.label) + '</span><span class="cond-opts">';
      def.opts.forEach(function (o) {
        html += '<button type="button" class="co' + (state.cond[k] === o.id ? ' on' : '') + '" data-ck="' + k + '" data-cv="' + o.id + '">' + esc(o.n) + '</button>';
      });
      html += '</span></div>';
    });
    box.innerHTML = html;
  }

  var condListEl = document.getElementById('condList');
  if (condListEl) condListEl.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.co') : null;
    if (!b || !b.dataset.ck) return;
    state.cond[b.dataset.ck] = b.dataset.cv;
    save();
    afterStateChange();
  });

  function createCore() {
    var c = document.createElement('div');
    c.className = 'core';
    c.id = 'core';
    c.title = '点我 · 写下你的目标，帮你找路径';
    c.innerHTML = '<span class="core-ring"></span><span class="core-dot"></span><span class="core-lab">你</span>';
    nodesEl.insertBefore(c, nodesEl.firstChild);
    c.style.left = '0px'; c.style.top = '0px';
  }

  function applyLayout() {
    comboEls.forEach(function (el, id) { var p = layout[id]; if (p) { el.style.left = p.x + 'px'; el.style.top = p.y + 'px'; } });
    dirEls.forEach(function (el, id) { var p = layout[id]; if (p) { el.style.left = p.x + 'px'; el.style.top = p.y + 'px'; } });
    hubEls.forEach(function (el, id) { var p = layout[id]; if (p) { el.style.left = p.x + 'px'; el.style.top = p.y + 'px'; } });
    skEls.forEach(function (el, id) { var p = layout[id]; if (p) { el.style.left = p.x + 'px'; el.style.top = p.y + 'px'; } });
  }

  // ============================================================
  // direction state
  // ============================================================
  function bestOfSlot(s) {
    var best = 0;
    (s.any || []).forEach(function (id) { var v = state.lv[id] || 0; if (v > best) best = v; });
    return best;
  }
  function dirHasSkill(d, id) {
    if (d.req && d.req[id]) return true;
    var a = d.any || [];
    for (var i = 0; i < a.length; i++) if (a[i].any && a[i].any.indexOf(id) >= 0) return true;
    return false;
  }
  function computeDir(d) {
    var total = 0, got = 0;
    for (var k in d.req) {
      var need = d.req[k], have = state.lv[k] || 0;
      total += need; got += Math.min(have, need);
    }
    (d.any || []).forEach(function (s) { total += s.lv; got += Math.min(bestOfSlot(s), s.lv); });
    var cov = total ? got / total : 0;
    var st = cov >= D.UNLOCK ? 'unlocked' : cov >= D.NEAR ? 'near' : 'fog';
    return { cov: cov, st: st, total: total, got: got };
  }
  var dirInfo = {};
  function recompute() {
    var out = {};
    for (var i = 0; i < D.directions.length; i++) out[D.directions[i].id] = computeDir(D.directions[i]);
    return out;
  }

  function paintDirs() {
    D.directions.forEach(function (d) {
      var el = dirEls.get(d.id), inf = dirInfo[d.id];
      if (!el) return;
      el.classList.toggle('d-fog', inf.st === 'fog');
      el.classList.toggle('d-near', inf.st === 'near');
      el.classList.toggle('d-unlocked', inf.st === 'unlocked');
      var prog = el.querySelector('.d-prog');
      prog.style.strokeDashoffset = String(DIR_C * (1 - Math.min(1, inf.cov)));
      var q = el.querySelector('.d-q');
      var lab = el.querySelector('.d-label');
      if (inf.st === 'fog') { q.textContent = ''; lab.textContent = d.name; }
      else if (inf.st === 'near') { q.textContent = String(Math.round(inf.cov * 100)); lab.textContent = d.name; }
      else { q.textContent = '✓'; lab.textContent = d.name; }
    });
  }

  function paintGoal() {
    skEls.forEach(function (el) {
      el.classList.remove('rt');
      var inner = el.querySelector('.n-inner');
      if (inner) inner.removeAttribute('data-rtn');
    });
    dirEls.forEach(function (el) { el.classList.remove('goal'); });
    if (!state.goal || !DIR[state.goal]) return;
    var gel = dirEls.get(state.goal);
    if (gel) gel.classList.add('goal');
    var rt = routeInfo(DIR[state.goal]);
    var n = 0;
    rt.steps.forEach(function (st) {
      if (st.kind !== 'skill') return;
      n++;
      var el = skEls.get(st.id);
      if (el) {
        el.classList.add('rt');
        var inner = el.querySelector('.n-inner');
        if (inner) inner.setAttribute('data-rtn', String(n));
      }
    });
  }

  // ============================================================
  // links
  // ============================================================
  function f1(n) { return Math.round(n * 10) / 10; }
  // 质感的「Houdini 线」：沿半径出发 → 大圆弧拐弯 → 沿半径进入方向节点
  function wirePath(sx, sy, dx, dy) {
    var rS = Math.sqrt(sx * sx + sy * sy) || 1;
    var rD = Math.sqrt(dx * dx + dy * dy) || 1;
    var tS = Math.atan2(sy, sx), tD = Math.atan2(dy, dx);
    var delta = tD - tS;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    if (Math.abs(delta) < 0.05) {
      return 'M' + f1(sx) + ' ' + f1(sy) + 'L' + f1(dx) + ' ' + f1(dy);
    }
    var sign = delta > 0 ? 1 : -1;
    var ad = Math.abs(delta);
    var rM = rS + (rD - rS) * 0.55;
    var rad = Math.min(30, ad * rM * 0.42, Math.abs(rM - rS) * 0.8, Math.abs(rD - rM) * 0.8);
    if (rad < 5) rad = Math.min(6, ad * rM * 0.4);
    var uSx = Math.cos(tS), uSy = Math.sin(tS);
    var uDx = Math.cos(tD), uDy = Math.sin(tD);
    var ash = Math.min(ad * 0.42, rad / rM);
    var ts2 = tS + sign * ash, td2 = tD - sign * ash;
    var Ax = uSx * rM, Ay = uSy * rM;
    var Aix = Ax - uSx * rad, Aiy = Ay - uSy * rad;
    var Aox = Math.cos(ts2) * rM, Aoy = Math.sin(ts2) * rM;
    var Bx = uDx * rM, By = uDy * rM;
    var Bix = Math.cos(td2) * rM, Biy = Math.sin(td2) * rM;
    var Box = Bx + uDx * rad, Boy = By + uDy * rad;
    var sweep = sign > 0 ? 1 : 0;
    return 'M' + f1(sx) + ' ' + f1(sy) +
      'L' + f1(Aix) + ' ' + f1(Aiy) +
      'Q' + f1(Ax) + ' ' + f1(Ay) + ' ' + f1(Aox) + ' ' + f1(Aoy) +
      'A' + f1(rM) + ' ' + f1(rM) + ' 0 0 ' + sweep + ' ' + f1(Bix) + ' ' + f1(Biy) +
      'Q' + f1(Bx) + ' ' + f1(By) + ' ' + f1(Box) + ' ' + f1(Boy) +
      'L' + f1(dx) + ' ' + f1(dy);
  }

  var _dirGeom = null;
  function dirGeom() {
    if (_dirGeom) return _dirGeom;
    var el = null;
    dirEls.forEach(function (e) { if (!el) el = e; });
    if (!el) return { off: -10.5, r: 22 };
    var mk = el.querySelector('.d-mark');
    _dirGeom = {
      off: mk.offsetTop + mk.offsetHeight / 2 - el.offsetHeight / 2,
      r: mk.offsetWidth / 2 + 2
    };
    return _dirGeom;
  }
  // 从节点中心沿径向走多少 px 才到该节点的外框
  function padOut(x, y, el, isDir) {
    var t = Math.atan2(y, x), ux = Math.cos(t), uy = Math.sin(t);
    if (isDir) {
      var g = dirGeom();
      var b = -g.off * uy;
      var d = b * b - (g.off * g.off - g.r * g.r);
      return d > 0 ? Math.max(0, b + Math.sqrt(d)) : Math.max(0, b);
    }
    if (!el) return 0;
    var inn = el.querySelector('.n-inner');
    if (!inn) return 0;
    var hw = inn.offsetWidth / 2 + 3, hh = inn.offsetHeight / 2 + 3;
    var tx = Math.abs(ux) > 1e-6 ? hw / Math.abs(ux) : 1e9;
    var ty = Math.abs(uy) > 1e-6 ? hh / Math.abs(uy) : 1e9;
    return Math.min(tx, ty);
  }
  function trimSrc(x, y, el, isDir) {
    var t = Math.atan2(y, x), p = padOut(x, y, el, isDir);
    return { x: x + Math.cos(t) * p, y: y + Math.sin(t) * p };
  }
  function trimDst(x, y, el, isDir) {
    var t = Math.atan2(y, x), p = padOut(x, y, el, isDir);
    return { x: x - Math.cos(t) * p, y: y - Math.sin(t) * p };
  }

  function renderLinks() {
    var out = [];
    D.directions.forEach(function (d) {
      var inf = dirInfo[d.id];
      var isGoal = state.goal === d.id;
      if (!inf || (inf.st === 'fog' && !isGoal)) return;
      var dp = layout[d.id];
      for (var k in d.req) {
        var have = state.lv[k] || 0;
        if (have <= 0 && !isGoal) continue;
        var raw = layout[k]; if (!raw) continue;
        var cls;
        if (isGoal) cls = have >= d.req[k] ? 'ln-goal-done' : 'ln-goal-miss';
        else cls = inf.st === 'unlocked' ? 'ln-unlocked' : 'ln-near';
        var sp2 = trimSrc(raw.x, raw.y, skEls.get(k), false);
        var dp2 = trimDst(dp.x, dp.y, null, true);
        out.push('<path class="' + cls + '" data-skill="' + k + '" data-dir="' + d.id + '" d="' + wirePath(sp2.x, sp2.y, dp2.x, dp2.y) + '"/>');
      }
      (d.any || []).forEach(function (s) {
        var bid = null, bh = 0;
        (s.any || []).forEach(function (id) { var h = state.lv[id] || 0; if (h > bh) { bh = h; bid = id; } });
        var raw = bid ? layout[bid] : null;
        if (!raw || bh <= 0) return;
        var cls2 = isGoal ? (bh >= s.lv ? 'ln-goal-done' : 'ln-goal-miss') : (inf.st === 'unlocked' ? 'ln-unlocked' : 'ln-near');
        var sp3 = trimSrc(raw.x, raw.y, skEls.get(bid), false);
        var dp3 = trimDst(dp.x, dp.y, null, true);
        out.push('<path class="' + cls2 + '" data-skill="' + bid + '" data-dir="' + d.id + '" d="' + wirePath(sp3.x, sp3.y, dp3.x, dp3.y) + '"/>');
      });
    });
    linksEl.innerHTML = out.join('');
  }

  // ============================================================
  // hover highlight
  // ============================================================
  function clearHover() {
    nodesEl.classList.remove('has-hot');
    $all('.dir.hot', nodesEl).forEach(function (e) { e.classList.remove('hot'); });
    $all('.skill.hot', nodesEl).forEach(function (e) { e.classList.remove('hot'); });
    $all('path.hl', linksEl).forEach(function (e) { e.classList.remove('hl'); });
  }

  function hoverSkill(id) {
    clearHover();
    nodesEl.classList.add('has-hot');
    var rel = {};
    D.directions.forEach(function (d) { if (dirHasSkill(d, id)) rel[d.id] = 1; });
    D.directions.forEach(function (d) {
      var el = dirEls.get(d.id);
      if (el) el.classList.toggle('hot', !!rel[d.id]);
    });
    $all('path[data-skill="' + id + '"]', linksEl).forEach(function (p) { p.classList.add('hl'); });
  }

  function hoverDir(id) {
    clearHover();
    nodesEl.classList.add('has-hot');
    var d = DIR[id];
    var el = dirEls.get(id);
    if (el) el.classList.add('hot');
    for (var k in d.req) {
      var s = skEls.get(k);
      if (s) s.classList.add('hot');
    }
    (d.any || []).forEach(function (slot) {
      (slot.any || []).forEach(function (id2) { var s2 = skEls.get(id2); if (s2) s2.classList.add('hot'); });
    });
    $all('path[data-dir="' + id + '"]', linksEl).forEach(function (p) { p.classList.add('hl'); });
  }

  // ============================================================
  // tooltips content
  // ============================================================
  function pipsHtml(have, need) {
    var h = '';
    for (var i = 0; i < need; i++) h += '<i' + (i < have ? ' class="on"' : '') + '></i>';
    return '<span class="mini-pips">' + h + '</span>';
  }

  function skillTip(id) {
    var s = SK[id], cur = state.lv[id] || 0;
    var html = '<div class="tt-k">技能 · ' + esc(SW[s.sw].name) + '</div>' +
      '<div class="tt-t">' + esc(s.name) + '<span class="tt-lv">Lv ' + cur + ' / 3</span></div>' +
      '<div class="tt-d">' + esc(s.desc) + '</div>';
    var rel = D.directions.filter(function (d) { return dirHasSkill(d, id); });
    if (rel.length) {
      html += '<div class="tt-sec">' + (cur >= 3 ? '已经点满了' : (cur === 0 ? '点亮它，这些方向会动：' : '再点一下：')) + '</div>';
      rel.forEach(function (d) {
        var inf = dirInfo[d.id];
        var total = inf.total;
        var after = cur >= 3 ? inf.cov : Math.min(1, inf.cov + 1 / total);
        var nm = inf.st === 'fog' ? '未探明方向' : d.name;
        var pct = Math.round(inf.cov * 100);
        var apct = Math.round(after * 100);
        var cls = (inf.st === 'fog' ? 'tt-row dimrow' : 'tt-row');
        html += '<div class="' + cls + '"><span>' + esc(nm) + '</span><b>' + pct + '%' + (cur < 3 ? ' → ' + apct + '%' : '') + '</b></div>';
      });
    }
    return html;
  }

  function dirTip(id) {
    var d = DIR[id], inf = dirInfo[id];
    var rows = '';
    for (var k in d.req) {
      var need = d.req[k], have = state.lv[k] || 0;
      var swOk = state.added.indexOf(SK[k].sw) >= 0;
      var ok = have >= need;
      rows += '<div class="tt-req' + (ok ? ' ok' : '') + '"><span class="n">' + esc(SK[k].name) + '</span>' +
        '<span class="v">' + (swOk ? pipsHtml(have, need) + ' <em>' + have + '/' + need + '</em>' : '<em>未接入 ' + esc(SW[SK[k].sw].name) + '</em>') + '</span></div>';
    }
    (d.any || []).forEach(function (slot) {
      var best = bestOfSlot(slot), ok = best >= slot.lv;
      rows += '<div class="tt-req' + (ok ? ' ok' : '') + '"><span class="n">' + esc(slot.label || '任一') + '</span>' +
        '<span class="v"><em>' + Math.min(best, slot.lv) + '/' + slot.lv + '</em></span></div>';
    });
    var extra = inf.st === 'unlocked' ? '' : ' · 还差 ' + routeInfo(d).needUnits + ' 级';
    var sTxt = inf.st === 'unlocked' ? '已点亮' : (inf.st === 'near' ? '正在靠近' : '未点亮');
    return '<div class="tt-k">方向 · ' + sTxt + extra + '</div>' +
      '<div class="tt-t">' + esc(d.name) + '<span class="tt-lv">' + Math.round(inf.cov * 100) + '%</span></div>' +
      '<div class="tt-d">' + esc(d.blurb) + '</div>' + rows +
      '<div class="tt-basis">' + esc(d.basis) + '</div>' +
      ((D.people || []).filter(function (p) { return p.dirs.indexOf(id) >= 0; }).length ? '<div class="tt-sec">代表人物：' + (D.people || []).filter(function (p) { return p.dirs.indexOf(id) >= 0; }).map(function (p) { return esc(p.handle); }).join(' · ') + '</div>' : '');
  }

  // ============================================================
  // hint (next step)
  // ============================================================
  var breadth = {};
  D.skills.forEach(function (s) { breadth[s.id] = 0; });
  D.directions.forEach(function (d) { for (var kk in d.req) breadth[kk] = (breadth[kk] || 0) + 1; });
  D.directions.forEach(function (d) { (d.any || []).forEach(function (s) { (s.any || []).forEach(function (kk) { breadth[kk] = (breadth[kk] || 0) + 1; }); }); });

  function bestNext() {
    if (!state.added.length) {
      return { label: '接入 Houdini', out: '或者按 Tab 搜一个软件', act: { type: 'addsw', id: 'houdini' } };
    }
    var best = null;
    D.directions.forEach(function (d) {
      var inf = dirInfo[d.id];
      if (!inf || inf.st === 'unlocked') return;
      for (var k in d.req) {
        var need = d.req[k], have = state.lv[k] || 0;
        if (have >= need) continue;
        var swId = SK[k].sw;
        if (state.added.indexOf(swId) >= 0) {
          var score = (1 / inf.total) * (0.5 + inf.cov * 1.5) * (1 + 0.10 * (breadth[k] || 0));
          if (!best || score > best.score) {
            best = {
              score: score,
              label: '点亮「' + SK[k].name + '」',
              out: inf.cov > 0 ? (d.name + ' ' + Math.round(inf.cov * 100) + '% → ' + Math.round(Math.min(1, inf.cov + 1 / inf.total) * 100) + '%') : ('会牵动 ' + (breadth[k] || 1) + ' 个方向'),
              act: { type: 'skill', id: k }
            };
          }
        } else if (inf.cov >= 0.45) {
          var pot = 0;
          for (var kk in d.req) {
            if (SK[kk].sw !== swId) continue;
            pot += Math.max(0, d.req[kk] - (state.lv[kk] || 0));
          }
          var score2 = (pot / inf.total) * (0.35 + inf.cov * 1.2) * 0.85;
          if (!best || score2 > best.score) {
            best = {
              score: score2,
              label: '接入「' + SW[swId].name + '」',
              out: d.name + ' 还差 ' + missingCount(d) + ' 块',
              act: { type: 'addsw', id: swId }
            };
          }
        }
      }
    });
    if (!best) {
      // 兜底：当前软件里已经没有可达的下一步了 → 推荐接入一个能接着玩的新软件
      D.directions.forEach(function (d) {
        var inf = dirInfo[d.id];
        if (!inf || inf.st === 'unlocked') return;
        var swSet = {};
        for (var k2 in d.req) {
          if ((state.lv[k2] || 0) >= d.req[k2]) continue;
          var sw2 = SK[k2].sw;
          if (state.added.indexOf(sw2) >= 0) continue;
          swSet[sw2] = 1;
        }
        for (var sw3 in swSet) {
          var pot = 0;
          for (var kk in d.req) { if (SK[kk].sw !== sw3) continue; pot += Math.max(0, d.req[kk] - (state.lv[kk] || 0)); }
          var sc = (pot / inf.total) * (0.3 + inf.cov);
          if (!best || sc > best.score) {
            best = {
              score: sc,
              label: '接入「' + SW[sw3].name + '」',
              out: d.name + ' 还差 ' + missingCount(d) + ' 块',
              act: { type: 'addsw', id: sw3 }
            };
          }
        }
      });
    }
    return best;
  }

  function missingCount(d) {
    var n = 0;
    for (var k in d.req) if ((state.lv[k] || 0) < d.req[k]) n++;
    (d.any || []).forEach(function (s) { if (bestOfSlot(s) < s.lv) n++; });
    return n;
  }

  // ---------- 补全路线：还差什么、先补哪块 ----------
  function routeInfo(d) {
    var inf = dirInfo[d.id] || computeDir(d);
    var total = inf.total, got = inf.got;
    var needUnits = Math.max(0, Math.ceil(D.UNLOCK * total - 1e-9) - got);
    var addedSet = {};
    state.added.forEach(function (s) { addedSet[s] = 1; });
    var defs = [];
    for (var k in d.req) {
      var nl = d.req[k], hv = state.lv[k] || 0;
      if (hv < nl) defs.push({ id: k, sw: SK[k].sw, have: hv, need: nl, add: nl - hv, breadth: breadth[k] || 0, inAdd: !!addedSet[SK[k].sw] });
    }
    (d.any || []).forEach(function (s) {
      if (bestOfSlot(s) >= s.lv) return;
      var bid = null, bScore = -1;
      (s.any || []).forEach(function (id) {
        if (!SK[id]) return;
        var v = state.lv[id] || 0;
        var bonus = state.added.indexOf(SK[id].sw) >= 0 ? 100 : 0;
        var sc = v + bonus;
        if (sc > bScore) { bScore = sc; bid = id; }
      });
      if (!bid) return;
      var hv = state.lv[bid] || 0;
      if (hv < s.lv) defs.push({ id: bid, sw: SK[bid].sw, have: hv, need: s.lv, add: s.lv - hv, breadth: breadth[bid] || 0, inAdd: !!addedSet[SK[bid].sw] });
    });
    defs.sort(function (a, b) {
      if (a.inAdd !== b.inAdd) return a.inAdd ? -1 : 1;
      var ac = a.have > 0 ? 0 : 1, bc = b.have > 0 ? 0 : 1;
      if (ac !== bc) return ac - bc;
      if (a.breadth !== b.breadth) return b.breadth - a.breadth;
      return b.add - a.add;
    });
    var steps = [], seenSw = {}, cum = 0, unlockAt = -1;
    defs.forEach(function (x) {
      if (!x.inAdd && !seenSw[x.sw]) { seenSw[x.sw] = 1; steps.push({ kind: 'addsw', id: x.sw }); }
      cum += x.add;
      steps.push({ kind: 'skill', id: x.id, have: x.have, need: x.need, add: x.add });
      if (unlockAt < 0 && needUnits > 0 && cum >= needUnits) unlockAt = steps.length - 1;
    });
    var fullLeft = 0;
    for (var k2 in d.req) fullLeft += Math.max(0, d.req[k2] - (state.lv[k2] || 0));
    (d.any || []).forEach(function (s) { fullLeft += Math.max(0, s.lv - bestOfSlot(s)); });
    return { needUnits: needUnits, fullLeft: fullLeft, steps: steps, unlockAt: unlockAt, total: total };
  }

  function goalNext() {
    if (!state.goal || !DIR[state.goal]) return null;
    var inf = dirInfo[state.goal];
    if (!inf || inf.st === 'unlocked') return null;
    var d = DIR[state.goal];
    var rt = routeInfo(d);
    if (!rt.steps.length) return null;
    var st0 = rt.steps[0];
    if (st0.kind === 'addsw') {
      return { tag: '路线', label: '接入「' + SW[st0.id].name + '」', out: d.name + ' 还差 ' + rt.needUnits + ' 级', act: { type: 'addsw', id: st0.id } };
    }
    return {
      tag: '路线',
      label: '点亮「' + SK[st0.id].name + '」',
      out: d.name + ' ' + Math.round(inf.cov * 100) + '% → ' + Math.round(Math.min(1, inf.cov + 1 / inf.total) * 100) + '%',
      act: { type: 'skill', id: st0.id }
    };
  }

  function updateHint() {
    var step = goalNext() || bestNext();
    if (!step) { hintEl.classList.remove('show'); return; }
    hintEl.innerHTML = '<span class="h-k">' + (step.tag || '下一步') + '</span>' +
      '<button class="h-go" type="button">' + esc(step.label) + '</button>' +
      (step.out ? '<span class="h-arrow">→</span><span class="h-out">' + esc(step.out) + '</span>' : '');
    hintEl.classList.add('show');
    var go = hintEl.querySelector('.h-go');
    if (go) go.addEventListener('click', function () { runStep(step); });
  }

  function doAction(act) {
    if (!act) return;
    if (act.type === 'addsw') { addSoftware(act.id); return; }
    if (act.type !== 'skill') return;
    var id = act.id, ss = SK[id];
    if (!ss) return;
    if (state.added.indexOf(ss.sw) < 0) addSoftware(ss.sw);
    else if (state.focus !== ss.sw) { setFocus(ss.sw); fitView(true); userMoved = false; }
    var cur = state.lv[id] || 0;
    if (cur < 3) setLevel(id, cur + 1, null);
    flashNode(skEls.get(id));
  }

  function runStep(step) {
    if (step && step.act) doAction(step.act);
  }

  // ============================================================
  // route strip
  // ============================================================
  function buildRoute() {
    var r = D.route;
    var html = '<div class="route-head"><span class="route-dot"></span><span>' + esc(r.name) + '</span><b class="route-state" id="routeState">未激活</b></div><div class="route-line">';
    r.steps.forEach(function (st, i) {
      if (i > 0) html += '<i class="rlink"></i>';
      html += '<button class="rstep" type="button" data-kind="' + st.kind + '" data-id="' + st.id + '">' + esc(st.label) + '</button>';
    });
    html += '</div>';
    routeEl.innerHTML = html;
  }

  function updateRoute() {
    if (!routeEl.firstChild) buildRoute();
    var on = 0;
    $all('.rstep', routeEl).forEach(function (el) {
      var kind = el.dataset.kind, id = el.dataset.id;
      var active = false, done = false;
      if (kind === 'meta') active = state.meta === id;
      else if (kind === 'software') active = state.added.indexOf(id) >= 0;
      else if (kind === 'direction') {
        var inf = dirInfo[id];
        active = inf && inf.st !== 'fog';
        done = inf && inf.st === 'unlocked';
      }
      el.classList.toggle('on', !!active);
      el.classList.toggle('done', !!done);
      if (done) on++;
    });
    var stEl = document.getElementById('routeState');
    if (stEl) stEl.textContent = on >= 3 ? '已点亮' : (on > 0 ? '亮了一截' : '未激活');
  }

  // ============================================================
  // stats + codex
  // ============================================================
  function updateStats() {
    var found = 0, lit = 0, k;
    D.directions.forEach(function (d) { if (dirInfo[d.id] && dirInfo[d.id].st === 'unlocked') found++; });
    for (k in state.lv) if (state.lv[k] > 0) lit++;
    var a = document.getElementById('statFoundN'), b = document.getElementById('statLitN');
    if (a) a.textContent = found;
    if (b) b.textContent = lit;
    var c = document.getElementById('statSynthN');
    if (c) { var sok = 0; synthList().forEach(function (x) { if (x.ok) sok++; }); c.textContent = sok; }
  }

  var codexOpen = false;

  // ---------- 合成公式：技能 × 技能 → 新路子 ----------
  function condMet(c) {
    if (c.any) {
      for (var i = 0; i < c.any.length; i++) if ((state.lv[c.any[i]] || 0) > 0) return true;
      return false;
    }
    if (c.meta) {
      for (var j = 0; j < D.skills.length; j++) {
        var sk = D.skills[j];
        if ((state.lv[sk.id] || 0) > 0 && c.meta.indexOf(SW[sk.sw].meta) >= 0) return true;
      }
      return false;
    }
    return false;
  }
  function synthList() {
    var arr = [];
    D.synth.forEach(function (s) {
      var met = 0;
      s.need.forEach(function (c) { if (condMet(c)) met++; });
      arr.push({ s: s, met: met, total: s.need.length, ok: met === s.need.length });
    });
    return arr;
  }
  var prevSynthOk = {};
  function checkSynth(init) {
    var sy = synthList();
    var now = {}, fresh = [];
    sy.forEach(function (x) { if (x.ok) { now[x.s.id] = 1; if (!prevSynthOk[x.s.id]) fresh.push(x.s); } });
    if (!init && fresh.length) {
      if (fresh.length <= 2) {
        fresh.forEach(function (s) { toast('⚡ 合成：' + s.name, 'syn-' + s.id); });
      } else {
        var nm = fresh.slice(0, 3).map(function (s) { return s.name; }).join('、');
        toast('⚡ 合成 ' + fresh.length + ' 条：' + nm + ' …', 'syn-batch');
      }
    }
    prevSynthOk = now;
  }

  function paintCodex() {
    if (!codexOpen) return;
    var arr = D.directions.slice().sort(function (a, b) {
      var ia = dirInfo[a.id], ib = dirInfo[b.id];
      var oa = ia.st === 'unlocked' ? 0 : (ia.st === 'near' ? 1 : 2);
      var ob = ib.st === 'unlocked' ? 0 : (ib.st === 'near' ? 1 : 2);
      if (oa !== ob) return oa - ob;
      return ib.cov - ia.cov;
    });
    var sy = synthList();
    sy.sort(function (a, b) {
      if (a.ok !== b.ok) return a.ok ? -1 : 1;
      return (b.met / b.total) - (a.met / a.total);
    });
    var sOk = 0;
    var sHtml = '';
    sy.forEach(function (x) {
      if (x.ok) sOk++;
      sHtml += '<div class="cx-syn-item' + (x.ok ? ' ok' : '') + '" data-syn="' + x.s.id + '" title="' + esc(x.s.blurb) + '">' +
        '<span class="cxs-name">' + esc(x.s.name) + '</span>' +
        '<span class="cxs-f">' + esc(x.s.formula) + '</span>' +
        (x.ok ? '' : '<span class="cxs-miss">差 ' + (x.total - x.met) + '</span>') +
        '</div>';
    });
    var html = '<div class="cx-head"><b>你的可能性</b><span>' + D.directions.filter(function (d) { return dirInfo[d.id].st === 'unlocked'; }).length + ' / ' + D.directions.length + ' 已点亮</span><button class="cx-x" type="button">×</button></div>';
    html += '<div class="cx-shead"><b>⚡ 合成公式</b><em>技能 × 技能 → 新路子</em><span>' + sOk + ' / ' + sy.length + ' 已达成</span></div>';
    html += '<div class="cx-syn">' + sHtml + '</div>';
    html += '<div class="cx-list">';
    arr.forEach(function (d) {
      var inf = dirInfo[d.id];
      var nm = esc(d.name);
      var pct = Math.round(inf.cov * 100) + '%';
      var gapTxt = inf.st === 'unlocked' ? '已点亮' : ('差 ' + routeInfo(d).needUnits + ' 级');
      html += '<button class="cx-item ' + inf.st + '" type="button" data-dir="' + d.id + '"><span class="cx-name">' + nm + '</span><span class="cx-pct">' + pct + '</span><span class="cx-gap">' + gapTxt + '</span></button>';
    });
    html += '</div>';
    codexEl.innerHTML = html;
    codexEl.classList.add('open');
  }

  function toggleCodex(force) {
    codexOpen = typeof force === 'boolean' ? force : !codexOpen;
    codexEl.classList.toggle('open', codexOpen);
    if (codexOpen) { paintCodex(); hintEl.style.visibility = 'hidden'; }
    else { hintEl.style.visibility = ''; }
  }

  // ============================================================
  // inspector
  // ============================================================
  var inspectorId = null;
  var inspectorSkill = null;
  var inspectorSelf = false;
  var inspectorCombo = null;
  var inspectorHub = null;

  function linkLabel(url) {
    if (/x\.com|twitter\.com/.test(url)) return 'X ↗';
    if (/bilibili\.com/.test(url)) return 'B站 ↗';
    if (/youtube\.com|youtu\.be/.test(url)) return 'YouTube ↗';
    if (/github\.com/.test(url)) return 'GitHub ↗';
    if (/instagram\.com/.test(url)) return 'Instagram ↗';
    if (/weibo\.com/.test(url)) return '微博 ↗';
    if (/zhihu\.com/.test(url)) return '知乎 ↗';
    return '主页 ↗';
  }

  function openInspector(id) {
    inspectorId = id;
    inspectorSkill = null;
    inspectorSelf = false;
    inspectorCombo = null;
    inspectorHub = null;
    state.goal = id;
    inspectorEl.classList.add('open');
    afterStateChange();
    save();
  }

  function closeInspector() {
    inspectorId = null;
    inspectorSkill = null;
    inspectorSelf = false;
    inspectorCombo = null;
    inspectorHub = null;
    if (state.goal) state.goal = null;
    inspectorEl.classList.remove('open');
    afterStateChange();
    save();
  }

  function openCombo(key) {
    inspectorCombo = key;
    inspectorId = null;
    inspectorSkill = null;
    inspectorSelf = false;
    inspectorHub = null;
    inspectorEl.classList.add('open');
    paintInspector();
    save();
  }

  function comboTip(key) {
    var c = comboByKey[key]; if (!c) return '';
    return '<div class="tt-k">能力组合 · ' + c.pct + '%</div>' +
      '<div class="tt-t">' + esc(c.name) + '<span class="tt-lv">' + esc(c.m.label) + '</span></div>' +
      '<div class="tt-d">' + esc(c.m.what.replace('{offer}', c.ab.offer)) + '</div>' +
      '<div class="tt-sec">点一下：缺什么 · 怎么补 · 坑与收入</div>';
  }

  function paintComboInspector() {
    var c = comboByKey[inspectorCombo];
    if (!c) { inspectorCombo = null; return; }
    var ab = c.ab, m = c.m;
    var needs = [{ id: ab.id, need: m.mlv, have: c.L, main: true }];
    var seenN = {}; seenN[ab.id] = 1;
    m.boosts.forEach(function (id) { if (seenN[id]) return; seenN[id] = 1; needs.push({ id: id, need: 1, have: abilityLv(id) }); });
    var gaps = needs.filter(function (n) { return n.have < n.need; });
    var html = '';
    html += '<div class="ins-top"><span class="ins-kicker">组合 · 能力 × 变现方式</span><button class="ins-x" type="button" aria-label="关闭">×</button></div>';
    html += '<div class="ins-title">' + esc(c.name) + '</div>';
    html += '<div class="ins-match"><b>' + c.pct + '%</b><span>' + esc(m.label) + ' · 变现方式</span></div>';
    html += '<p class="ins-blurb">' + esc(m.what.replace('{offer}', ab.offer)) + '</p>';
    if (state.partner && state.partner.lv) {
      var pl = state.partner.lv, pn = state.partner.n || '朋友', got = [], gotIds = {};
      [ab.id].concat(m.boosts).forEach(function (id) {
        if (gotIds[id]) return;
        gotIds[id] = 1;
        var pv = abilityLvOf(pl, id), av = abilityLvOf(state.lv, id);
        if (pv > av) got.push(ABID[id].n + ' Lv' + pv);
      });
      if (got.length) html += '<p class="ins-blurb">搭档 <b>' + esc(pn) + '</b> 补了：' + esc(got.join(' · ')) + '</p>';
    }
    html += '<div class="ins-sub">能力槽位</div><div class="ins-reqs">';
    needs.forEach(function (n) {
      var A = ABID[n.id];
      html += '<div class="ireq' + (n.have >= n.need ? ' ok' : '') + '"><span class="ireq-n">' + (n.have >= n.need ? '✓ ' : '') + esc(A.n) + '</span><span class="ireq-r"><em>' + Math.min(n.have, n.need) + '/' + n.need + '</em></span></div>';
    });
    html += '</div>';
    if (gaps.length) {
      html += '<div class="ins-sub">怎么补</div><div class="cb-gaps">';
      gaps.forEach(function (n) {
        var A = ABID[n.id];
        var sk = (D.abSkills[n.id] || []).slice(0, 4).map(function (id) { return SK[id] ? SK[id].name : id; }).join(' · ');
        var tr = (D.abTransfer && D.abTransfer[n.id] || []).filter(function (x) { return abilityLv(x) > 0; });
        html += '<div class="cb-gap"><b>' + esc(A.n) + '</b> 差 ' + (n.need - n.have) + ' 级 <span>' + (sk ? '去点亮：' + esc(sk) + '…' : '词典里还没有对应的具体技能（先空着）') + (tr.length ? ' · 可迁移：你会的「' + esc(tr.map(function (x) { return ABID[x].n; }).join('」「')) + '」能顶一半' : '') + '</span></div>';
      });
      html += '</div>';
    } else {
      html += '<div class="ins-sub">怎么补</div><p class="ins-blurb">没有硬缺口——用现在会的就能开张。</p>';
    }
    html += '<div class="ins-sub">坑与收入</div><div class="cb-gaps">';
    html += '<div class="cb-gap"><b>收入形态</b> ' + esc(m.income) + '</div>';
    html += '<div class="cb-risks">' + (m.risks || []).map(function (r) { return '<span class="cb-risk">' + esc(r) + '</span>'; }).join('') + '</div>';
    html += '</div>';
    inspectorEl.innerHTML = html;
  }

  function guideHtml(g) {
    var h = '';
    if (!g) return h;
    if (g.models && g.models.length) {
      h += '<div class="ins-sub">主流模型 / 工具' + (g.asOf ? ' <span class="gd-date">' + esc(g.asOf) + '</span>' : '') + '</div>';
      h += '<div class="guide-models">';
      g.models.forEach(function (m) {
        h += '<div class="gm-row"><span class="gm-name">' + esc(m.name) + '</span>' +
          '<span class="gm-by">' + esc(m.by || '') + '</span>' +
          '<span class="gm-where">' + esc((m.where || []).join(' · ')) + '</span></div>';
      });
      h += '</div>';
    }
    if (g.pick) h += '<div class="gd-pick"><b>怎么选</b> ' + esc(g.pick) + '</div>';
    return h;
  }

  function openHub(id) {
    if (!SW[id]) return;
    inspectorHub = id;
    inspectorId = null;
    inspectorSkill = null;
    inspectorSelf = false;
    inspectorCombo = null;
    inspectorEl.classList.add('open');
    paintInspector();
    save();
  }

  function paintHubInspector() {
    var swId = inspectorHub, sw = SW[swId];
    if (!sw) { inspectorHub = null; return; }
    var g = (D.guide && D.guide[swId]) || null;
    var html = '';
    html += '<div class="ins-top"><span class="ins-kicker">软件 · ' + (D.bySw[swId] || []).length + ' 个模块</span><button class="ins-x" type="button" aria-label="关闭">×</button></div>';
    html += '<div class="ins-title">' + esc(sw.name) + '</div>';
    html += '<div class="ins-match"><span>' + esc(sw.blurb) + '</span></div>';
    html += guideHtml(g);
    html += '<div class="ins-sub">模块</div><div class="res-list">' + (D.bySw[swId] || []).map(function (sid) { return '<span class="res-chip">' + esc(SK[sid].name) + '</span>'; }).join('') + '</div>';
    inspectorEl.innerHTML = html;
  }

  function paintInspector() {
    if (inspectorHub) { paintHubInspector(); return; }
    if (inspectorCombo) { paintComboInspector(); return; }
    if (inspectorSelf) { paintSelfInspector(); return; }
    if (inspectorSkill) { paintSkillInspector(); return; }
    if (!inspectorId) return;
    var d = DIR[inspectorId], inf = dirInfo[inspectorId];
    var pct = Math.round(inf.cov * 100);
    var rt = routeInfo(d);
    var stepsHtml = '';
    var num = 0;
    rt.steps.forEach(function (st, i) {
      if (st.kind === 'addsw') {
        stepsHtml += '<button type="button" class="rt-step rt-add" data-rt-kind="addsw" data-rt-id="' + st.id + '">' +
          '<span class="rt-no">＋</span><span class="rt-nm">接入 ' + esc(SW[st.id].name) + '</span>' +
          '<span class="rt-meta">软件未接入</span><span class="rt-go">接入</span></button>';
      } else {
        num++;
        stepsHtml += '<button type="button" class="rt-step" data-rt-kind="skill" data-rt-id="' + st.id + '">' +
          '<span class="rt-no">' + num + '</span>' +
          '<span class="rt-nm">' + esc(SK[st.id].name) + '</span>' +
          '<span class="rt-meta">' + st.have + '/' + st.need + '</span>' +
          '<span class="rt-go">＋1</span></button>';
      }
      if (rt.unlockAt === i) {
        stepsHtml += '<div class="rt-hint">↑ 走完这里 → ' + Math.round(Math.ceil(D.UNLOCK * inf.total) / inf.total * 100) + '% 点亮</div>';
      }
    });
    if (!stepsHtml) stepsHtml = '<div class="rt-allok">✓ 要求已全部满足</div>';

    var metRows = '';
    for (var k in d.req) {
      var have = state.lv[k] || 0;
      if (have >= d.req[k]) {
        metRows += '<div class="ireq ok"><span class="ireq-n">✓ ' + esc(SK[k].name) + '</span>' +
          '<span class="ireq-r">' + pipsHtml(have, d.req[k]) + ' <em>' + have + '/' + d.req[k] + '</em></span></div>';
      }
    }
    (d.any || []).forEach(function (slot) {
      var best = bestOfSlot(slot);
      if (best >= slot.lv) {
        metRows += '<div class="ireq ok"><span class="ireq-n">✓ ' + esc(slot.label || '任一') + '</span>' +
          '<span class="ireq-r"><em>' + Math.min(best, slot.lv) + '/' + slot.lv + '</em></span></div>';
      }
    });

    var summary;
    if (inf.st === 'unlocked') summary = rt.fullLeft > 0 ? '已点亮 · 全满还差 ' + rt.fullLeft + ' 级' : '已点亮 · 已拉满';
    else summary = '还差 ' + rt.needUnits + ' 级点亮';
    var stateTxt = inf.st === 'unlocked' ? '已点亮' : (inf.st === 'near' ? '正在靠近' : '还在雾里');

    var ppl = (D.people || []).filter(function (p) { return p.dirs.indexOf(inspectorId) >= 0; });
    var pplHtml = '';
    if (ppl.length) {
      pplHtml += '<div class="ins-sub">代表人物</div>';
      ppl.forEach(function (p) {
        var others = p.dirs.filter(function (x) { return x !== inspectorId; });
        pplHtml += '<div class="person">' +
          '<a class="person-link" href="' + esc(p.link) + '" target="_blank" rel="noreferrer">' +
            '<span class="person-n">' + esc(p.name) + ' <em>' + esc(p.handle) + '</em></span>' +
            '<span class="person-go">' + linkLabel(p.link) + '</span>' +
          '</a>' +
          '<div class="person-note">' + esc(p.note) + '</div>' +
          (others.length ? '<div class="person-als">也走通：' + others.map(function (x) { return '<button type="button" class="ppl-dir" data-ppl-dir="' + x + '">' + esc(DIR[x].name) + '</button>'; }).join('') + '</div>' : '') +
        '</div>';
      });
    }

    inspectorEl.innerHTML =
      '<div class="ins-top"><span class="ins-kicker">方向 · ' + stateTxt + '</span><button class="ins-x" type="button" aria-label="关闭">×</button></div>' +
      '<div class="ins-title">' + esc(d.name) + '</div>' +
      '<div class="ins-match"><b>' + pct + '%</b><span>' + summary + '</span></div>' +
      '<div class="ins-bar"><i style="width:' + pct + '%"></i><u class="bar-mark" style="left:' + Math.round(D.UNLOCK * 100) + '%"></u></div>' +
      '<p class="ins-blurb">' + esc(d.blurb) + '</p>' +
      '<div class="ins-sub">补全路线</div>' +
      '<div class="ins-route">' + stepsHtml + '</div>' +
      (metRows ? '<div class="ins-sub">已满足</div><div class="ins-reqs">' + metRows + '</div>' : '') +
      '<div class="ins-basis">依据：' + esc(d.basis) + '</div>' +
      pplHtml;
  }

  function openSkill(id) {
    if (!SK[id]) return;
    inspectorSkill = id;
    inspectorId = null;
    inspectorSelf = false;
    inspectorHub = null;
    if (state.goal) state.goal = null;
    inspectorEl.classList.add('open');
    paintInspector();
    paintGoal();
    renderLinks();
    updateHint();
    save();
  }

  var LV_MEAN = ['', '会用 — 照教程能做出来', '能独立交付 — 能接活 / 从 0 做完', '能带 / 能设计 — 能定流程、能教人'];

  function paintSkillInspector() {
    var id = inspectorSkill;
    var s = SK[id]; if (!s) return;
    var sw = SW[s.sw];
    var cur = state.lv[id] || 0;
    var rs = (D.res && D.res[id]) || {};
    var docUrl = (D.docs && D.docs[s.sw]) || '';
    var html = '<div class="ins-top"><span class="ins-kicker">技能 · ' + esc(sw.name) + '</span><button class="ins-x" type="button" aria-label="关闭">×</button></div>';
    html += '<div class="ins-title">' + esc(s.name) + '</div>';
    html += '<div class="ins-match"><b>' + cur + ' / 3</b><span>' + esc(s.desc) + '</span></div>';
    html += '<div class="lv-defs">' + [1, 2, 3].map(function (i) {
      return '<div class="lv-def' + (i === cur ? ' on' : '') + '"><b>L' + i + '</b>' + esc(LV_MEAN[i]) + '</div>';
    }).join('') + '</div>';
    var gd = (D.guide && (D.guide[id] || D.guide[s.sw])) || null;
    if (gd) html += guideHtml(gd);
    var rel = D.directions.filter(function (d) { return dirHasSkill(d, id); });
    if (rel.length) {
      html += '<div class="ins-sub">关联方向</div><div class="ins-reqs">';
      rel.forEach(function (d) {
        var inf = dirInfo[d.id];
        html += '<div class="ireq' + (inf.st === 'unlocked' ? ' ok' : '') + '"><span class="ireq-n">' + esc(d.name) + '</span><span class="ireq-r"><em>' + Math.round(inf.cov * 100) + '%</em></span></div>';
      });
      html += '</div>';
    }
    if (rs.tools && rs.tools.length) {
      html += '<div class="ins-sub">🛠 工具 / 平台</div><div class="res-list">' + rs.tools.map(function (t) { return '<span class="res-chip">' + esc(t) + '</span>'; }).join('') + '</div>';
    }
    if (rs.oss && rs.oss.length) {
      html += '<div class="ins-sub">🧩 开源 / 自建</div><div class="res-list">' + rs.oss.map(function (t) { return '<span class="res-chip res-oss">' + esc(t) + '</span>'; }).join('') + '</div>';
    }
    if (rs.learn && rs.learn.length) {
      html += '<div class="ins-sub">📚 课程 / 学习</div><ul class="res-ul">' + rs.learn.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
    }
    if (!rs.tools && !rs.oss && !rs.learn) {
      html += '<div class="ins-sub">资源</div><div class="res-empty">这个技能还没挂资源；可以到 B 站 / YouTube / 官方文档搜。</div>';
    }
    if (docUrl) html += '<div class="res-links"><a class="res-link" href="' + esc(docUrl) + '" target="_blank" rel="noreferrer">官方文档 ↗</a></div>';
    inspectorEl.innerHTML = html;
  }

  // ---------- 「你」：目标 → 路径 ----------
  function openSelf() {
    inspectorSelf = true;
    inspectorId = null;
    inspectorSkill = null;
    inspectorHub = null;
    if (state.goal) state.goal = null;
    inspectorEl.classList.add('open');
    paintInspector();
    paintGoal();
    renderLinks();
    updateHint();
    save();
  }

  // 只留字母数字 + 汉字，标点/空格全去掉
  function normText(s) {
    var t = String(s || '').toLowerCase();
    var out = '';
    for (var i = 0; i < t.length; i++) {
      var c = t.charAt(i), code = c.charCodeAt(0);
      if ((code >= 48 && code <= 57) || (code >= 97 && code <= 122)) out += c;
      else if (code >= 0x4e00 && code <= 0x9fff) out += c;
    }
    return out;
  }
  function bigramsOf(s) {
    var o = {};
    for (var i = 0; i < s.length - 1; i++) o[s.substr(i, 2)] = 1;
    return o;
  }
  function goalScore(qn, name, extra) {
    var n = normText(name);
    if (!n) return 0;
    var sc = 0;
    if (qn.indexOf(n) >= 0) sc += 100;
    else if (n.indexOf(qn) >= 0) sc += 60;
    var best = 0;
    for (var i = 0; i < qn.length; i++) {
      for (var j = i + 1; j <= qn.length; j++) {
        if (j - i <= best) continue;
        if (n.indexOf(qn.slice(i, j)) >= 0) best = j - i;
      }
    }
    sc += best * 4;
    var bg = bigramsOf(n);
    for (var k in bg) if (qn.indexOf(k) >= 0) sc += 3;
    if (extra) {
      var cnt = 0;
      var eb = bigramsOf(normText(extra));
      for (var k2 in eb) if (qn.indexOf(k2) >= 0) cnt++;
      sc += Math.min(8, cnt);
    }
    return sc;
  }
  function matchGoal(raw, limit) {
    var qn = normText(raw);
    if (qn.length < 2) return [];
    var out = [];
    D.directions.forEach(function (d) {
      var sc = goalScore(qn, d.name, (d.blurb || '') + ' ' + (d.basis || ''));
      if (sc >= 4) out.push({ kind: 'dir', id: d.id, name: d.name, score: sc });
    });
    D.synth.forEach(function (s) {
      var sc = goalScore(qn, s.name, (s.blurb || '') + ' ' + (s.formula || ''));
      if (sc >= 4) out.push({ kind: 'syn', id: s.id, name: s.name, score: sc });
    });
    out.sort(function (a, b) { return b.score - a.score; });
    return out.slice(0, limit || 5);
  }
  function goalDirCard(d) {
    var inf = dirInfo[d.id];
    var rt = routeInfo(d);
    var steps = rt.steps.slice(0, rt.unlockAt >= 0 ? rt.unlockAt + 1 : Math.min(rt.steps.length, 4));
    var pathTxt = steps.map(function (st) {
      return st.kind === 'addsw' ? ('接入 ' + SW[st.id].name) : (SK[st.id].name + (st.add > 1 ? ' ×' + st.add : ''));
    }).join(' → ');
    var stTxt = inf.st === 'unlocked' ? '已点亮' : ('当前 ' + Math.round(inf.cov * 100) + '% · 还差 ' + rt.needUnits + ' 级');
    return '<div class="gs-hit">' +
      '<div class="gs-hit-top"><b>' + esc(d.name) + '</b><span>' + stTxt + '</span></div>' +
      '<div class="gs-hit-path">' + (pathTxt ? esc(pathTxt) : '✓ 已满足') + '</div>' +
      '<button type="button" class="gs-open" data-goal-dir="' + d.id + '">打开补全路线 →</button>' +
      '</div>';
  }
  function goalSynCard(s) {
    var met = 0, miss = [];
    s.need.forEach(function (c) { if (condMet(c)) met++; else miss.push(c.label); });
    return '<div class="gs-hit">' +
      '<div class="gs-hit-top"><b>' + esc(s.name) + '</b><span>合成公式 · ' + met + '/' + s.need.length + '</span></div>' +
      '<div class="gs-hit-path">' + (miss.length ? ('还差：' + esc(miss.join('、'))) : '✓ 已达成：' + esc(s.blurb || '')) + '</div>' +
      '</div>';
  }
  function doFindGoal(raw) {
    var box = document.getElementById('goalResult');
    if (!box) return;
    var qn = normText(raw);
    if (qn.length < 2) { box.innerHTML = '<div class="gs-empty">先写一句目标，比如「半年内接到第一单海外剪辑」。</div>'; return; }
    var hits = matchGoal(qn, 5);
    if (!hits.length) {
      box.innerHTML = '<div class="gs-empty">没太匹配上。换个说法试试：写成一个方向或技能，比如「绑定」「AI 视频」「海外接单」。</div>';
      return;
    }
    var html = '';
    hits.forEach(function (h) {
      if (h.kind === 'dir') { if (DIR[h.id]) html += goalDirCard(DIR[h.id]); }
      else {
        var s = null;
        D.synth.forEach(function (x) { if (x.id === h.id) s = x; });
        if (s) html += goalSynCard(s);
      }
    });
    box.innerHTML = html;
  }
  // 不知道往哪走？按已点亮的技能给覆盖率最高的几个方向
  function doFindWhereICanGo() {
    var box = document.getElementById('goalResult');
    if (!box) return;
    var lit = 0, k;
    for (k in state.lv) if (state.lv[k] > 0) lit++;
    if (!lit) { box.innerHTML = '<div class="gs-empty">还没点亮技能。先在左边接入一个软件、点亮你会的那几个模块，再回来点这里。</div>'; return; }
    var arr = D.directions.slice().filter(function (d) { return dirInfo[d.id]; })
      .sort(function (a, b) { return dirInfo[b.id].cov - dirInfo[a.id].cov; }).slice(0, 6);
    var html = '<div class="gs-empty">按你已点亮的 ' + lit + ' 个技能排出来的：</div>';
    arr.forEach(function (d) { html += goalDirCard(d); });
    box.innerHTML = html;
  }
  function runGoalInput(val) {
    state.selfGoal = val;
    save();
    doFindGoal(val);
  }
  function paintSelfInspector() {
    var g = state.selfGoal || '';
    var lit = 0, k;
    for (k in state.lv) if (state.lv[k] > 0) lit++;
    var found = 0;
    D.directions.forEach(function (d) { if (dirInfo[d.id] && dirInfo[d.id].st === 'unlocked') found++; });
    var html = '<div class="ins-top"><span class="ins-kicker">你</span><button class="ins-x" type="button" aria-label="关闭">×</button></div>';
    html += '<div class="ins-title">你想去哪？</div>';
    html += '<p class="gs-lede">两条路：没想好就先看看「我现在能去哪」；有想去的地方，就写一句目标。</p>';
    html += '<div class="gs-now">已点亮 ' + lit + ' 个技能 · 发现 ' + found + ' / ' + D.directions.length + ' 个方向</div>';
    html += '<button type="button" class="gs-where" id="goalWhere">① 我现在能去哪？ →</button>';
    html += '<div class="gs-or">或者，写下你想去的地方</div>';
    html += '<textarea id="goalInput" class="gs-input" placeholder="例如：半年内接到第一单海外剪辑 / 转行做 AI 视频 / 开一家一人公司">' + esc(g) + '</textarea>';
    html += '<div class="gs-chips">' + ['海外接单', 'AI 视频', '绑定师', '自媒体', '一人公司', '3D 特效'].map(function (x) { return '<button type="button" class="gs-chip" data-q="' + esc(x) + '">' + esc(x) + '</button>'; }).join('') + '</div>';
    html += '<button type="button" class="gs-go" id="goalGo">帮我找路径 →</button>';
    html += '<div class="gs-res" id="goalResult"></div>';
    html += '<div class="gs-foot"><button type="button" class="gs-all" id="goalAll">看全部 ' + D.directions.length + ' 个方向 →</button></div>';
    inspectorEl.innerHTML = html;
    if (g) doFindGoal(g);
  }

  inspectorEl.addEventListener('click', function (e) {
    var t = e.target;
    if (t.closest('.ins-x')) { closeInspector(); return; }
    var pd = t.closest('.ppl-dir');
    if (pd) { openInspector(pd.dataset.pplDir); return; }
    var add = t.closest('[data-addsw]');
    if (add) { addSoftware(add.getAttribute('data-addsw')); return; }
    var rs = t.closest('.rt-step');
    if (rs) { doAction({ type: rs.dataset.rtKind === 'addsw' ? 'addsw' : 'skill', id: rs.dataset.rtId }); return; }
    var gchip = t.closest('.gs-chip');
    if (gchip) {
      var q = gchip.getAttribute('data-q') || '';
      var inp = document.getElementById('goalInput');
      if (inp) inp.value = q;
      runGoalInput(q);
      return;
    }
    if (t.closest('#goalWhere')) { doFindWhereICanGo(); return; }
    if (t.closest('#goalGo')) {
      var in2 = document.getElementById('goalInput');
      runGoalInput(in2 ? in2.value : '');
      return;
    }
    var gd = t.closest('[data-goal-dir]');
    if (gd) { openInspector(gd.getAttribute('data-goal-dir')); return; }
    if (t.closest('#goalAll')) { toggleCodex(); return; }
  });

  inspectorEl.addEventListener('input', function (e) {
    if (e.target && e.target.id === 'goalInput') { state.selfGoal = e.target.value; save(); }
  });

  inspectorEl.addEventListener('keydown', function (e) {
    if (e.target && e.target.id === 'goalInput' && e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      runGoalInput(e.target.value);
    }
  });

  codexEl.addEventListener('click', function (e) {
    if (e.target.closest('.cx-x')) { toggleCodex(false); return; }
    var syIt = e.target.closest('.cx-syn-item');
    if (syIt) {
      var sid = syIt.dataset.syn, sx = null;
      D.synth.forEach(function (s) { if (s.id === sid) sx = s; });
      if (sx) toast('⚡ ' + sx.name + '：' + sx.blurb, 'syn-' + sid);
      return;
    }
    var it = e.target.closest('.cx-item');
    if (it) {
      var id = it.dataset.dir;
      toggleCodex(false);
      openInspector(id);
      focusDir(id);
    }
  });

  // ============================================================
  // discovery cards
  // ============================================================
  var discQueue = [], discBusy = false;

  function enqueueDiscovery(d) {
    discQueue.push(d);
    if (!discBusy) nextDiscovery();
  }

  function nextDiscovery() {
    var d = discQueue.shift();
    if (!d) { discBusy = false; return; }
    discBusy = true;
    var inf = dirInfo[d.id];
    var el = document.createElement('div');
    el.className = 'disc';
    el.innerHTML = '<div class="disc-glow"></div>' +
      '<div class="disc-eye">✦ 发现一个可能方向</div>' +
      '<div class="disc-name">' + esc(d.name) + '</div>' +
      '<div class="disc-meta">匹配 ' + Math.round(inf.cov * 100) + '% · 你的技能组合把它拼出来了</div>' +
      '<div class="disc-blurb">' + esc(d.blurb) + '</div>' +
      '<div class="disc-basis">依据：' + esc(d.basis) + '</div>' +
      '<div class="disc-actions"><button type="button" class="disc-btn" data-a="ins">看看要求</button>' +
      '<button type="button" class="disc-btn ghost" data-a="next">继续</button></div>';
    discWrap.appendChild(el);

    Snd.discover();
    var p = layout[d.id], sp = worldToScreen(p.x, p.y);
    fxRing(sp.x, sp.y, { color: '#ffc53d', r1: 170, life: 760, w: 2.4 });
    fxRing(sp.x, sp.y, { color: '#ffedb0', r1: 90, life: 520, w: 1.4 });
    fxBurst(sp.x, sp.y, { color: '#ffc53d', n: 34, speed: 190 });
    fxBurst(sp.x, sp.y, { color: '#ffedb0', n: 10, speed: 90 });

    var closed = false;
    function close() {
      if (closed) return; closed = true;
      el.classList.add('out');
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); nextDiscovery(); }, 260);
    }
    var timer = setTimeout(close, 9000);
    el.querySelector('[data-a="ins"]').addEventListener('click', function () { clearTimeout(timer); openInspector(d.id); close(); });
    el.querySelector('[data-a="next"]').addEventListener('click', function () { clearTimeout(timer); close(); });
  }

  // ============================================================
  // toasts
  // ============================================================
  var toastTimer = {};
  function toast(msg, id) {
    id = id || msg;
    var el = $('.toast[data-id="' + id + '"]', toastsEl);
    if (!el) {
      el = document.createElement('div');
      el.className = 'toast';
      el.dataset.id = id;
      toastsEl.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer[id]);
    toastTimer[id] = setTimeout(function () { el.classList.remove('show'); }, 2600);
  }

  // ============================================================
  // state change pipeline
  // ============================================================
  // 首屏：一个技能都没点亮时，方向全藏着，只留一行暗字；第一次点亮后按匹配度渐次浮现
  var hasRevealedOnce = false;
  function updateFirstGate() {
    var empty = Object.keys(state.lv).length === 0;
    stage.classList.toggle('empty-lv', empty);
    if (firstHintEl) firstHintEl.classList.toggle('show', empty);
    if (empty) { hasRevealedOnce = false; return; }
    if (hasRevealedOnce) return;
    hasRevealedOnce = true;
    var order = D.directions.slice().sort(function (a, b) {
      return ((dirInfo[b.id] && dirInfo[b.id].cov) || 0) - ((dirInfo[a.id] && dirInfo[a.id].cov) || 0);
    });
    order.forEach(function (d, i) {
      var el = dirEls.get(d.id);
      if (el) el.style.transitionDelay = Math.min(1100, i * 20) + 'ms';
    });
    void stage.offsetWidth;
    stage.classList.remove('empty-lv');
    setTimeout(function () {
      order.forEach(function (d) { var el = dirEls.get(d.id); if (el) el.style.transitionDelay = ''; });
    }, 2600);
  }

  function afterStateChange(init) {
    var next = recompute();
    var newly = [];
    if (!init) {
      D.directions.forEach(function (d) {
        var before = dirInfo[d.id];
        if (before && before.st !== 'unlocked' && next[d.id].st === 'unlocked') newly.push(d);
      });
    }
    dirInfo = next;
    refreshCombos();
    computeLayout();
    applyLayout();
    paintDirs();
    renderCondList();
    renderPairBar();
    updateFirstGate();
    paintGoal();
    renderLinks();
    updateHint();
    updateRoute();
    updateStats();
    checkSynth(init);
    paintHubs();
    if (inspectorId || inspectorSkill || inspectorSelf || inspectorCombo || inspectorHub) paintInspector();
    if (codexOpen) paintCodex();
    save();
    newly.forEach(enqueueDiscovery);
  }

  // ============================================================
  // actions
  // ============================================================
  var lastClickT = 0, comboN = 0;

  function setLevel(id, next, e) {
    var cur = state.lv[id] || 0;
    if (next === cur) return;
    if (next <= 0) delete state.lv[id]; else state.lv[id] = next;

    var el = skEls.get(id);
    if (el) {
      for (var i = 0; i < 4; i++) el.classList.remove('lv' + i);
      el.classList.add('lv' + next);
    }

    if (next > cur) {
      var now = performance.now();
      if (now - lastClickT < 1500) comboN++; else comboN = 1;
      lastClickT = now;
      Snd.light(comboN - 1);
      var p = layout[id], sp = worldToScreen(p.x, p.y);
      fxBurst(sp.x, sp.y, { color: '#ffc53d', n: 6 + next * 4, speed: 110 + next * 30 });
      if (next === 3) fxRing(sp.x, sp.y, { color: '#ffc53d', r1: 78, life: 520 });
      if (el && el.animate) {
        try { el.querySelector('.n-inner').animate([
          { transform: 'scale(1)' }, { transform: 'scale(1.26)' }, { transform: 'scale(1)' }
        ], { duration: 320, easing: 'cubic-bezier(.34,1.56,.64,1)' }); } catch (er) {}
      }
      if (comboN >= 2 && e) {
        var srect = stage.getBoundingClientRect();
        floatText(e.clientX - srect.left, e.clientY - srect.top - 16, '×' + comboN, 'combo');
      }
    } else {
      Snd.down();
    }

    afterStateChange();
  }

  function nudgeSkill(id) {
    var s = SK[id];
    if (!s) return;
    if (state.added.indexOf(s.sw) < 0) addSoftware(s.sw);
    else if (state.focus !== s.sw) { setFocus(s.sw); fitView(true); userMoved = false; }
    var el = skEls.get(id);
    if (!el) return;
    var p = layout[id];
    var sc = worldToScreen(p.x, p.y);
    if (sc.x < 60 || sc.x > stage.clientWidth - 60 || sc.y < 70 || sc.y > stage.clientHeight - 70) {
      focusWorld(p.x, p.y, Math.max(view.k, 0.85));
    }
    el.classList.remove('nudge');
    void el.offsetWidth;
    el.classList.add('nudge');
    setTimeout(function () { el.classList.remove('nudge'); }, 1700);
  }

  function flashNode(el) {
    if (!el) return;
    el.classList.remove('nudge');
    void el.offsetWidth;
    el.classList.add('nudge');
    setTimeout(function () { el.classList.remove('nudge'); }, 1700);
  }

  function focusDir(id) {
    var p = layout[id];
    focusWorld(p.x, p.y, Math.max(view.k, 0.95));
    flashNode(dirEls.get(id));
  }

  function syncFocusVis() {
    skEls.forEach(function (el, sid) { el.style.display = (SK[sid].sw === state.focus) ? '' : 'none'; });
  }

  function enterFocus(swId) {
    var ids = D.bySw[swId] || [];
    ids.forEach(function (sid, j) {
      var el = skEls.get(sid); if (!el) return;
      el.classList.remove('enter');
      void el.offsetWidth;
      el.style.setProperty('--d', (j * 14) + 'ms');
      el.classList.add('enter');
    });
    setTimeout(function () {
      ids.forEach(function (sid) { var el = skEls.get(sid); if (el) el.classList.remove('enter'); });
    }, 80 + ids.length * 14 + 640);
  }

  function setFocus(id) {
    if (!SW[id] || state.added.indexOf(id) < 0 || state.focus === id) return;
    state.focus = id;
    computeLayout();
    syncFocusVis();
    applyLayout();
    enterFocus(id);
    afterStateChange();
    Snd.tick();
    save();
  }

  function paintHubs() {
    state.added.forEach(function (sw) {
      var el = hubEls.get(sw); if (!el) return;
      var f = sw === state.focus;
      el.classList.toggle('focused', f);
      el.classList.toggle('idle', !f);
      var c = 0;
      (D.bySw[sw] || []).forEach(function (sid) { if ((state.lv[sid] || 0) > 0) c++; });
      var count = el.querySelector('.hub-count');
      if (count) count.textContent = f ? String(D.bySw[sw].length) : ('已点亮 ' + c);
    });
  }

  function addSoftware(id) {
    if (!SW[id] || state.added.indexOf(id) >= 0) return;
    state.added.push(id);
    state.focus = id;
    if (SW[id].meta !== state.meta) { state.meta = SW[id].meta; paintMeta(); paintSwList(); }
    computeLayout();
    createSoftwareNodes(id, true);
    syncFocusVis();
    applyLayout();
    afterStateChange();
    fitView(true);
    userMoved = false;
    Snd.addSw();
    var p = layout[id], sp = worldToScreen(p.x, p.y);
    fxRing(sp.x, sp.y, { color: SW[id].color, r1: 150, life: 620 });
    fxBurst(sp.x, sp.y, { color: SW[id].color, n: 22, speed: 170 });
    toast('已接入 ' + SW[id].name + ' · ' + D.bySw[id].length + ' 个模块展开', 'sw-' + id);
  }

  function removeSoftware(swId) {
    var i = state.added.indexOf(swId);
    if (i < 0) return;
    state.added.splice(i, 1);
    var ids = D.bySw[swId] || [];
    ids.forEach(function (sid) {
      delete state.lv[sid];
      var el = skEls.get(sid);
      if (el && el.parentNode) el.parentNode.removeChild(el);
      skEls.delete(sid);
    });
    var h = hubEls.get(swId);
    if (h && h.parentNode) h.parentNode.removeChild(h);
    hubEls.delete(swId);
    if (state.focus === swId) state.focus = state.added.length ? state.added[state.added.length - 1] : null;
    if (inspectorSkill && SK[inspectorSkill] && SK[inspectorSkill].sw === swId) { inspectorSkill = null; inspectorEl.classList.remove('open'); }
    computeLayout();
    syncFocusVis();
    applyLayout();
    paintSwList();
    afterStateChange();
    Snd.down();
    toast('已删除 ' + SW[swId].name, 'rm-' + swId);
  }

  function focusHub(id) {
    var p = layout[id];
    if (!p) return;
    focusWorld(p.x, p.y, Math.max(view.k, 0.95));
    flashNode(hubEls.get(id));
  }

  // ============================================================
  // nodes events
  // ============================================================
  nodesEl.addEventListener('click', function (e) {
    var delBtn = e.target.closest ? e.target.closest('.hub-del') : null;
    if (delBtn) { var delHub = delBtn.closest('.hub'); if (delHub && delHub.dataset.sw) removeSoftware(delHub.dataset.sw); return; }
    if (e.target.closest && e.target.closest('.core')) {
      var cp = worldToScreen(0, 0);
      fxRing(cp.x, cp.y, { color: '#ffd166', r1: 220, life: 760 });
      fxRing(cp.x, cp.y, { color: '#ffb454', r1: 120, life: 560 });
      setTimeout(function () { fxRing(cp.x, cp.y, { color: '#ffb454', r1: 300, life: 840 }); }, 110);
      var cel = document.getElementById('core');
      if (cel) { cel.classList.remove('pulse'); void cel.offsetWidth; cel.classList.add('pulse'); setTimeout(function () { cel.classList.remove('pulse'); }, 760); }
      openSelf(); return;
    }
    var n = e.target.closest ? e.target.closest('.node') : null;
    if (!n) return;
    if (n.dataset.skill) {
      var id = n.dataset.skill;
      var cur = state.lv[id] || 0;
      var next = e.shiftKey ? Math.max(0, cur - 1) : (cur >= 3 ? 0 : cur + 1);
      setLevel(id, next, e);
      openSkill(id);
    } else if (n.dataset.dir) {
      openInspector(n.dataset.dir);
    } else if (n.dataset.combo) {
      openCombo(n.dataset.combo);
    } else if (n.dataset.sw) {
      if (state.focus === n.dataset.sw) focusHub(n.dataset.sw);
      else { setFocus(n.dataset.sw); fitView(true); userMoved = false; }
      openHub(n.dataset.sw);
    }
  });

  nodesEl.addEventListener('contextmenu', function (e) {
    var n = e.target.closest ? e.target.closest('.node') : null;
    if (!n) return;
    e.preventDefault();
    if (n.dataset.skill) {
      var cur = state.lv[n.dataset.skill] || 0;
      if (cur > 0) setLevel(n.dataset.skill, cur - 1, e);
    }
  });

  nodesEl.addEventListener('pointerover', function (e) {
    var n = e.target.closest ? e.target.closest('.node') : null;
    if (!n) return;
    if (tipFor === n) return;
    tipFor = n;
    if (n.dataset.skill) { hoverSkill(n.dataset.skill); tipShow(skillTip(n.dataset.skill), e); }
    else if (n.dataset.dir) { hoverDir(n.dataset.dir); tipShow(dirTip(n.dataset.dir), e); }
    else if (n.dataset.combo) { tipShow(comboTip(n.dataset.combo), e); }
    else if (n.dataset.sw) {
      var sw = SW[n.dataset.sw];
      tipShow('<div class="tt-k">软件</div><div class="tt-t">' + esc(sw.name) + '<span class="tt-lv">' + D.bySw[sw.id].length + ' 个模块</span></div><div class="tt-d">' + esc(sw.blurb) + '</div><div class="tt-sec">点一下展开这个软件的模块</div>', e);
    }
  });

  nodesEl.addEventListener('pointermove', function (e) {
    if (tipFor) tipMove(e);
  });

  nodesEl.addEventListener('pointerout', function (e) {
    var n = e.target.closest ? e.target.closest('.node') : null;
    if (!n) return;
    if (e.relatedTarget && n.contains(e.relatedTarget)) return;
    if (tipFor === n) { tipHide(); clearHover(); }
  });

  linksEl.addEventListener('pointerdown', function (e) { e.stopPropagation(); });

  // ============================================================
  // stage pan / zoom
  // ============================================================
  var drag = null;
  function isUi(t) { return !!(t.closest && t.closest('button, .core, .inspector, .codex, .disc, .zoomctl, .hint, .route, .tooltip, .toasts, .legend, .palette, .modal')); }

  stage.addEventListener('pointerdown', function (e) {
    if (e.button !== 0) return;
    if (isUi(e.target)) return;
    drag = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y };
    try { stage.setPointerCapture(e.pointerId); } catch (er) {}
    stage.classList.add('dragging');
    if (inspectorId || inspectorSkill || inspectorSelf || inspectorCombo || inspectorHub) closeInspector();
    if (codexOpen) toggleCodex(false);
  });
  stage.addEventListener('pointermove', function (e) {
    if (!drag) return;
    view.x = drag.vx + (e.clientX - drag.x);
    view.y = drag.vy + (e.clientY - drag.y);
    applyView(false);
    userMoved = true;
  });
  function endDrag(e) { if (!drag) return; drag = null; stage.classList.remove('dragging'); }
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);

  stage.addEventListener('wheel', function (e) {
    e.preventDefault();
    var r = stage.getBoundingClientRect();
    var cx = e.clientX - r.left, cy = e.clientY - r.top;
    var f = Math.exp(-e.deltaY * 0.0013);
    var k2 = clamp(view.k * f, 0.28, 2.4);
    var ratio = k2 / view.k;
    view.x = cx - (cx - view.x) * ratio;
    view.y = cy - (cy - view.y) * ratio;
    view.k = k2;
    applyView(false);
    userMoved = true;
  }, { passive: false });

  // zoom controls
  $('#zoomctl').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    var z = b.dataset.z;
    if (z === 'in') { view.k = clamp(view.k * 1.25, 0.28, 2.4); applyView(false); }
    else if (z === 'out') { view.k = clamp(view.k / 1.25, 0.28, 2.4); applyView(false); }
    else if (z === 'fit') { fitView(true); userMoved = false; }
  });

  // sidebar events
  metaListEl.addEventListener('click', function (e) {
    var b = e.target.closest('.meta-btn'); if (!b) return;
    setMeta(b.dataset.meta);
  });
  swListEl.addEventListener('click', function (e) {
    var b = e.target.closest('.sw-item'); if (!b) return;
    var id = b.dataset.sw;
    if (state.added.indexOf(id) >= 0) {
      if (state.focus !== id) { setFocus(id); fitView(true); userMoved = false; }
      else focusHub(id);
    } else addSoftware(id);
  });

  // route click
  routeEl.addEventListener('click', function (e) {
    var st = e.target.closest('.rstep'); if (!st) return;
    var kind = st.dataset.kind, id = st.dataset.id;
    if (kind === 'meta') setMeta(id);
    else if (kind === 'software') { if (state.added.indexOf(id) >= 0) { if (state.focus !== id) { setFocus(id); fitView(true); userMoved = false; } else focusHub(id); } else addSoftware(id); }
    else if (kind === 'direction') { openInspector(id); focusDir(id); }
  });

  // stats click → codex
  var statFoundBtn = document.getElementById('statFound');
  if (statFoundBtn) statFoundBtn.addEventListener('click', function () { toggleCodex(); });

  // topbar buttons
  var btnSound = document.getElementById('btnSound');
  function paintSoundBtn() { if (btnSound) btnSound.textContent = state.sound ? '♪' : '✕'; btnSound.classList.toggle('off', !state.sound); }
  if (btnSound) btnSound.addEventListener('click', function () {
    state.sound = !state.sound;
    Snd.setMuted(!state.sound);
    paintSoundBtn(); save();
    if (state.sound) Snd.tick();
  });

  var btnSearch = document.getElementById('btnSearch');
  if (btnSearch) btnSearch.addEventListener('click', openPalette);
  var btnHelp = document.getElementById('btnHelp');
  if (btnHelp) btnHelp.addEventListener('click', function () { helpEl.classList.add('open'); });
  var btnReset = document.getElementById('btnReset');
  var resetArmed = 0;
  if (btnReset) btnReset.addEventListener('click', function () {
    var now = Date.now();
    if (now - resetArmed < 2600) {
      resetAll();
      btnReset.textContent = '重置';
      resetArmed = 0;
    } else {
      resetArmed = now;
      btnReset.textContent = '再点一次清空';
      setTimeout(function () { if (Date.now() - resetArmed >= 2600) { btnReset.textContent = '重置'; resetArmed = 0; } }, 2700);
    }
  });

  function resetAll() {
    try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
    state = defaults();
    state.intro = true;
    Snd.setMuted(!state.sound);
    // clear dom
    skEls.forEach(function (el) { if (el.parentNode) el.parentNode.removeChild(el); });
    hubEls.forEach(function (el) { if (el.parentNode) el.parentNode.removeChild(el); });
    skEls.clear(); hubEls.clear();
    closeInspector(); toggleCodex(false); discQueue = []; discBusy = false; discWrap.innerHTML = '';
    computeLayout();
    applyLayout();
    dirInfo = {};
    afterStateChange(true);
    paintMeta(); paintSwList(); paintSoundBtn();
    fitView(true);
    userMoved = false;
    toast('已重置', 'reset');
  }

  // welcome
  var wStart = document.getElementById('wStart');
  if (wStart) wStart.addEventListener('click', function () {
    welcomeEl.classList.remove('open');
    state.intro = true; save();
    Snd.unlock();
    Snd.tick();
  });
  var wSkip = document.getElementById('wSkip');
  if (wSkip) wSkip.addEventListener('click', function () {
    welcomeEl.classList.remove('open');
    state.intro = true; save();
  });

  // help close
  helpEl.addEventListener('click', function (e) {
    if (e.target === helpEl || (e.target.closest && e.target.closest('.help-x'))) helpEl.classList.remove('open');
  });

  // ============================================================
  // palette
  // ============================================================
  var palSel = 0, palItems = [];

  function paletteIndex() {
    var arr = [];
    D.software.forEach(function (s) {
      arr.push({ kind: 'sw', id: s.id, label: s.name, sub: (s.meta === '3d' ? '3D' : 'AI') + ' · 软件', color: s.color });
    });
    D.skills.forEach(function (s) {
      arr.push({ kind: 'skill', id: s.id, label: s.name, sub: SW[s.sw].name + ' · 技能', color: SW[s.sw].color });
    });
    D.directions.forEach(function (d) {
      var inf = dirInfo[d.id];
      if (!inf || inf.st === 'fog') return;
      arr.push({ kind: 'dir', id: d.id, label: d.name, sub: '方向 · ' + Math.round(inf.cov * 100) + '%', color: '#ffd166' });
    });
    return arr;
  }

  function buildPalette(q) {
    q = String(q || '').trim().toLowerCase();
    var idx = paletteIndex();
    var items;
    if (!q) {
      items = idx.filter(function (x) { return x.kind === 'sw' && state.added.indexOf(x.id) < 0; }).slice(0, 14);
    } else {
      items = idx.filter(function (x) {
        return x.label.toLowerCase().indexOf(q) >= 0 || x.sub.toLowerCase().indexOf(q) >= 0;
      });
      items.sort(function (a, b) {
        var a0 = a.label.toLowerCase().indexOf(q) === 0 ? 0 : 1;
        var b0 = b.label.toLowerCase().indexOf(q) === 0 ? 0 : 1;
        return a0 - b0;
      });
      items = items.slice(0, 24);
    }
    palItems = items; palSel = 0;
    renderPalette();
  }

  function renderPalette() {
    if (!palItems.length) {
      palResults.innerHTML = '<div class="pal-empty">没搜到。试试 KineFX、Unreal、绑定师……</div>';
      return;
    }
    var html = '';
    palItems.forEach(function (it, i) {
      var tag = it.kind === 'sw' ? '软件' : (it.kind === 'skill' ? '技能' : '方向');
      html += '<button type="button" class="pal-item' + (i === palSel ? ' sel' : '') + '" data-i="' + i + '">' +
        '<span class="pal-dot" style="background:' + it.color + '"></span>' +
        '<span class="pal-name">' + esc(it.label) + '</span>' +
        '<span class="pal-sub">' + esc(it.sub) + '</span>' +
        '<span class="pal-tag">' + tag + '</span></button>';
    });
    palResults.innerHTML = html;
  }

  function openPalette() {
    palEl.classList.add('open');
    palInput.value = '';
    buildPalette('');
    setTimeout(function () { palInput.focus(); }, 30);
  }
  function closePalette() { palEl.classList.remove('open'); }

  function choosePalette(i) {
    var it = palItems[i]; if (!it) return;
    closePalette();
    if (it.kind === 'sw') {
      if (state.added.indexOf(it.id) >= 0) focusHub(it.id);
      else addSoftware(it.id);
    } else if (it.kind === 'skill') {
      var sw = SK[it.id].sw;
      if (state.added.indexOf(sw) < 0) addSoftware(sw);
      nudgeSkill(it.id);
    } else {
      openInspector(it.id); focusDir(it.id);
    }
  }

  palInput.addEventListener('input', function () { buildPalette(palInput.value); });
  palInput.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); palSel = Math.min(palItems.length - 1, palSel + 1); renderPalette(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); palSel = Math.max(0, palSel - 1); renderPalette(); }
    else if (e.key === 'Enter') { e.preventDefault(); choosePalette(palSel); }
  });
  palResults.addEventListener('click', function (e) {
    var it = e.target.closest('.pal-item'); if (!it) return;
    choosePalette(parseInt(it.dataset.i, 10));
  });
  palEl.addEventListener('mousedown', function (e) { if (e.target === palEl) closePalette(); });

  // global keys
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Tab') {
      e.preventDefault();
      if (palEl.classList.contains('open')) closePalette(); else openPalette();
      return;
    }
    if (e.key === 'Escape') {
      if (palEl.classList.contains('open')) closePalette();
      else if (inspectorId || inspectorSkill || inspectorSelf || inspectorCombo || inspectorHub) closeInspector();
      else if (codexOpen) toggleCodex(false);
      else if (helpEl.classList.contains('open')) helpEl.classList.remove('open');
      return;
    }
    if (e.key === '?') { helpEl.classList.add('open'); }
  });

  // ============================================================
  // stars
  // ============================================================
  function buildStars() {
    var box = document.getElementById('stars');
    if (!box) return;
    var html = '';
    for (var i = 0; i < 90; i++) {
      var x = (Math.random() * 100).toFixed(2), y = (Math.random() * 100).toFixed(2);
      var s = (Math.random() < 0.82 ? 1 : 2);
      html += '<i style="left:' + x + '%;top:' + y + '%;width:' + s + 'px;height:' + s + 'px;--t:' + (3 + Math.random() * 5).toFixed(1) + 's;--d:' + (Math.random() * 5).toFixed(1) + 's"></i>';
    }
    box.innerHTML = html;
  }

  // ============================================================
  // boot
  // ============================================================
  function boot() {
    buildStars();
    var sd = document.querySelector('#statFound .stat-d');
    if (sd) sd.textContent = '/ ' + D.directions.length;
    renderDirectionNodes();
    createCore();
    computeLayout();
    paintMeta();
    paintSwList();
    buildRoute();

    state.added.forEach(function (sw) { createSoftwareNodes(sw, false); });
    // 回填存档里的技能等级：createSoftwareNodes 建出来都是 lv0，这里按 state.lv 套上
    skEls.forEach(function (el, sid) {
      var lv = state.lv[sid] || 0;
      el.classList.remove('lv0');
      el.classList.add('lv' + lv);
    });
    syncFocusVis();
    applyLayout();

    buildRoute();
    dirInfo = {};
    hasRevealedOnce = Object.keys(state.lv).length > 0;
    afterStateChange(true);   // sets dirInfo & all derived UI
    if (state.goal && DIR[state.goal]) {
      inspectorId = state.goal;
      inspectorEl.classList.add('open');
      afterStateChange(true);
    }
    paintSoundBtn();
    Snd.setMuted(!state.sound);

    sizeFx();
    fitView(false);
    requestAnimationFrame(function () { sizeFx(); fitView(false); fxLoop(0); });

    if (!state.intro) welcomeEl.classList.add('open');

    // first gesture unlocks audio
    var once = function () { Snd.unlock(); window.removeEventListener('pointerdown', once); window.removeEventListener('keydown', once); };
    window.addEventListener('pointerdown', once);
    window.addEventListener('keydown', once);

    window.addEventListener('resize', function () {
      sizeFx();
      if (!userMoved) fitView(false);
    });

    if (typeof window !== 'undefined') window.__LF = { addSoftware: addSoftware, setLevel: setLevel, setFocus: setFocus, getState: function () { return state; }, getDirInfo: function () { return dirInfo; } };
  }

  // ============================================================
  // 搭档：分享能力卡 + 合并看火花
  // ============================================================
  var pairModalEl = document.getElementById('pairModal');
  var pairBtnEl = document.getElementById('btnPair');

  function pairCardLink() {
    var nmEl = document.getElementById('pairName');
    var nm = (nmEl && nmEl.value || '').trim() || '我';
    var o = { n: nm, lv: state.lv, c: state.cond };
    var base = location.href.split('#')[0];
    return base + '#p=1.' + b64uEnc(JSON.stringify(o));
  }
  function parsePairCode(str) {
    str = String(str || '').trim();
    var m = str.match(/p=1\.([A-Za-z0-9_-]+)/);
    var code = m ? m[1] : str.replace(/^1\./, '');
    if (!code) return null;
    try {
      var o = JSON.parse(b64uDec(code));
      if (!o || !o.lv) return null;
      return { n: String(o.n || '朋友'), lv: o.lv, c: o.c || null };
    } catch (e) { return null; }
  }
  function openPairModal() {
    if (!pairModalEl) return;
    var now = document.getElementById('pairNow');
    if (now) now.innerHTML = state.partner ? ('当前搭档：<b>' + esc(state.partner.n || '朋友') + '</b> · 火花 ' + sparkCount + ' 条') : '还没有搭档。';
    var err = document.getElementById('pairErr'); if (err) err.textContent = '';
    var copied = document.getElementById('pairCopied'); if (copied) copied.textContent = '';
    pairModalEl.classList.add('open');
  }
  function closePairModal() { if (pairModalEl) pairModalEl.classList.remove('open'); }
  function exitPair() {
    state.partner = null; save();
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    afterStateChange();
    toast('已退出搭档模式', 'pair');
  }
  if (pairBtnEl) pairBtnEl.addEventListener('click', openPairModal);
  if (pairModalEl) pairModalEl.addEventListener('click', function (e) {
    if (e.target === pairModalEl || (e.target.closest && e.target.closest('.help-x'))) closePairModal();
  });
  var pairCopyEl = document.getElementById('pairCopy');
  if (pairCopyEl) pairCopyEl.addEventListener('click', function () {
    var link = pairCardLink();
    var copied = document.getElementById('pairCopied');
    if (copied) copied.textContent = link;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(function () { if (copied) copied.textContent = '已复制 ✓'; }, function () {});
    } catch (e) {}
    toast('搭档链接已生成', 'pair');
  });
  var pairGoEl = document.getElementById('pairGo');
  if (pairGoEl) pairGoEl.addEventListener('click', function () {
    var inp = document.getElementById('pairIn');
    var p = parsePairCode(inp ? inp.value : '');
    var err = document.getElementById('pairErr');
    if (!p) { if (err) err.textContent = '搭档码不对，检查一下有没有复制全'; return; }
    state.partner = p; save();
    closePairModal();
    afterStateChange();
    toast('已合并 ' + (p.n || '朋友') + ' 的能力卡', 'pair');
  });
  document.addEventListener('click', function (e) {
    if (e.target && e.target.id === 'pairExit') exitPair();
  });

  boot();
})();
