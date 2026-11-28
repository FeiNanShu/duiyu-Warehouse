/* ============================================================
 * duiyu DOMKit 模块 —— 在 frame 内渲染的工具台界面
 * 数据层：Wikit GraphQL（CORS 开放、免 key）
 * ============================================================ */
(function () {
  'use strict';
  var K = window.DOMKIT;
  if (!K) return;

  var state = { page: K.page || '', tab: 'over' };
  var root, body, subline;

  var TABS = [
    ['over', '概览'],
    ['vote', '投票'],
    ['hist', '历史'],
    ['browse', '浏览'],
    ['src', '源码']
  ];

  function h(s) { return K.esc(s); }

  function shell() {
    root = document.getElementById('domkit');
    if (!root) { root = document.body.appendChild(document.createElement('div')); root.id = 'domkit'; }
    root.classList.add('dk-shell');
    root.innerHTML =
      '<div class="dk-head">' +
        '<div class="dk-brand">DOMKit<span class="dk-ver">' + h(K.version) + '</span></div>' +
        '<div class="dk-sub" id="dk-sub"></div>' +
      '</div>' +
      '<div class="dk-tabs">' +
        TABS.map(function (t) { return '<button class="dk-tab" data-tab="' + t[0] + '">' + t[1] + '</button>'; }).join('') +
      '</div>' +
      '<div class="dk-body" id="dk-body"></div>' +
      '<div class="dk-foot">数据：Wikit GraphQL · <a href="https://wikkit.wikidot.com/graphql" target="_blank" rel="noopener">文档</a></div>';

    body = K.$('#dk-body', root);
    subline = K.$('#dk-sub', root);

    K.$$('.dk-tab', root).forEach(function (b) {
      b.addEventListener('click', function () {
        state.tab = b.getAttribute('data-tab');
        paint();
      });
    });
  }

  function paint() {
    K.$$('.dk-tab', root).forEach(function (b) {
      b.classList.toggle('on', b.getAttribute('data-tab') === state.tab);
    });
    subline.innerHTML = h(K.site || '未知站点') + ' · ' +
      (state.page ? '<b>' + h(state.page) + '</b>' : '<span class="dk-warn">未识别当前页</span>');

    if (state.tab === 'over') renderOverview();
    else if (state.tab === 'vote') renderVotes();
    else if (state.tab === 'hist') renderHistory();
    else if (state.tab === 'browse') renderBrowse();
    else renderSource();
  }

  function needPage() {
    body.innerHTML =
      '<div class="dk-note">frame 被跨源限制，读不到父页面 URL；这里需要你指定页面名（如 <code>start</code> 或 <code>level-0</code>）。</div>' +
      '<div class="dk-row"><input id="dk-page-input" class="dk-input" placeholder="页面名，例如 start" value="' + h(K.page || '') + '">' +
      '<button id="dk-page-go" class="dk-btn">载入</button></div>';
    K.$('#dk-page-go', body).addEventListener('click', function () {
      var v = (K.$('#dk-page-input', body).value || '').trim();
      if (!v) return;
      state.page = v.replace(/^\/+/, '');
      cacheFlush();
      paint();
    });
    return true;
  }

  var memo = {};
  function cacheFlush() { memo = {}; }

  function load(key, query, cb) {
    if (memo[key]) { cb(memo[key], null); return; }
    body.innerHTML = '<div class="dk-loading">查询中…（Wikit 响应通常 5–20 秒）</div>';
    K.wikit(query, function (data, err) {
      if (err) { body.innerHTML = '<div class="dk-err">查询失败：' + h(err) + '</div><button class="dk-btn" id="dk-retry">重试</button>'; bindRetry(); return; }
      memo[key] = data;
      cb(data, null);
    });
  }

  function bindRetry() {
    var b = K.$('#dk-retry', body);
    if (b) b.addEventListener('click', function () { cacheFlush(); paint(); });
  }

  function kv(rows) {
    return '<table class="dk-kv">' + rows.map(function (r) {
      return '<tr><th>' + h(r[0]) + '</th><td>' + r[1] + '</td></tr>';
    }).join('') + '</table>';
  }

  /* ---------------- 概览 ---------------- */
  function renderOverview() {
    if (!state.page && needPage()) return;
    var q = '{article(wiki:"' + K.site + '",page:"' + state.page +
      '"){title page_id rating upvotes downvotes comments author tags created_at lastmod revision_count editor_count status url}}';
    load('over:' + state.page, q, function (d) {
      var a = d.article;
      if (!a) {
        body.innerHTML = '<div class="dk-err">Wikit 里查不到这一页：<b>' + h(state.page) + '</b><br>可能尚未被索引，或页面名写错。</div>';
        return;
      }
      body.innerHTML = kv([
        ['标题', '<b>' + h(a.title) + '</b>'],
        ['评分', h(a.rating) + ' <span class="dk-dim">(' + h(a.upvotes) + '↑ / ' + h(a.downvotes) + '↓)</span>'],
        ['评论', h(a.comments)],
        ['作者', h(a.author)],
        ['标签', (a.tags && a.tags.length) ? a.tags.map(function (t) { return '<span class="dk-tag">' + h(t) + '</span>'; }).join(' ') : '<span class="dk-dim">无</span>'],
        ['页面 id', h(a.page_id)],
        ['创建', h((a.created_at || '').slice(0, 10))],
        ['最后修改', h((a.lastmod || '').slice(0, 10))],
        ['版本数', h(a.revision_count) + ' <span class="dk-dim">/ 编辑者 ' + h(a.editor_count) + '</span>'],
        ['状态', a.status === 'deleted' ? '<span class="dk-err-inline">已删除</span>' : h(a.status || '正常')]
      ]);
    });
  }

  /* ---------------- 投票 ---------------- */
  function renderVotes() {
    if (!state.page && needPage()) return;
    var q = '{articleVoteSnapshot(wiki:"' + K.site + '",page:"' + state.page + '"){uid username vote}}';
    load('vote:' + state.page, q, function (d) {
      var list = d.articleVoteSnapshot || [];
      var up = list.filter(function (x) { return x.vote > 0; });
      var dn = list.filter(function (x) { return x.vote < 0; });
      body.innerHTML =
        '<div class="dk-metrics"><div><b>' + up.length + '</b><span>正票</span></div>' +
        '<div><b>' + dn.length + '</b><span>负票</span></div></div>' +
        (list.length ? '<ul class="dk-list">' + list.map(function (x) {
          return '<li><span class="' + (x.vote > 0 ? 'dk-up' : 'dk-down') + '">' + (x.vote > 0 ? '+' : '−') + '</span> ' +
            h(x.username || '（已注销）') + '</li>';
        }).join('') + '</ul>' : '<div class="dk-dim">暂无票。</div>');
    });
  }

  /* ---------------- 历史 ---------------- */
  function renderHistory() {
    if (!state.page && needPage()) return;
    var q = '{articleHistory(wiki:"' + K.site + '",page:"' + state.page + '",limit:15){rev_no flags username comment changed_at}}';
    load('hist:' + state.page, q, function (d) {
      var list = d.articleHistory || [];
      body.innerHTML = list.length ? '<ul class="dk-list">' + list.map(function (r) {
        return '<li><b>#' + h(r.rev_no) + '</b> ' + h(r.username || '?') +
          ' <span class="dk-dim">' + h((r.changed_at || '').slice(0, 16).replace('T', ' ')) + '</span>' +
          (r.comment ? '<div class="dk-cmt">' + h(r.comment) + '</div>' : '') + '</li>';
      }).join('') + '</ul>' : '<div class="dk-dim">没有修订记录。</div>';
    });
  }

  /* ---------------- 浏览 ---------------- */
  function renderBrowse() {
    body.innerHTML =
      '<div class="dk-row"><input id="dk-kw" class="dk-input" placeholder="标题关键词（可空）">' +
      '<button id="dk-search" class="dk-btn">查</button></div>' +
      '<div class="dk-dim" style="margin:6px 0">列出 ' + h(K.site) + ' 的页面</div>' +
      '<div id="dk-res"></div>';
    K.$('#dk-search', body).addEventListener('click', doBrowse);
    doBrowse();

    function doBrowse() {
      var kw = (K.$('#dk-kw', body).value || '').trim();
      var q = '{articles(wiki:"' + K.site + '",page:1,pageSize:20' +
        (kw ? ',titleKeyword:"' + kw.replace(/"/g, '') + '"' : '') + '){nodes{page title rating lastmod} pageInfo{total hasNextPage}}}';
      var box = K.$('#dk-res', body);
      box.innerHTML = '<div class="dk-loading">查询中…</div>';
      K.wikit(q, function (d, err) {
        if (err) { box.innerHTML = '<div class="dk-err">' + h(err) + '</div>'; return; }
        var list = (d.articles && d.articles.nodes) || [];
        box.innerHTML = '<div class="dk-dim">共 ' + h(d.articles.pageInfo.total) + ' 页，显示前 ' + list.length + '</div>' +
          '<ul class="dk-list">' + list.map(function (p) {
            return '<li><a class="dk-link" data-page="' + h(p.page) + '">' + h(p.title || p.page) + '</a>' +
              ' <span class="dk-dim">' + h(p.rating) + '分 · ' + h((p.lastmod || '').slice(0, 10)) + '</span></li>';
          }).join('') + '</ul>';
        K.$$('.dk-link', box).forEach(function (a) {
          a.addEventListener('click', function () {
            state.page = a.getAttribute('data-page');
            state.tab = 'over';
            cacheFlush();
            paint();
          });
        });
      });
    }
  }

  /* ---------------- 源码 ---------------- */
  function renderSource() {
    if (!state.page && needPage()) return;
    body.innerHTML =
      '<div class="dk-note">' +
        '<b>复制整页源码</b> 目前没有可用通道。<br><br>' +
        '原因：html 块文档在 <code>*.wdfiles.com</code>，与主站跨源；父页面无 JS；Wikidot 的 <code>viewsource</code> 接口需要 token，跨源取不到。<br><br>' +
        'Wikit GraphQL 已经索引本页元数据，但 schema 里没有 <code>source</code>/<code>content</code> 字段——需要他们加字段，或自建一个带 key 的中转。' +
      '</div>' +
      '<div class="dk-row"><button class="dk-btn" id="dk-open-edit">在新标签打开编辑器</button></div>';
    var b = K.$('#dk-open-edit', body);
    if (b) b.addEventListener('click', function () {
      window.open('https://' + K.site + '.wikidot.com/' + state.page + '/edit/true', '_blank');
    });
  }

  /* ---------------- 启动 ---------------- */
  K.register(function () {
    shell();
    paint();
    console.log('[domkit] UI 已挂载，site=' + K.site + ' page=' + (K.page || '(未知)'));
  });
})();
