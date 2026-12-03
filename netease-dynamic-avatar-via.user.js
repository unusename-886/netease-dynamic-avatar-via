// ==UserScript==
// @name         网易云动态头像 · Via 手机版
// @namespace    netease-dynamic-avatar-via
// @version      1.2
// @description  手机 Via 浏览器一键设置网易云动态头像（动画 WebP）。跳过 /upload/img/op 的静态重编码，直传 NOS 后用原始 docId 设头像并验证帧数。
// @author       AUSA
// @license      MIT
// @match        *://music.163.com/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

/*
 * 原理：网页版「更换头像」必定调 /upload/img/op 做服务端裁切，动图会被重编码成单帧 JPEG。
 *       绕开它：原始 WebP 字节直传 NOS，再用原始 docId 调 /api/user/avatar/upload/v1。
 * 依赖未公开接口，网易云改版即可能失效。
 */
(function () {
  'use strict';

  // 风控 key，改版后可能轮换。失效时去 s3.music.126.net/web/s/pt_profile_update.js 搜 WM.getToken("
  var RISK_KEY = 'bd5d2f973ef74cd2a61325a412ae54d9';
  var GREEN = '#1a9e5c', RED = '#c20c0c';

  // ---------- 顶部状态条：绿色=正常，红色=失败 ----------
  var D = document, W = window;
  try {
    if (window.top && window.top.document.body) { D = window.top.document; W = window.top; }
  } catch (e) { /* 跨域 iframe，留在当前文档 */ }

  var diag = D.getElementById('nda-diag') || D.createElement('div');
  if (!diag.id) {
    diag.id = 'nda-diag';
    diag.style.cssText =
      'position:fixed;top:0;left:0;right:0;z-index:2147483647;color:#fff;text-align:center;' +
      'padding:9px 44px;font:13px/1.5 -apple-system,sans-serif;background:' + GREEN + ';' +
      'box-shadow:0 2px 8px rgba(0,0,0,.28);white-space:nowrap;overflow:hidden;' +
      'text-overflow:ellipsis;';
    diag.innerHTML = '<span id="nda-msg"></span>' +
      '<b id="nda-x" style="position:absolute;top:0;right:0;width:44px;line-height:36px;' +
      'font-size:20px;font-weight:400;opacity:.7">×</b>';
    diag.querySelector('#nda-x').onclick = function () { diag.style.display = 'none'; };
    (D.body || D.documentElement).appendChild(diag);
  }

  function bar(text, isError) {
    diag.style.display = 'block';
    diag.style.background = isError ? RED : GREEN;
    diag.querySelector('#nda-msg').textContent = text;
  }

  bar('动态头像 v1.2 · 已加载');

  // ---------- 页面 UI ----------
  function injectUI() {
    if (!D.body) return setTimeout(injectUI, 300);
    if (D.getElementById('nda-btn')) return bar('动态头像 v1.2 · 已就绪');

    // 浮层日志，手机上没有 Console 可用
    var panel = D.createElement('div');
    panel.style.cssText =
      'position:fixed;left:8px;right:8px;bottom:66px;max-height:44vh;overflow:auto;display:none;' +
      'background:rgba(18,20,26,.95);color:#e6e9ef;z-index:2147483646;border-radius:12px;' +
      'font:12px/1.65 monospace;padding:10px 12px;white-space:pre-wrap;word-break:break-all;';

    function log(msg) {
      panel.style.display = 'block';
      panel.appendChild(D.createElement('div')).textContent = msg;
      panel.scrollTop = panel.scrollHeight;
    }

    function fail(msg) {
      bar('动态头像 v1.2 · ' + msg, true);
      log('[失败] ' + msg);
    }

    var btn = D.createElement('div');
    btn.id = 'nda-btn';
    btn.textContent = '设动态头像';
    btn.style.cssText =
      'position:fixed;right:12px;bottom:14px;z-index:2147483646;background:#c20c0c;color:#fff;' +
      'padding:11px 18px;border-radius:24px;font:14px/1.4 -apple-system,sans-serif;' +
      'box-shadow:0 4px 14px rgba(0,0,0,.4);';

    // 文件选择必须在点击的同步调用栈里触发
    function pickFile(cb) {
      var input = D.createElement('input');
      input.type = 'file';
      input.accept = 'image/webp,image/gif,image/*';
      input.style.cssText = 'position:fixed;left:-9999px;top:-9999px;';
      input.onchange = function () {
        var file = input.files && input.files[0];
        if (input.parentNode) input.parentNode.removeChild(input);
        cb(file);
      };
      D.body.appendChild(input);
      input.click();
    }

    btn.onclick = function () {
      panel.innerHTML = '';
      bar('动态头像 v1.2 · 已加载');
      log('请选择一个动画 WebP（<5MB，1:1，多帧）');
      pickFile(run);
    };

    D.body.appendChild(btn);
    D.body.appendChild(panel);

    // ---------- 主流程 ----------
    async function run(file) {
      if (!file) return log('没有选文件，已退出');

      log('选中：' + file.name + '  ' + (file.size / 1024).toFixed(1) + ' KB  ' + (file.type || '(无 type)'));
      if (file.size > 5 * 1024 * 1024) return fail('文件超过 5MB 硬限制，先压缩再试');

      // 音乐站是 iframe 套壳，优先用 iframe 内部 window 发请求
      var frame = D.querySelector('#g_iframe');
      var RW = (frame && frame.contentWindow) || W;

      try {
        // 1. 申请 NOS 上传凭证
        bar('动态头像 v1.2 · 正在申请上传凭证…');
        var q = new RW.URLSearchParams({
          filename: 'a.jpg', ext: 'jpg', type: 'image', bucket: 'yyimgs',
          local: 'false', nos_product: '0',
          return_body: JSON.stringify({ code: 200, size: '$(ObjectSize)' })
        });
        var alloc = await (await RW.fetch('/api/nos/token/alloc', {
          method: 'POST', credentials: 'include',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: q.toString()
        })).json();
        if (!alloc || alloc.code !== 200 || !alloc.result) {
          return fail('取凭证失败，请确认已登录网页版且为桌面布局');
        }
        var bucket = alloc.result.bucket || 'yyimgs';
        var objectKey = alloc.result.objectKey;
        var docId = alloc.result.docId;
        log('凭证 OK  docId=' + docId);

        // 2. 原始字节直传 NOS —— 不走 op 裁切，动画帧才保得住
        bar('动态头像 v1.2 · 正在上传图片…');
        var host = 'https://nosup-hz1.127.net';
        try {
          var lbs = await (await RW.fetch(
            'https://wanproxy.127.net/lbs?version=1.0&bucketname=' + bucket)).json();
          if (lbs && lbs.upload && lbs.upload[0]) host = lbs.upload[0];
        } catch (e) { log('LBS 取节点失败，用默认节点'); }
        if (!/^https?:/.test(host)) host = 'https://' + host;

        var up = await RW.fetch(
          host + '/' + bucket + '/' + objectKey + '?offset=0&complete=true&version=1.0', {
            method: 'POST',
            headers: { 'x-nos-token': alloc.result.token, 'Content-Type': file.type || 'image/webp' },
            body: file
          });
        log('NOS 上传状态 ' + up.status);
        if (up.status !== 200) return fail('图片上传失败，状态 ' + up.status);

        // 3. 用原始 docId 设头像
        bar('动态头像 v1.2 · 正在设置头像…');
        var checkToken = await new Promise(function (resolve) {
          var wm = RW.WM;
          if (!wm || !wm.getToken) return resolve('');
          wm.getToken(RISK_KEY, resolve);
        });
        if (!checkToken) return fail('拿不到 checkToken，风控 key 已轮换');

        var res = await (await RW.fetch('/api/user/avatar/upload/v1', {
          method: 'POST', credentials: 'include',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new RW.URLSearchParams({ imgid: docId, checkToken: checkToken }).toString()
        })).json();
        log('设头像结果 ' + JSON.stringify(res));
        if (!res || res.code !== 200) return fail('设头像失败：' + (res && res.message || '无响应'));

        // 4. 回读字节验帧数：code 200 不代表动图还在
        bar('动态头像 v1.2 · 正在验证动画帧…');
        var buf = await (await RW.fetch(res.url, { cache: 'no-store' })).arrayBuffer();
        var bytes = new Uint8Array(buf);
        var magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
        var frames = 0;
        if (magic === 'RIFF') {
          var dv = new DataView(buf), i = 12;
          while (i + 8 <= buf.byteLength) {
            var id = String.fromCharCode(bytes[i], bytes[i + 1], bytes[i + 2], bytes[i + 3]);
            var size = dv.getUint32(i + 4, true);
            if (id === 'ANMF') frames++;
            i += 8 + size + (size & 1);
          }
        }
        log('魔数=' + magic + '  帧数=' + frames + '  体积=' + buf.byteLength);
        if (frames < 2) return fail('回读不是动画（帧数=' + frames + '），检查源文件是否多帧');

        bar('动态头像 v1.2 · 成功，' + frames + ' 帧');
        log('完成。杀掉网易云 App 重进查看（URL 后缀 .jpg 但内容是 WebP，正常）');
      } catch (err) {
        fail('执行异常：' + (err && err.message || err));
      }
    }
  }

  injectUI();
})();
