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
})();
