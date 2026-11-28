/* ============================================================
 * duiyu DOMKit core v2 —— 运行在 html 块自己的 frame 里
 * ============================================================ */
(function () {
  'use strict';

  var w = window;
  var K = w.DOMKIT = w.DOMKIT || {};
  if (K.__booted) return;
  K.__booted = true;
  K.version = '20261129-6';
  K.BASE = w.__DK_BASE || 'https://feinanshu.github.io/duiyu-Warehouse/';
  K.doc = document;

  var ref = document.referrer || '';
  var anc = (w.location.ancestorOrigins && w.location.ancestorOrigins.length)
    ? w.location.ancestorOrigins[0] : '';

  function hostOf(u) {
    try { return u ? new URL(u).hostname : ''; } catch (e) { return ''; }
  }
  function siteFromHost(h) {
    if (!h) return '';
    return h.replace(/^www\./, '').replace(/\.wikidot\.com$/, '').replace(/\.wdfiles\.com$/, '');
  }

  var site = siteFromHost(hostOf(anc)) || siteFromHost(hostOf(ref)) || siteFromHost(location.hostname);
  var page = '';
  var refPath = '';
  try { if (ref) refPath = new URL(ref).pathname || '/'; } catch (e) {}

  if (refPath && refPath !== '/') {
    page = decodeURIComponent(refPath.replace(/^\/+/, '').replace(/\/+$/, ''));
  }
  if (!page || /\/html\//.test(refPath)) page = '';

  K.site = site;
  K.page = page;
  K.pageKnown = !!page;

  K.$ = function (sel, root) { return (root || document).querySelector(sel); };
  K.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  K.el = function (tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  };

  K.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  };

  K.css = function (text) {
    var s = K.el('style', '', text);
    document.head.appendChild(s);
    return s;
  };

  K.loadCss = function (path) {
    var x = new XMLHttpRequest();
    x.open('GET', K.BASE + path);
    x.onload = function () { if (x.status < 300) K.css(x.responseText); };
    x.onerror = function () { console.warn('[domkit] css 加载失败 ' + path); };
    x.send();
  };

  var queue = [];
  K.register = function (fn) { queue.push(fn); };

  K.blockId = (function () {
    var m = location.pathname.match(/\/local--html\/[^\/]+\/([^\/]+)\//);
    return m ? m[1] : '';
  })();

  K.fit = function (hgt) {
    if (!K.blockId) return;
    document.documentElement.style.height = 'auto';
    document.documentElement.style.overflow = 'visible';
    document.body.style.height = 'auto';
    document.body.style.overflow = 'visible';
    var box0 = document.getElementById('domkit');
    if (box0) box0.style.height = 'auto';
    var h = Math.round(hgt || 0);
    if (!h) {
      var box = document.getElementById('domkit') || document.body;
      h = Math.ceil(box.getBoundingClientRect().height) + 2;
    }
    if (h === K.__lastFit) return;
    K.__lastFit = h;
    var f = document.getElementById('dk-resizer');
    if (!f) {
      f = K.el('iframe');
      f.id = 'dk-resizer';
      f.style.cssText = 'position:absolute;left:-9999px;top:0;width:1px;height:1px;border:0';
      document.body.appendChild(f);
    }
    f.src = 'https://' + (site || 'rooms-wiki-cn') + '.wikidot.com/common--javascript/resize-iframe.html#' + h + '/' + K.blockId;
  };

  K.run = function () {
    K.loadCss('css/domkit.css');
    for (var i = 0; i < queue.length; i++) {
      try { queue[i](K); } catch (e) { console.warn('[domkit] 模块失败', e); }
    }
    setTimeout(function () { K.fit(); }, 60);
  };

  K.toast = function (msg) {
    var t = K.$('#dk-toast');
    if (!t) { t = K.el('div', 'dk-toast'); t.id = 'dk-toast'; document.body.appendChild(t); }
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t.__timer);
    t.__timer = setTimeout(function () { t.classList.remove('show'); }, 2400);
  };

  var GENERIC = 'https://wikit.unitreaty.org/apiv1/graphql';
  var BACKROOMS = 'https://wikit.unitreaty.org/backrooms/apiv1/graphql';

  K.endpoints = function () {
    return (site === 'backroom-wiki-cn' || site === 'backrooms-wiki-cn')
      ? [BACKROOMS, GENERIC]
      : [GENERIC];
  };

  var cache = {};
  K.wikit = function (query, cb) {
    var key = query.replace(/\s+/g, '');
    if (cache[key]) { cb(cache[key], null); return; }

    var eps = K.endpoints();
    var ei = 0, tries = 0, done = false;
    var MAX_TRIES = 3;
    var TIMEOUT = 35000;

    function attempt() {
      var ep = eps[ei];
      var finished = false;
      var timer = setTimeout(function () {
        if (finished) return;
        finished = true;
        retry('timeout');
      }, TIMEOUT);

      function retry(msg) {
        tries++;
        if (!done && tries < MAX_TRIES) { setTimeout(attempt, 1500); return; }
        if (ei + 1 < eps.length) { ei++; tries = 0; attempt(); return; }
        done = true;
        cb(null, msg);
      }

      fetch(ep, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: query })
      }).then(function (r) { return r.text(); }).then(function (txt) {
        if (finished) return;
        finished = true; clearTimeout(timer);
        var json = null;
        try { json = JSON.parse(txt); } catch (e) {}
        if (!json || json.errors || !json.data) {
          retry((json && json.errors && json.errors[0] && json.errors[0].message) || 'bad response');
          return;
        }
        cache[key] = json.data;
        done = true; cb(json.data, null);
      }).catch(function (err) {
        if (finished) return;
        finished = true; clearTimeout(timer);
        retry((err && err.message) || 'fetch failed');
      });
    }
    attempt();
  };

  K.log = function () {
    console.log('[domkit] site=' + K.site + ' page=' + (K.page || '(未知)') + ' origin=' + location.origin + ' ref=' + (ref || '(空)'));
  };
  K.log();
})();
