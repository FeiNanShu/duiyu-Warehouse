/* ============================================================
 * duiyu DOMKit 模块索引
 * 每个模块自己判断"该不该在这一页生效"，索引里统一注册成 '*'
 * 新增模块 = 新建 modules/xxx.js + 在这里 register 一次
 * ============================================================ */
(function () {
  'use strict';
  var K = window.DOMKIT;
  if (!K) return;
  var PW = K.PW;                   // 父页面 window

  /* ============ 模块 1：顶部阅读进度条 ============ */
  K.register('*', function (K) {
    if (K.isSystemPage()) return;
    K.ready(function (D) {
      var content = D.querySelector('#page-content');
      if (!content || content.textContent.trim().length < 300) return;

      K.style([
        '#domkit-progress{position:fixed;top:0;left:0;height:3px;width:0;',
        'background:linear-gradient(90deg,#4691dc,#ade3ff);z-index:99999;',
        'transition:width .08s linear;pointer-events:none;',
        'box-shadow:0 0 6px rgba(70,145,220,.6);}'
      ].join(''), 'domkit-progress-style');

      var bar = D.createElement('div');
      bar.id = 'domkit-progress';
      D.body.appendChild(bar);

      var tick = false;
      function update() {
        var rect = content.getBoundingClientRect();
        var total = content.offsetHeight - PW.innerHeight;
        var scrolled = -rect.top;
        var pct = total > 0 ? Math.min(100, Math.max(0, (scrolled / total) * 100)) : 100;
        bar.style.width = pct + '%';
        tick = false;
      }
      PW.addEventListener('scroll', function () {
        if (!tick) { tick = true; PW.requestAnimationFrame(update); }
      }, { passive: true });
      PW.addEventListener('resize', update);
      update();
    });
  });

  /* ============ 模块 2：自动目录（h2/h3） ============ */
  K.register('*', function (K) {
    if (K.isSystemPage()) return;
    K.ready(function (D) {
      var content = D.querySelector('#page-content');
      if (!content) return;

      var heads = K.$$('#page-content h2, #page-content h3', D);
      if (heads.length < 3) return;
      if (D.getElementById('domkit-toc')) return;

      var seen = 0;
      heads.forEach(function (h) {
        if (!h.id) { h.id = 'dk-h-' + (++seen); }
      });

      K.style([
        '#domkit-toc{position:fixed;right:16px;top:96px;width:190px;max-height:60vh;overflow:auto;',
        'background:rgba(252,253,255,.94);border:1px solid rgba(25,20,16,.12);',
        'border-radius:6px;padding:10px 12px;z-index:9998;font-size:13px;',
        'box-shadow:0 4px 18px rgba(18,35,55,.12);backdrop-filter:blur(4px);}',
        '#domkit-toc h4{margin:0 0 8px;font-size:12px;letter-spacing:.08em;',
        'color:#4691dc;font-weight:700;text-transform:uppercase;}',
        '#domkit-toc a{display:block;padding:3px 0;color:#122337;text-decoration:none;',
        'line-height:1.5;border-left:2px solid transparent;padding-left:8px;}',
        '#domkit-toc a:hover{border-left-color:#4691dc;background:rgba(70,145,220,.08);}',
        '#domkit-toc a.h3{padding-left:20px;opacity:.75;font-size:12px;}',
        '#domkit-toc-toggle{position:fixed;right:16px;top:96px;z-index:9998;display:none;}',
        '@media(max-width:1024px){#domkit-toc{display:none;}}'
      ].join(''), 'domkit-toc-style');

      var toc = D.createElement('nav');
      toc.id = 'domkit-toc';
      var html = '<h4>目录</h4>';
      heads.forEach(function (h) {
        html += '<a href="#' + h.id + '" class="' + h.tagName.toLowerCase() + '">' +
                (h.textContent || '').trim() + '</a>';
      });
      toc.innerHTML = html;
      D.body.appendChild(toc);

      toc.addEventListener('click', function (e) {
        var a = e.target.closest('a');
        if (!a) return;
        e.preventDefault();
        var t = D.getElementById(a.getAttribute('href').slice(1));
        if (t) PW.scrollTo({ top: t.getBoundingClientRect().top + PW.scrollY - 80, behavior: 'smooth' });
      });
    });
  });

  /* ============ 模块 3：返回顶部 ============ */
  K.register('*', function (K) {
    K.ready(function (D) {
      if (D.getElementById('domkit-top')) return;
      K.style([
        '#domkit-top{position:fixed;left:16px;bottom:24px;width:40px;height:40px;',
        'border-radius:50%;border:1px solid rgba(25,20,16,.15);background:rgba(252,253,255,.94);',
        'color:#4691dc;font-size:18px;line-height:38px;text-align:center;cursor:pointer;',
        'opacity:0;pointer-events:none;transition:opacity .2s;z-index:9998;',
        'box-shadow:0 3px 12px rgba(18,35,55,.15);}'
      ].join(''), 'domkit-top-style');
      var btn = D.createElement('button');
      btn.id = 'domkit-top';
      btn.textContent = '↑';
      btn.title = '返回顶部';
      btn.addEventListener('click', function () { PW.scrollTo({ top: 0, behavior: 'smooth' }); });
      D.body.appendChild(btn);
      PW.addEventListener('scroll', function () {
        var on = PW.scrollY > 600;
        btn.style.opacity = on ? '1' : '0';
        btn.style.pointerEvents = on ? 'auto' : 'none';
      }, { passive: true });
    });
  });

  /* ============ 模块 4：一键复制整页源码（Wikidot 源文本，不是 DOM） ============
   * 用途：在沙盒里写完条目后，把整页 wikitext 原样搬去主站，不用手抄、不用另存。
   * 数据来源与「页面源代码」弹窗同一个接口（viewsource/ViewSourceModule），
   * 只把里面的 wikitext 摘出来放进剪贴板，完全不碰渲染后的 HTML。
   * 位置：右下角常驻按钮，滚动时始终可见，不依赖底部工具栏。
   * ============================================================ */
  K.register('*', function (K) {
    if (K.isSystemPage()) return;
    K.ready(function (D) {
      if (D.getElementById('domkit-copysrc')) return;

      K.style([
        '#domkit-copysrc{position:fixed;right:20px;bottom:24px;display:flex;align-items:center;gap:9px;',
        'padding:11px 18px;border:0;border-radius:999px;cursor:pointer;z-index:99998;',
        'background:#4691dc;color:#fff;font-size:13px;line-height:1;letter-spacing:.02em;',
        'box-shadow:0 6px 22px rgba(18,35,55,.3);transition:transform .15s,background .15s,box-shadow .15s;}',
        '#domkit-copysrc:hover{background:#3b83c8;transform:translateY(-1px);box-shadow:0 8px 26px rgba(18,35,55,.34);}',
        '#domkit-copysrc[data-state="busy"]{background:#93a9bd;cursor:progress;transform:none;}',
        '#domkit-copysrc .dk-ico{font-weight:700;opacity:.9;font-family:consolas,monospace;}',
        '@media(max-width:600px){#domkit-copysrc{right:12px;bottom:12px;padding:9px 13px;font-size:12px;}}'
      ].join(''), 'domkit-copysrc-style');

      var btn = D.createElement('button');
      btn.id = 'domkit-copysrc';
      btn.type = 'button';
      btn.title = '把本页的 Wikidot 源代码整页复制到剪贴板';
      btn.innerHTML = '<span class="dk-ico">&lt;/&gt;</span><span class="dk-txt">复制整页源码</span>';
      D.body.appendChild(btn);

      var txt = btn.querySelector('.dk-txt');
      var busy = false;

      btn.addEventListener('click', function () {
        if (busy) return;
        busy = true;
        btn.setAttribute('data-state', 'busy');
        txt.textContent = '读取中…';
        fetchSource(function (err, text) {
          busy = false;
          btn.removeAttribute('data-state');
          txt.textContent = '复制整页源码';
          if (err) { toast('复制失败：' + err, true); return; }
          if (!text) { toast('本页没有源码内容', true); return; }
          copyText(text, function (ok) {
            toast(ok ? '已复制整页源码 · ' + text.length + ' 字符' : '复制失败，请手动选择', !ok);
          });
        });
      });

      /* ---- 取源码 ---- */
      function fetchSource(cb) {
        var pid = getPageId();
        var tk = getToken();
        if (!pid) return cb('拿不到页面 ID');
        if (!tk) return cb('会话已失效，请刷新后重试');
        var xhr = new XMLHttpRequest();
        xhr.open('POST', '/ajax-module-connector.php', true);
        xhr.setRequestHeader('Content-Type', 'application/x-www-form-urlencoded');
        xhr.onload = function () {
          try {
            var j = JSON.parse(xhr.responseText);
            if (!j || j.status !== 'ok') return cb('接口返回 ' + (j ? j.status : '空'));
            var holder = D.createElement('div');
            holder.innerHTML = j.body;
            var ps = holder.querySelector('.page-source');
            if (!ps) return cb('未取到源码块');
            var tmp = D.createElement('textarea');
            tmp.innerHTML = ps.innerHTML.replace(/<br\s*\/?>/gi, '\n') + '\n';
            cb(null, tmp.value);
          } catch (er) { cb('解析失败'); }
        };
        xhr.onerror = function () { cb('网络错误'); };
        xhr.send('callbackIndex=0&moduleName=' + encodeURIComponent('viewsource/ViewSourceModule') +
                 '&page_id=' + pid + '&wikidot_token7=' + encodeURIComponent(tk));
      }

      function getPageId() {
        try {
          if (PW.WIKIREQUEST && PW.WIKIREQUEST.info && PW.WIKIREQUEST.info.pageId) return PW.WIKIREQUEST.info.pageId;
        } catch (e) {}
        var scr = D.head.getElementsByTagName('script');
        for (var i = 0; i < scr.length; i++) {
          var m = (scr[i].textContent || '').match(/pageId\s*=\s*(\d+)/);
          if (m) return m[1];
        }
        return null;
      }

      function getToken() {
        try {
          if (PW.WIKIREQUEST && PW.WIKIREQUEST.info && PW.WIKIREQUEST.info.wikidotToken7) return PW.WIKIREQUEST.info.wikidotToken7;
        } catch (e) {}
        var m = (D.cookie || '').match(/(?:^|;\s*)wikidot_token7=([^;]+)/);
        return m ? m[1] : null;
      }

      /* ---- 剪贴板 ---- */
      function copyText(text, cb) {
        var nav = PW.navigator;
        if (nav && nav.clipboard && nav.clipboard.writeText) {
          nav.clipboard.writeText(text).then(function () { cb(true); }, function () { cb(legacyCopy(text)); });
        } else {
          cb(legacyCopy(text));
        }
      }

      function legacyCopy(text) {
        try {
          var ta = D.createElement('textarea');
          ta.value = text;
          ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
          D.body.appendChild(ta);
          ta.focus();
          ta.select();
          var ok = D.execCommand ? D.execCommand('copy') : false;
          D.body.removeChild(ta);
          return ok;
        } catch (e) { return false; }
      }

      /* ---- 提示 ---- */
      function toast(msg, bad) {
        var old = D.getElementById('domkit-toast');
        if (old) old.remove();
        var el = D.createElement('div');
        el.id = 'domkit-toast';
        el.textContent = msg;
        el.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:32px;z-index:99999;' +
          'padding:8px 16px;border-radius:6px;font-size:13px;line-height:1.5;color:#fff;' +
          'box-shadow:0 4px 18px rgba(18,35,55,.24);background:' + (bad ? '#c0392b' : '#4691dc') + ';';
        D.body.appendChild(el);
        setTimeout(function () { if (el.parentNode) el.remove(); }, 1900);
      }
    });
  });
})();
