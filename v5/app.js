/* 可能性 v5 · 引擎：能力 × 条件 → 可能性 */
(function () {
  'use strict';
  var D = DATA;
  var $ = function (s, r) { return (r || document).querySelector(s); };

  var KEY = 'pmap-v5-v1';

  function defaults() {
    return { lv: {}, pack: '', cond: { time: 'mid', money: '0', market: 'cn', face: 'yes' }, open: {}, more: false };
  }
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return defaults();
      var o = JSON.parse(raw), s = defaults(), k;
      for (k in o) if (Object.prototype.hasOwnProperty.call(o, k)) s[k] = o[k];
      if (!s.cond) s.cond = defaults().cond;
      if (!s.open) s.open = {};
      return s;
    } catch (e) { return defaults(); }
  }
  var state = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function pips(n) {
    return '<i class="' + (n > 0 ? 'on' : '') + '"></i>' +
           '<i class="' + (n > 1 ? 'on' : '') + '"></i>' +
           '<i class="' + (n > 2 ? 'on' : '') + '"></i>';
  }

  // ---------- 渲染：起点包 / 能力 / 条件 ----------
  function renderPacks() {
    var html = '';
    D.packs.forEach(function (p) {
      html += '<button type="button" class="pack' + (state.pack === p.id ? ' on' : '') + '" data-pid="' + p.id + '"><b>' + esc(p.name) + '</b><span>' + esc(p.blurb) + '</span></button>';
    });
    $('#packs').innerHTML = html;
  }

  function renderAbilities() {
    var q = ($('#search').value || '').trim().toLowerCase();
    var html = '';
    D.groups.forEach(function (g) {
      var list = D.abilities.filter(function (a) {
        if (a.g !== g.id) return false;
        if (!q) return true;
        return (a.n + ' ' + a.d + ' ' + (a.offer || '')).toLowerCase().indexOf(q) >= 0;
      });
      if (!list.length) return;
      html += '<div class="grp"><div class="grp-h">' + esc(g.name) + '</div><div class="grp-b">';
      list.forEach(function (a) {
        var lv = state.lv[a.id] || 0;
        html += '<button type="button" class="ab' + (lv ? ' on' : '') + '" data-id="' + a.id + '" data-lv="' + lv + '" title="' + esc(a.d) + '">' +
          '<span class="ab-n">' + esc(a.n) + '</span><span class="ab-pips">' + pips(lv) + '</span></button>';
      });
      html += '</div></div>';
    });
    if (!html) html = '<p class="none">没找到这个能力。换个词试试，或直接点上面的「起点」。</p>';
    $('#abilities').innerHTML = html;
  }

  function renderConds() {
    var c = state.cond, html = '';
    Object.keys(D.conditions).forEach(function (k) {
      var def = D.conditions[k];
      html += '<div class="cond-row"><span class="cond-k">' + esc(def.label) + '</span><div class="cond-opts">';
      def.opts.forEach(function (o) {
        html += '<button type="button" class="co' + (c[k] === o.id ? ' on' : '') + '" data-ck="' + k + '" data-cv="' + o.id + '">' + esc(o.n) + '</button>';
      });
      html += '</div></div>';
    });
    $('#conds').innerHTML = html;
  }

  function condLabel(k) {
    var def = D.conditions[k], cur = state.cond[k];
    for (var i = 0; i < def.opts.length; i++) if (def.opts[i].id === cur) return def.opts[i].n;
    return '';
  }

  function renderSummary() {
    $('#condSummary').textContent = '你的条件：每周 ' + condLabel('time') + ' · 启动资金 ' + condLabel('money') + ' · 市场 ' + condLabel('market') + ' · ' + condLabel('face');
  }

  // ---------- 组合：能力 × 条件 → 可能性 ----------
  function compute() {
    var lv = state.lv, cond = state.cond;
    var out = [];
    D.abilities.forEach(function (a) {
      if (!a.m) return;
      var L = lv[a.id] || 0;
      if (!L) return;
      D.modes.forEach(function (m) {
        if (m.id === 'oversea' && cond.market !== 'abroad') return;
        var boosts = m.boosts.filter(function (id) { return id !== a.id; }).map(function (id) { return { id: id, have: lv[id] || 0, need: 1 }; });
        var bHave = 0;
        boosts.forEach(function (b) { if (b.have >= 1) bHave++; });
        var mainCov = Math.min(L, m.mlv) / m.mlv;
        var bCov = boosts.length ? bHave / boosts.length : 1;
        var score = mainCov * 0.55 + bCov * 0.35 + 0.10;
        if (m.id === 'studio' && (cond.time === 'low' || cond.money === '0')) score *= 0.55;
        if (m.id === 'content' && cond.face === 'no' && !(lv.write || 0)) score *= 0.8;
        out.push({ a: a, m: m, L: L, score: score });
      });
    });
    out.sort(function (x, y) { return y.score - x.score; });
    out.forEach(function (c) { c.pct = Math.round(c.score * 100); });
    return out;
  }

  function condNotes(c) {
    var cs = [], m = c.m, cond = state.cond;
    if (m.id === 'studio' && cond.time === 'low') cs.push('每周 ≤5h：先别做要养人的');
    if (m.id === 'studio' && cond.money === '0') cs.push('启动资金 0：工作室先放放');
    if (m.id === 'content' && cond.face === 'no') cs.push('不想出镜：用写作 / 剪辑代替');
    if (m.id === 'gig' && cond.time === 'low') cs.push('时间少：只接周末单');
    if (m.id === 'oversea') cs.push('市场设了海外：收款、英语是门槛');
    return cs;
  }

  function needsOf(c) {
    var lv = state.lv, seen = {}, out = [];
    out.push({ id: c.a.id, need: c.m.mlv, have: c.L, main: true });
    seen[c.a.id] = 1;
    c.m.boosts.forEach(function (id) {
      if (seen[id]) return;
      seen[id] = 1;
      out.push({ id: id, need: 1, have: lv[id] || 0 });
    });
    return out;
  }

  function chainHtml(c) {
    var a = c.a, m = c.m, lv = state.lv;
    var needs = needsOf(c);
    var gaps = needs.filter(function (n) { return n.have < n.need; });
    var h = '';

    // 1 缺什么
    h += '<div class="ch-b"><h4>缺什么</h4><div class="need-list">';
    needs.forEach(function (n) {
      var ab = D.AB[n.id];
      var cls = n.have >= n.need ? 'nd ok' : (n.have > 0 ? 'nd part' : 'nd miss');
      h += '<span class="' + cls + '">' + (n.have >= n.need ? '✓ ' : '✗ ') + esc(ab.n) + ' ' + Math.min(n.have, n.need) + '/' + n.need + '</span>';
    });
    h += '</div></div>';

    // 2 能不能从别处补
    h += '<div class="ch-b"><h4>能不能从别处补</h4>';
    if (!gaps.length) {
      h += '<p class="ch-p">没有硬缺口——用现在会的就能开张。</p>';
    } else {
      h += '<ul class="alt-list">';
      gaps.forEach(function (n) {
        var ab = D.AB[n.id];
        var bl = (D.borrow && D.borrow[n.id]) || [];
        var others = bl.filter(function (id) { return (lv[id] || 0) > 0; }).slice(0, 2);
        var line = '';
        if (others.length) line += '你会的「' + others.map(function (id) { return D.AB[id].n; }).join('」「') + '」能顶一部分；';
        if (ab.g === 'gate') line += '硬门槛，省不掉：只能去考 / 去办';
        else line += '或找人搭伙（分成 / 外包）';
        h += '<li><b>' + esc(ab.n) + '</b>：' + esc(line) + '</li>';
      });
      h += '</ul>';
    }
    h += '</div>';

    // 3 怎么补
    h += '<div class="ch-b"><h4>怎么补</h4>';
    if (!gaps.length) {
      h += '<p class="ch-p">不缺东西。下一步：先做出第 1 个能拿出手的成果。</p>';
    } else {
      h += '<ul class="step-list">';
      gaps.forEach(function (n) {
        var ab = D.AB[n.id];
        h += '<li><b>' + esc(ab.n) + '</b>：' + esc(ab.first || '') + '（' + esc(ab.learn || '') + '）</li>';
      });
      h += '</ul>';
    }
    h += '</div>';

    // 4 要不要加强
    h += '<div class="ch-b"><h4>要不要加强</h4>';
    if (c.L >= m.mlv) {
      if (c.L >= 3) h += '<p class="ch-p">「' + esc(a.n) + '」已满级（3 级）——够用了。</p>';
      else h += '<p class="ch-p">「' + esc(a.n) + '」现在 ' + c.L + ' 级，门槛是 ' + m.mlv + ' 级——够了。想多收钱、接更难的单，再升 1 级。</p>';
    } else {
      h += '<p class="ch-p">「' + esc(a.n) + '」现在 ' + c.L + ' 级，这条路要 ' + m.mlv + ' 级——先补到 ' + m.mlv + ' 级，才有议价权。</p>';
    }
    h += '</div>';

    // 5 坑与收入
    h += '<div class="ch-b"><h4>坑与收入</h4>';
    h += '<p class="ch-p"><b>收入形态：</b>' + esc(m.income) + '</p>';
    var seen = {}, rks = [];
    (m.risks || []).concat(a.risk || []).forEach(function (r) { if (!seen[r]) { seen[r] = 1; rks.push(r); } });
    h += '<div class="risk-list">' + rks.map(function (r) { return '<span class="rk">' + esc(r) + '</span>'; }).join('') + '</div>';
    h += '<p class="ch-fine">数字自己核实：看当地招聘 / 接单群 / 同行报价。</p>';
    h += '</div>';

    return h;
  }

  function cardHtml(c) {
    var a = c.a, m = c.m;
    var key = a.id + '|' + m.id;
    var open = !!state.open[key];
    var what = m.what.replace('{offer}', a.offer);
    var notes = condNotes(c);
    var h = '<article class="card' + (open ? ' open' : '') + '">';
    h += '<div class="cd-top"><h3>' + esc(a.offer + m.suffix) + '</h3><span class="cd-tag">' + esc(m.label) + '</span><span class="cd-pct">' + c.pct + '%</span></div>';
    h += '<p class="cd-what">' + esc(what) + '</p>';
    if (notes.length) h += '<div class="cd-note">' + notes.map(function (n) { return '<span>' + esc(n) + '</span>'; }).join('') + '</div>';
    h += '<button type="button" class="cd-btn" data-key="' + key + '">' + (open ? '收起链路 ▴' : '看链路 ▾') + '</button>';
    if (open) h += '<div class="chain">' + chainHtml(c) + '</div>';
    h += '</article>';
    return h;
  }

  function renderResults() {
    var cands = compute();
    var shown = cands.filter(function (c) { return c.score >= 0.30; });
    var top = shown.slice(0, 5);
    var rest = shown.slice(5, 14);
    var html = top.map(cardHtml).join('');
    if (rest.length) {
      if (state.more) html += rest.map(cardHtml).join('');
      html += '<button type="button" class="more-btn" id="moreBtn">' + (state.more ? '收起 ↑' : '还有 ' + rest.length + ' 条 ↓') + '</button>';
    }
    $('#cards').innerHTML = html;
    $('#empty').style.display = shown.length ? 'none' : 'block';
    $('#resCount').textContent = shown.length ? ('能拼出 ' + shown.length + ' 条') : '';
  }

  // ---------- 事件 ----------
  $('#packs').addEventListener('click', function (e) {
    var b = e.target.closest('.pack');
    if (!b) return;
    var p = null;
    D.packs.forEach(function (x) { if (x.id === b.dataset.pid) p = x; });
    if (!p) return;
    state.lv = {};
    Object.keys(p.start).forEach(function (k) { state.lv[k] = p.start[k]; });
    state.pack = p.id;
    state.open = {};
    save();
    renderAll();
  });

  $('#abilities').addEventListener('click', function (e) {
    var b = e.target.closest('.ab');
    if (!b) return;
    var id = b.dataset.id;
    var cur = state.lv[id] || 0;
    var next = (cur + 1) % 4;
    if (next) state.lv[id] = next; else delete state.lv[id];
    save();
    renderAll();
  });

  $('#search').addEventListener('input', function () { renderAbilities(); });

  $('#conds').addEventListener('click', function (e) {
    var b = e.target.closest('.co');
    if (!b) return;
    state.cond[b.dataset.ck] = b.dataset.cv;
    save();
    renderAll();
  });

  $('#cards').addEventListener('click', function (e) {
    var mb = e.target.closest('#moreBtn');
    if (mb) { state.more = !state.more; save(); renderResults(); return; }
    var btn = e.target.closest('.cd-btn');
    if (!btn) return;
    var key = btn.dataset.key;
    state.open[key] = !state.open[key];
    save();
    renderResults();
  });

  $('#reset').addEventListener('click', function () {
    state = defaults();
    save();
    $('#search').value = '';
    renderAll();
  });

  function renderAll() {
    renderPacks();
    renderAbilities();
    renderConds();
    renderSummary();
    renderResults();
  }

  renderAll();
})();
