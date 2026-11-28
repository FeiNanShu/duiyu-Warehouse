/* ============================================================
 * duiyu DOMKit —— 站点面板（全站统计 / 最近 / 排行 / 作者）
 * ============================================================ */
(function () {
  'use strict';
  var K = window.DOMKIT;
  if (!K) return;

  var site = K.site || 'rooms-wiki-cn';
  var PAGE_SIZE = 100;
  var MAX_PAGES = 40;

  var root, body;
  var state = {
    nodes: [], total: 0, ranks: null, note: '', err: '',
    aQuery: '', aBusy: false, aErr: '', aResult: null
  };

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
    'html .dk-input{background:rgb(30,48,75);color:rgb(232,245,252);border-color:rgba(164,193,215,.45)}',
    'html .dk-btn{background:rgb(70,145,220);color:rgb(252,253,255);border-color:rgba(164,193,215,.5)}',
    'html .dk-btn:hover{background:rgb(27,100,191)}',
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
  function gqlStr(s) { return String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"'); }
  function url(page) { return 'https://' + site + '.wikidot.com/' + page; }
  function days(iso) {
    if (!iso) return 9999;
    var d = new Date(iso);
    return (Date.now() - d.getTime()) / 86400000;
  }
  function date(iso) { return (iso || '').slice(0, 10); }
  function isDeleted(page) { return /^deleted:/.test(page || ''); }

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

  function authorLink(name, tail) {
    return '<li><a href="#" data-author="' + h(name) + '" class="dk-pg dk-author-link">' + h(name) + '</a>' +
      '<span class="dk-num">' + h(tail) + '</span></li>';
  }

  function load() {
    state.nodes = []; state.total = 0; state.ranks = null;
    state.note = '正在读取第 1 批…'; state.err = '';
    step(1);
  }

  function step(p) {
    var q = '{arts:articles(wiki:"' + site + '",page:' + p + ',pageSize:' + PAGE_SIZE + ')' +
            '{nodes{page title author rating comments lastmod created_at} pageInfo{total hasNextPage}}}';
    K.wikit(q, function (d, err) {
      if (err) { state.err = err; state.note = ''; render(); return; }
      var a = (d && d.arts) || null;
      if (!a) { state.err = 'articles 返回空'; state.note = ''; render(); return; }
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
            ' aR:authorRanking(wiki:"' + site + '",by:RATING){rank name value}' +
            ' aC:authorRanking(wiki:"' + site + '",by:COMMENTS){rank name value}' +
            ' tags:tagRanking(wiki:"' + site + '"){rank name value}}';
    K.wikit(q, function (d, err) {
      state.ranks = err ? {} : { r: d.pickR || [], c: d.pickC || [], ar: d.aR || [], ac: d.aC || [], t: d.tags || [] };
      state.note = '';
      render();
    });
  }

  function searchAuthor(name) {
    name = (name || '').trim();
    state.aQuery = name;
    if (!name) return;
    state.aBusy = true; state.aErr = ''; state.aResult = null;
    render();
    authorPage(1, []);
  }

  function authorPage(p, acc) {
    var nm = gqlStr(state.aQuery);
    var q = '{au:articles(wiki:"' + site + '",authorName:"' + nm + '",page:' + p + ',pageSize:' + PAGE_SIZE + ')' +
            '{nodes{page title rating comments lastmod created_at} pageInfo{total hasNextPage}}}';
    K.wikit(q, function (d, err) {
      if (err) { state.aBusy = false; state.aErr = err; render(); return; }
      var a = (d && d.au) || null;
      if (!a) { state.aBusy = false; state.aErr = '查询返回空'; render(); return; }
      var got = a.nodes || [];
      for (var i = 0; i < got.length; i++) acc.push(got[i]);
      var more = a.pageInfo && a.pageInfo.hasNextPage && p < MAX_PAGES;
      if (more) { authorPage(p + 1, acc); return; }
      state.aBusy = false;
      state.aResult = summarize(acc);
      render();
    });
  }

  function summarize(list) {
    var pages = 0, comments = 0, rating = 0, newest = '';
    var live = [];
    for (var i = 0; i < list.length; i++) {
      var p = list[i];
      if (isDeleted(p.page)) continue;
      pages++;
      comments += (p.comments || 0);
      rating += (p.rating || 0);
      if (!newest || days(p.lastmod) < days(newest)) newest = p.lastmod;
      live.push(p);
    }
    live.sort(function (a, b) { return days(a.lastmod) - days(b.lastmod); });
    return { pages: pages, comments: comments, rating: rating, newest: newest, list: live };
  }

  function render() {
    if (!body) return;
    if (state.err && !state.nodes.length) {
      body.innerHTML = '<div class="dk-err">读取失败：' + h(state.err) + '</div>';
      return;
    }

    var nodes = state.nodes, total = state.total;
    var sumRating = 0, weekNew = 0, weekMod = 0, comments = 0;
    var authors = {}, authorCount = 0, liveCount = 0;
    for (var i = 0; i < nodes.length; i++) {
      var p = nodes[i];
      if (isDeleted(p.page)) continue;
      liveCount++;
      sumRating += (p.rating || 0);
      comments += (p.comments || 0);
      if (days(p.created_at) <= 7) weekNew++;
      if (days(p.lastmod) <= 7) weekMod++;
      var au = p.author || '?';
      if (!authors[au]) { authors[au] = 1; authorCount++; }
    }

    var metrics =
      '<div class="dk-metrics">' +
        '<div><b>' + (total || nodes.length) + '</b><span>页面</span></div>' +
        '<div><b>' + authorCount + '</b><span>作者</span></div>' +
        '<div><b>' + weekMod + '</b><span>7天更新</span></div>' +
        '<div><b>' + weekNew + '</b><span>7天新建</span></div>' +
        '<div><b>' + comments + '</b><span>评论总数</span></div>' +
        '<div><b>' + (liveCount ? Math.round(sumRating / liveCount * 10) / 10 : 0) + '</b><span>平均评分</span></div>' +
      '</div>';

    var html = metrics + (state.note ? '<div class="dk-loading">' + h(state.note) + '</div>' : '');
    if (!state.ranks) { body.innerHTML = html; return; }

    var recentMod = nodes.filter(function (x) { return !isDeleted(x.page); })
      .sort(function (a, b) { return days(a.lastmod) - days(b.lastmod); }).slice(0, 20);
    var recentNew = nodes.filter(function (x) { return !isDeleted(x.page); })
      .sort(function (a, b) { return days(a.created_at) - days(b.created_at); }).slice(0, 15);
    var ratingTop = (state.ranks.r || []).slice(0, 12);
    var commentTop = (state.ranks.c || []).slice(0, 12);
    var authorTopC = (state.ranks.ac || []).slice(0, 10);
    var authorTopR = (state.ranks.ar || []).slice(0, 10);
    var tags = (state.ranks.t || []).slice(0, 12);
    var tagMax = tags.length ? (tags[0].value || 1) : 1;

    html += section('最近更新', '<ul class="dk-list">' + recentMod.map(function (p) {
      return pageLink(p.page, p.title || p.page,
        (p.rating != null ? h(p.rating) + '分 · ' : '') + date(p.lastmod));
    }).join('') + '</ul>');

    html += section('最近创建', '<ul class="dk-list">' + recentNew.map(function (p) {
      return pageLink(p.page, p.title || p.page, date(p.created_at));
    }).join('') + '</ul>');

    html += section('作者搜索',
      '<div class="dk-row">' +
        '<input class="dk-input" id="dk-q" placeholder="作者名（与站点署名一致，如 feinansu）" value="' + h(state.aQuery) + '">' +
        '<button class="dk-btn" id="dk-go">查询</button>' +
      '</div>' +
      (state.aBusy ? '<div class="dk-loading">正在读取该作者的页面…</div>' : '') +
      (state.aErr ? '<div class="dk-err">查询失败：' + h(state.aErr) + '</div>' : '') +
      (state.aResult ? authorCard(state.aResult) : ''), '按作者名聚合');

    html += section('作者 · 评论榜', '<ul class="dk-list">' + authorTopC.map(function (r) {
      return authorLink(r.name, r.value);
    }).join('') + '</ul>', '点名字可下查');

    html += section('作者 · 评分榜', '<ul class="dk-list">' + authorTopR.map(function (r) {
      return authorLink(r.name, r.value);
    }).join('') + '</ul>', '点名字可下查');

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
    bind();
    setTimeout(function () { K.fit(); }, 30);
  }

  function authorCard(r) {
    var metrics =
      '<div class="dk-metrics">' +
        '<div><b>' + r.pages + '</b><span>页面</span></div>' +
        '<div><b>' + r.comments + '</b><span>评论</span></div>' +
        '<div><b>' + r.rating + '</b><span>总评分</span></div>' +
        '<div><b>' + (r.pages ? Math.round(r.rating / r.pages * 10) / 10 : 0) + '</b><span>均分</span></div>' +
      '</div>';
    if (!r.pages) return metrics + '<div class="dk-dim">没查到该名字下的页面（署名要完全一致）</div>';
    return metrics +
      '<div class="dk-dim">最近更新 ' + date(r.newest) + '</div>' +
      '<ul class="dk-list">' + r.list.slice(0, 30).map(function (p) {
        return pageLink(p.page, p.title || p.page,
          (p.rating != null ? h(p.rating) + '分/' : '') + h(p.comments || 0) + '评 · ' + date(p.lastmod));
      }).join('') + '</ul>';
  }

  function bind() {
    var input = body.querySelector('#dk-q');
    var go = body.querySelector('#dk-go');
    if (go) go.addEventListener('click', function () { searchAuthor(input ? input.value : ''); });
    if (input) input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); searchAuthor(input.value); }
    });
    body.querySelectorAll('.dk-author-link').forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        searchAuthor(a.getAttribute('data-author'));
      });
    });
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
