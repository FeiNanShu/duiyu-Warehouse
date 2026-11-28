/* ============================================================
 * duiyu DOMKit —— 站点面板（全站统计 / 最近 / 排行 / 标签）
 * 数据层：Wikit GraphQL；配色取自站点主题 ap4-7.css 的 :root 令牌
 * ============================================================ */
(function () {
  'use strict';
  var K = window.DOMKIT;
  if (!K) return;

  var site = K.site || 'rooms-wiki-cn';
  var PAGE_SIZE = 100;
  var MAX_PAGES = 40;

  var root, body;
  var state = { nodes: [], total: 0, ranks: null, note: '', err: '' };

  /* 暗色：样式表是异步到的，加 html 前缀抬高优先级 */
  var DARK = [
    'html:root{',
    '--dk-bg:rgb(18,35,55);',
    '--dk-bg-alt:rgb(30,48,75);',
    '--dk-ink:rgb(232,245,252);',
    '--dk-gray:rgb(164,193,215);',
    '--dk-light:rgb(120,150,180);',
    '--dk-primary:rgb(70,145,220);',
    '--dk-line:0.0625rem solid rgba(164,193,215,.4);',
    '}',
    'html,html body{background:rgb(18,35,55)!important;color:rgb(232,245,252)}',
    'html .dk-foot{background:rgb(23,42,66)}',
    'html .dk-pg,html .dk-list a{color:rgb(173,227,255)}',
    'html .dk-pg:hover,html .dk-list a:hover{color:rgb(205,239,255)}',
    'html .dk-tag{border-color:rgba(164,193,215,.45);background:rgb(30,48,75);color:rgb(232,245,252)}',
    'html .dk-bar{background:rgba(255,255,255,.07);border-color:rgba(164,193,215,.3)}',
    'html .dk-bar i{background:rgb(70,145,220);border-right-color:rgb(18,35,55)}',
    'html .dk-metrics>div{background:rgb(30,48,75);border-color:rgba(164,193,215,.4)}',
    'html .dk-sec-h{border-bottom-color:rgba(164,193,215,.4)}',
    'html .dk-list li{border-bottom-color:rgba(164,193,215,.25)}',
    'html .dk-head{border-bottom-color:rgba(164,193,215,.4)}',
    'html .dk-err{color:rgb(255,138,128)}',
    'html .dk-loading{color:rgb(164,193,215)}',
    'html .dk-toast{background:rgb(70,145,220);color:rgb(252,253,255)}',
    'html .dk-body::-webkit-scrollbar-thumb{background:rgb(70,145,220)}'
  ].join('');

  function h(s) { return K.esc(s); }
  function txt(s) {
    var t = String(s == null ? '' : s);
    for (var n = 0; n < 4; n++) {
      var u = t.replace(/&#(\d+);/g, function (_, d) { return String.fromCharCode(+d); })
        .replace(/&#x([0-9a-f]+);/gi, function (_, d) { return String.fromCharCode(parseInt(d, 16)); })
        .replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
        .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
      if (u === t) break;
      t = u;
    }
    return t;
  }
  function hh(s) { return K.esc(txt(s)); }
  function url(page) { return 'https://' + site + '.wikidot.com/' + page; }
  function days(iso) {
    if (!iso) return 9999;
    var d = new Date(iso);
    return (Date.now() - d.getTime()) / 86400000;
  }
  function date(iso) { return (iso || '').slice(0, 10); }

  function shell() {
    K.css(DARK);
    root = document.getElementById('domkit');
    if (!root) { root = document.body.appendChild(document.createElement('div')); root.id = 'domkit'; }
    root.classList.add('dk-shell');
    root.innerHTML =
      '<div class="dk-head">' +
        '<div class="dk-brand">DOMKit<span class="dk-ver">' + h(K.version) + '</span></div>' +
        '<div class="dk-sub">站点面板 · <b>' + h(site) + '</b></div>' +
      '</div>' +
      '<div class="dk-body" id="dk-body"><div class="dk-loading">正在读取站点数据…</div></div>' +
      '<div class="dk-foot">数据：Wikit GraphQL · <a href="https://wikkit.wikidot.com/graphql" target="_blank" rel="noopener">文档</a></div>';
    body = K.$('#dk-body', root);
    load();
  }

  function section(title, inner, extra) {
    return '<div class="dk-sec"><div class="dk-sec-h"><span>' + h(title) + '</span>' +
      (extra ? '<em>' + h(extra) + '</em>' : '') + '</div>' + inner + '</div>';
  }

  function pageLink(page, label, tail) {
    return '<li><a href="' + url(page) + '" target="_parent" class="dk-pg">' + hh(label) + '</a>' +
      (tail ? '<span class="dk-dim">' + tail + '</span>' : '') + '</li>';
  }

  function load() {
    state = { nodes: [], total: 0, ranks: null, note: '正在读取第 1 批…', err: '' };
    step(1);
  }

  function step(p) {
    var q = '{arts:articles(wiki:"' + site + '",page:' + p + ',pageSize:' + PAGE_SIZE + ')' +
            '{nodes{page title rating comments lastmod created_at} pageInfo{total hasNextPage}}}';
    K.wikit(q, function (d, err) {
      if (err) { state.err = err; state.note = ''; render(); return; }
      var a = (d && d.arts) || null;
      if (!a) {
        state.err = 'articles 返回空（端点可能不给这个站数据）';
        state.note = '';
        render();
        return;
      }
      var got = a.nodes || [];
      for (var i = 0; i < got.length; i++) state.nodes.push(got[i]);
      state.total = (a.pageInfo && a.pageInfo.total) || state.nodes.length;
      var more = a.pageInfo && a.pageInfo.hasNextPage && p < MAX_PAGES;
      state.err = '';
      state.note = more ? ('正在读取第 ' + (p + 1) + ' 批 · ' + state.nodes.length + ' / ' + state.total) : '';
      render();
      if (more) step(p + 1);
      else ranks();
    });
  }

  function ranks() {
    var q = '{pickR:articleRanking(wiki:"' + site + '",by:RATING){rank page title value}' +
            ' pickC:articleRanking(wiki:"' + site + '",by:COMMENTS){rank page title value}' +
            ' tags:tagRanking(wiki:"' + site + '"){rank name value}}';
    K.wikit(q, function (d, err) {
      state.ranks = err ? { r: [], c: [], t: [] } : { r: d.pickR || [], c: d.pickC || [], t: d.tags || [] };
      state.note = '';
      render();
    });
  }

  function render() {
    if (!body) return;
    if (state.err && !state.nodes.length) {
      body.innerHTML = '<div class="dk-err">读取失败：' + h(state.err) + '</div>';
      return;
    }

    var nodes = state.nodes, total = state.total;
    var sumRating = 0, weekNew = 0, weekMod = 0;
    for (var i = 0; i < nodes.length; i++) {
      var p = nodes[i];
      sumRating += (p.rating || 0);
      if (days(p.created_at) <= 7) weekNew++;
      if (days(p.lastmod) <= 7) weekMod++;
    }

    var metrics =
      '<div class="dk-metrics">' +
        '<div><b>' + (total || nodes.length) + '</b><span>页面</span></div>' +
        '<div><b>' + weekMod + '</b><span>7天更新</span></div>' +
        '<div><b>' + weekNew + '</b><span>7天新建</span></div>' +
        '<div><b>' + (nodes.length ? Math.round(sumRating / nodes.length * 10) / 10 : 0) + '</b><span>平均评分</span></div>' +
      '</div>';

    var html = metrics + (state.note ? '<div class="dk-loading">' + h(state.note) + '</div>' : '');
    if (!state.ranks) { body.innerHTML = html; return; }

    var recentMod = nodes.slice().sort(function (a, b) { return days(a.lastmod) - days(b.lastmod); }).slice(0, 20);
    var recentNew = nodes.slice().sort(function (a, b) { return days(a.created_at) - days(b.created_at); }).slice(0, 15);
    var ratingTop = (state.ranks.r || []).slice(0, 12);
    var commentTop = (state.ranks.c || []).slice(0, 12);
    var tags = (state.ranks.t || []).slice(0, 12);
    var tagMax = tags.length ? (tags[0].value || 1) : 1;

    html += section('最近更新', '<ul class="dk-list">' + recentMod.map(function (p) {
      return pageLink(p.page, p.title || p.page,
        (p.rating != null ? h(p.rating) + '分 · ' : '') + date(p.lastmod));
    }).join('') + '</ul>');

    html += section('最近创建', '<ul class="dk-list">' + recentNew.map(function (p) {
      return pageLink(p.page, p.title || p.page, date(p.created_at));
    }).join('') + '</ul>');

    html += section('评分榜', '<ul class="dk-list">' + ratingTop.map(function (r) {
      return pageLink(r.page, r.title || r.page, '<span class="dk-num">' + h(r.value) + '</span>');
    }).join('') + '</ul>');

    html += section('评论榜', '<ul class="dk-list">' + commentTop.map(function (r) {
      return pageLink(r.page, r.title || r.page, '<span class="dk-num">' + h(r.value) + '</span>');
    }).join('') + '</ul>');

    html += section('标签', '<div class="dk-tags">' + tags.map(function (t) {
      var w = Math.max(6, Math.round((t.value || 0) / tagMax * 100));
      return '<div class="dk-tagrow"><span class="dk-tag">' + h(t.name) + '</span>' +
        '<span class="dk-bar"><i style="width:' + w + '%"></i></span>' +
        '<span class="dk-dim">' + h(t.value) + '</span></div>';
    }).join('') + '</div>');

    body.innerHTML = html;
    setTimeout(function () { K.fit(); }, 30);
    console.log('[domkit] 渲染 ' + nodes.length + '/' + total + ' 页');
  }

  K.register(function () {
    shell();
    if (window.ResizeObserver) {
      try {
        new ResizeObserver(function () { K.fit(); }).observe(document.body);
      } catch (e) {}
    }
    setTimeout(function () { K.fit(); }, 200);
  });
})();
