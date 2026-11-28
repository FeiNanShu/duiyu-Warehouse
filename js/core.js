/* ============================================================
 * duiyu DOMKit — 同源 html 块 → 父页面 DOM 控制器
 * 由 [[html]] 块加载，运行在 /页面名/html/<hash> 这个同源 iframe 内
 * 关键：无 sandbox + 同源 ⇒ window.parent.document 可直接读写
 * ============================================================ */
(function () {
  'use strict';

  var PW = window.parent;
  var P = null;                    // 父页面 document，等 ready 后再取
  var K = window.DOMKIT = window.DOMKIT || {};
  K.PW = PW;                       // 模块里用 K.PW 拿父 window，别用 window.parent（模块跑在独立作用域）
  K.version = (window.__DOMKIT_VER__ || 'dev');
  K.modules = K.modules || [];

  /* ---------- 基础选择器（默认作用在父页面） ---------- */
  K.doc = function () { return P || (P = PW.document); };
  K.$ = function (sel, root) { return (root || K.doc()).querySelector(sel); };
  K.$$ = function (sel, root) { return Array.prototype.slice.call((root || K.doc()).querySelectorAll(sel)); };

  /* ---------- 父页面加载完成 ---------- */
  K.ready = function (fn) {
    var D = K.doc();
    if (D.readyState === 'loading') {
      D.addEventListener('DOMContentLoaded', function () { fn(D); }, { once: true });
    } else {
      fn(D);
    }
  };

  /* ---------- 往父页面注入样式 ---------- */
  K.css = function (url) {
    var D = K.doc();
    if (!url || D.querySelector('link[data-domkit-src="' + url + '"]')) return;
    var l = D.createElement('link');
    l.rel = 'stylesheet';
    l.href = url;
    l.setAttribute('data-domkit-src', url);
    D.head.appendChild(l);
  };

  K.style = function (text, id) {
    var D = K.doc();
    id = id || 'domkit-inline';
    var old = D.getElementById(id);
    if (old) old.remove();
    var s = D.createElement('style');
    s.id = id;
    s.textContent = text;
    D.head.appendChild(s);
  };

  /* ---------- 当前页面名（用于按页启用模块） ---------- */
  K.pageName = function () {
    var path = PW.location.pathname;
    if (path === '/' || path === '') return 'start';
    var m = path.match(/^\/([^\/?\#]+)/);
    return m ? decodeURIComponent(m[1]).replace(/\/$/, '') : 'start';
    // 分类页 /category/、标签页 /system:page-tags/ 等会原样返回，方便模块自己判断
  };

  K.isSystemPage = function () {
    var n = K.pageName();
    return /^(category|system:|nav:|forum|search|admin|account|_)/i.test(n);
  };

  /* ---------- 等某个父页面元素出现 ---------- */
  K.waitFor = function (sel, cb, timeout) {
    var D = K.doc();
    var hit = D.querySelector(sel);
    if (hit) return cb(hit);
    var done = false;
    var mo = new MutationObserver(function () {
      var el = D.querySelector(sel);
      if (el && !done) { done = true; mo.disconnect(); cb(el); }
    });
    mo.observe(D.documentElement, { childList: true, subtree: true });
    if (timeout) setTimeout(function () { if (!done) { done = true; mo.disconnect(); } }, timeout);
  };

  /* ---------- 模块注册 ---------- */
  K.register = function (pattern, fn) {
    K.modules.push({ pattern: pattern, fn: fn });
  };

  function match(pattern, name) {
    if (pattern instanceof RegExp) return pattern.test(name);
    if (typeof pattern === 'function') return pattern(name);
    return pattern === name || pattern === '*';
  }

  /* ---------- 启动 ---------- */
  K.run = function () {
    var name = K.pageName();
    var log = [];
    K.modules.forEach(function (m) {
      if (!match(m.pattern, name)) return;
      try { m.fn(K, name); log.push('ok'); }
      catch (e) { log.push('fail:' + e.message); console.warn('[domkit] module error on ' + name, e); }
    });
    K.ready(function (D) {
      D.documentElement.setAttribute('data-domkit', 'ready');
      D.documentElement.setAttribute('data-domkit-page', name);
    });
    if (window.console && console.info) console.info('[domkit] page=' + name + ' modules=' + K.modules.length);
  };

  /* ---------- 调试入口：控制台里敲 DOMKIT 即可 ---------- */
  window.DOMKIT = K;
})();
