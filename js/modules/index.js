/* ============================================================
 * duiyu DOMKit —— 站点面板（最近 / 排行 / 标签）
 * 数据层：Wikit GraphQL（CORS 开放、免 key）
 * ============================================================ */
(function () {
  'use strict';
  var K = window.DOMKIT;
  if (!K) return;

  var site = K.site || 'rooms-wiki-cn';
  var root, body;

  function h(s) { return K.esc(s); }
  /* Wikit 返回的标题已做过实体编码，循环解到稳定再转义，避免出现 &quot; */
  function txt(s) {
    var t = String(s == null ? '' : s);
    for (var n = 0; n < 4; n++) {
      var u = t.replace(/&quot;/g, '"').replace(/&#0?39;/g, "'")
        .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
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
    var q = '{arts:articles(wiki:"' + site + '",page:1,pageSize:200){nodes{page title rating comments lastmod created_at} pageInfo{total hasNextPage}}' +
            ' pickR:articleRanking(wiki:"' + site + '",by:RATING){rank page title value}' +
            ' pickC:articleRanking(wiki:"' + site + '",by:COMMENTS){rank page title value}' +
            ' tags:tagRanking(wiki:"' + site + '"){rank name value}}';

    K.wikit(q, function (d, err) {
      if (err) { body.innerHTML = '<div class="dk-err">读取失败：' + h(err) + '</div>'; return; }
      render(d);
    });
  }

  function render(d) {
    var nodes = (d.arts && d.arts.nodes) || [];
    var total = (d.arts && d.arts.pageInfo) ? d.arts.pageInfo.total : nodes.length;

    var sumRating = 0, weekNew = 0, weekMod = 0;
    nodes.forEach(function (p) {
      sumRating += (p.rating || 0);
      if (days(p.created_at) <= 7) weekNew++;
      if (days(p.lastmod) <= 7) weekMod++;
    });

    var recentMod = nodes.slice().sort(function (a, b) { return days(a.lastmod) - days(b.lastmod); }).slice(0, 15);
    var recentNew = nodes.slice().sort(function (a, b) { return days(a.created_at) - days(b.created_at); }).slice(0, 10);
    var ratingTop = (d.pickR || []).slice(0, 10);
    var commentTop = (d.pickC || []).slice(0, 10);
    var tags = (d.tags || []).slice(0, 12);
    var tagMax = tags.length ? (tags[0].value || 1) : 1;

    var metrics =
      '<div class="dk-metrics">' +
        '<div><b>' + total + '</b><span>页面</span></div>' +
        '<div><b>' + weekMod + '</b><span>7天更新</span></div>' +
        '<div><b>' + weekNew + '</b><span>7天新建</span></div>' +
        '<div><b>' + (nodes.length ? Math.round(sumRating / nodes.length * 10) / 10 : 0) + '</b><span>平均评分</span></div>' +
      '</div>' +
      (nodes.length < total
        ? '<div class="dk-dim">统计基于最近取回的 ' + nodes.length + ' / ' + total + ' 页</div>' : '');

    var html = metrics;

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
    console.log('[domkit] 面板渲染完成', total, '页');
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
