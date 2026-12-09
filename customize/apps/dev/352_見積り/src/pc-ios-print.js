(function () {
  'use strict';

  var busy = false;

  function isIpad() {
    var ua = navigator.userAgent || '';
    if (/iPad|iPhone|iPod/.test(ua)) return true;
    return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  }

  function pdfName() {
    var name = '御見積書';
    try {
      var app = kintone.app.record.get();
      var value = app && app.record && app.record['見積り名'] && app.record['見積り名'].value;
      if (value) name = String(value).trim();
    } catch (e) { /* 印刷画面で get できない場合は固定名 */ }
    name = name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/[. ]+$/g, '').trim() || '御見積書';
    return /\.pdf$/i.test(name) ? name : name + '.pdf';
  }

  function jpegBytes(canvas) {
    var url = canvas.toDataURL('image/jpeg', 0.85);
    var comma = url.indexOf(',');
    var binary = atob(comma >= 0 ? url.slice(comma + 1) : '');
    var bytes = new Uint8Array(binary.length);
    var i;
    for (i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  function sliceToA4(canvas) {
    var pageH = Math.round(canvas.width * 297 / 210);
    if (!pageH) return [canvas];
    if (Math.abs(canvas.height - pageH) <= 4) return [canvas];
    if (canvas.height < pageH) {
      var fitted = document.createElement('canvas');
      fitted.width = canvas.width;
      fitted.height = pageH;
      var fitCtx = fitted.getContext('2d');
      fitCtx.fillStyle = '#ffffff';
      fitCtx.fillRect(0, 0, fitted.width, fitted.height);
      fitCtx.drawImage(canvas, 0, 0);
      return [fitted];
    }
    var pages = [];
    var y = 0;
    while (y < canvas.height) {
      var h = Math.min(pageH, canvas.height - y);
      var piece = document.createElement('canvas');
      piece.width = canvas.width;
      piece.height = pageH;
      var ctx = piece.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, piece.width, piece.height);
      ctx.drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
      pages.push(piece);
      y += pageH;
    }
    return pages;
  }

  function pdfFromJpegs(pages) {
    var enc = new TextEncoder();
    var pageW = 595.28;
    var pageH = 841.89;
    var next = 3;
    var kids = [];
    var records = [];
    function add(id, chunks) {
      records.push({ id: id, chunks: chunks });
    }
    pages.forEach(function (page, i) {
      var pageId = next++;
      var contentId = next++;
      var imageId = next++;
      kids.push(pageId + ' 0 R');
      var content = 'q ' + pageW.toFixed(2) + ' 0 0 ' + pageH.toFixed(2) + ' 0 0 cm /Im' + i + ' Do Q\n';
      var contentBytes = enc.encode(content);
      add(contentId, [
        enc.encode('<</Length ' + contentBytes.length + '>>\nstream\n'),
        contentBytes,
        enc.encode('endstream\n')
      ]);
      add(imageId, [
        enc.encode('<</Type /XObject /Subtype /Image /Width ' + page.w + ' /Height ' + page.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + page.bytes.length + '>>\nstream\n'),
        page.bytes,
        enc.encode('\nendstream\n')
      ]);
      add(pageId, [enc.encode('<</Type /Page /Parent 2 0 R /MediaBox [0 0 ' + pageW.toFixed(2) + ' ' + pageH.toFixed(2) + '] /Contents ' + contentId + ' 0 R /Resources <</ProcSet [/PDF /ImageC] /XObject <</Im' + i + ' ' + imageId + ' 0 R>>>>>>\n')]);
    });
    add(1, [enc.encode('<</Type /Catalog /Pages 2 0 R>>\n')]);
    add(2, [enc.encode('<</Type /Pages /Count ' + pages.length + ' /Kids [' + kids.join(' ') + ']>>\n')]);
    records.sort(function (a, b) { return a.id - b.id; });
    var blobs = [enc.encode('%PDF-1.3\n%\xFF\xFF\xFF\xFF\n')];
    var cursor = blobs[0].length;
    var xrefPos = [];
    records.forEach(function (item) {
      xrefPos[item.id] = cursor;
      var head = enc.encode(item.id + ' 0 obj\n');
      var tail = enc.encode('endobj\n');
      blobs.push(head);
      cursor += head.length;
      item.chunks.forEach(function (chunk) {
        blobs.push(chunk);
        cursor += chunk.length;
      });
      blobs.push(tail);
      cursor += tail.length;
    });
    var xrefAt = cursor;
    var xref = 'xref\n0 ' + (records.length + 1) + '\n0000000000 65535 f \n';
    var id;
    for (id = 1; id <= records.length; id += 1) {
      xref += ('0000000000' + String(xrefPos[id])).slice(-10) + ' 00000 n \n';
    }
    xref += 'trailer\n<</Size ' + (records.length + 1) + ' /Root 1 0 R>>\nstartxref\n' + xrefAt + '\n%%EOF';
    blobs.push(enc.encode(xref));
    var total = 0;
    blobs.forEach(function (chunk) { total += chunk.length; });
    var out = new Uint8Array(total);
    var pos = 0;
    blobs.forEach(function (chunk) {
      out.set(chunk, pos);
      pos += chunk.length;
    });
    return new Blob([out], { type: 'application/pdf' });
  }

  function paintColor(color) {
    if (!color || color === 'transparent' || color === 'rgba(0, 0, 0, 0)') return '';
    return color;
  }

  function inkColor(color) {
    var paint = paintColor(color);
    if (!paint) return '#111111';
    var rgb = String(paint).match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/);
    if (rgb && Number(rgb[1]) > 210 && Number(rgb[2]) > 210 && Number(rgb[3]) > 210) return '#111111';
    return paint;
  }

  function skipPaint(el) {
    if (!el || el.nodeType !== 1) return true;
    if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE' || el.tagName === 'BUTTON') return true;
    if (el.classList && el.classList.contains('k205-seal-toggle-btn')) return true;
    var style = window.getComputedStyle(el);
    return style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0;
  }

  function canvasFont(style, scale) {
    var size = Math.max(8, (parseFloat(style.fontSize) || 13) * scale);
    return [(style.fontWeight || '400'), size + 'px', 'sans-serif'].join(' ');
  }

  function textWidthOf(ctx, text, letter) {
    if (!letter) return ctx.measureText(text).width;
    var width = 0;
    var i;
    for (i = 0; i < text.length; i += 1) width += ctx.measureText(text.charAt(i)).width + letter;
    return width - letter;
  }

  function fillSpaced(ctx, text, x, y, letter) {
    if (!letter) {
      ctx.fillText(text, x, y);
      return;
    }
    var cursor = x;
    var i;
    for (i = 0; i < text.length; i += 1) {
      var ch = text.charAt(i);
      ctx.fillText(ch, cursor, y);
      cursor += ctx.measureText(ch).width + letter;
    }
  }

  function drawBorders(ctx, rect, style, origin, scale) {
    var sides = [
      { w: parseFloat(style.borderTopWidth) || 0, c: style.borderTopColor, s: style.borderTopStyle, edge: 'top' },
      { w: parseFloat(style.borderRightWidth) || 0, c: style.borderRightColor, s: style.borderRightStyle, edge: 'right' },
      { w: parseFloat(style.borderBottomWidth) || 0, c: style.borderBottomColor, s: style.borderBottomStyle, edge: 'bottom' },
      { w: parseFloat(style.borderLeftWidth) || 0, c: style.borderLeftColor, s: style.borderLeftStyle, edge: 'left' }
    ];
    sides.forEach(function (side) {
      if (!(side.w > 0) || side.s === 'none' || side.s === 'hidden' || !paintColor(side.c)) return;
      ctx.save();
      ctx.strokeStyle = side.c;
      ctx.lineWidth = Math.max(1, side.w * scale);
      ctx.beginPath();
      var x = (rect.left - origin.x) * scale;
      var y = (rect.top - origin.y) * scale;
      var rw = rect.width * scale;
      var rh = rect.height * scale;
      if (side.edge === 'top') {
        ctx.moveTo(x, y + ctx.lineWidth / 2);
        ctx.lineTo(x + rw, y + ctx.lineWidth / 2);
      } else if (side.edge === 'bottom') {
        ctx.moveTo(x, y + rh - ctx.lineWidth / 2);
        ctx.lineTo(x + rw, y + rh - ctx.lineWidth / 2);
      } else if (side.edge === 'left') {
        ctx.moveTo(x + ctx.lineWidth / 2, y);
        ctx.lineTo(x + ctx.lineWidth / 2, y + rh);
      } else {
        ctx.moveTo(x + rw - ctx.lineWidth / 2, y);
        ctx.lineTo(x + rw - ctx.lineWidth / 2, y + rh);
      }
      ctx.stroke();
      ctx.restore();
    });
  }

  function imageIsSafe(img) {
    if (!img || !img.complete || !img.naturalWidth) return false;
    try {
      var probe = document.createElement('canvas');
      probe.width = 1;
      probe.height = 1;
      probe.getContext('2d').drawImage(img, 0, 0, 1, 1);
      probe.getContext('2d').getImageData(0, 0, 1, 1);
      return true;
    } catch (e) {
      return false;
    }
  }

  function drawFittedImage(ctx, img, rect, origin, scale) {
    var nw = img.naturalWidth;
    var nh = img.naturalHeight;
    if (!nw || !nh) return;
    var fit = Math.min(rect.width / nw, rect.height / nh);
    var w = nw * fit;
    var h = nh * fit;
    var x = rect.left + (rect.width - w) / 2;
    var y = rect.top + (rect.height - h) / 2;
    ctx.drawImage(img, (x - origin.x) * scale, (y - origin.y) * scale, w * scale, h * scale);
  }

  function drawTextNode(ctx, node, origin, scale) {
    var raw = node.nodeValue || '';
    if (!raw.replace(/\s/g, '')) return;
    var parent = node.parentElement;
    if (!parent || skipPaint(parent)) return;
    var style = window.getComputedStyle(parent);
    ctx.save();
    ctx.font = canvasFont(style, scale);
    ctx.fillStyle = inkColor(style.color);
    ctx.textBaseline = 'top';
    var range = document.createRange();
    range.selectNodeContents(node);
    var rects = range.getClientRects();
    if (rects.length > 1) {
      var i;
      for (i = 0; i < raw.length; i += 1) {
        var ch = raw.charAt(i);
        if (!ch.replace(/\s/g, '')) continue;
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        var glyph = range.getBoundingClientRect();
        if (!glyph.width && !glyph.height) continue;
        ctx.fillText(ch, (glyph.left - origin.x) * scale, (glyph.top - origin.y) * scale);
      }
    } else if (rects.length === 1) {
      var letter = style.letterSpacing === 'normal' ? 0 : (parseFloat(style.letterSpacing) || 0) * scale;
      fillSpaced(ctx, raw.replace(/\s+/g, ' ').trim(), (rects[0].left - origin.x) * scale, (rects[0].top - origin.y) * scale, letter);
    } else {
      var box = parent.getBoundingClientRect();
      if (box.width > 1 && box.height > 1) {
        fillSpaced(ctx, raw.replace(/\s+/g, ' ').trim(), (box.left - origin.x) * scale + 1, (box.top - origin.y) * scale + 1, 0);
      }
    }
    ctx.restore();
  }

  function drawControlText(ctx, el, origin, scale) {
    var type = (el.type || '').toLowerCase();
    if (type === 'radio' || type === 'checkbox' || type === 'file' || type === 'hidden') return;
    var text = '';
    if (el.tagName === 'SELECT') {
      var opt = el.options && el.selectedIndex >= 0 ? el.options[el.selectedIndex] : null;
      text = opt ? (opt.textContent || '') : '';
    } else {
      text = el.value || '';
    }
    if (!String(text).replace(/\s/g, '')) return;
    var style = window.getComputedStyle(el);
    var rect = el.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect((rect.left - origin.x) * scale, (rect.top - origin.y) * scale, rect.width * scale, rect.height * scale);
    ctx.clip();
    ctx.font = canvasFont(style, scale);
    ctx.fillStyle = inkColor(style.color);
    ctx.textBaseline = 'middle';
    ctx.fillText(String(text), (rect.left - origin.x) * scale + 2, (rect.top - origin.y + rect.height / 2) * scale);
    ctx.restore();
  }

  function drawPainted(ctx, el, origin, scale, images) {
    if (skipPaint(el)) return;
    var style = window.getComputedStyle(el);
    var rect = el.getBoundingClientRect();
    var hasBox = rect.width >= 0.5 || rect.height >= 0.5;
    if (!hasBox) {
      var kidsOnly = el.childNodes;
      var n;
      for (n = 0; n < kidsOnly.length; n += 1) {
        if (kidsOnly[n].nodeType === 1) drawPainted(ctx, kidsOnly[n], origin, scale, images);
      }
      return;
    }
    var bg = paintColor(style.backgroundColor);
    if (bg && bg !== 'rgb(255, 255, 255)' && bg !== '#ffffff') {
      ctx.fillStyle = bg;
      ctx.fillRect((rect.left - origin.x) * scale, (rect.top - origin.y) * scale, rect.width * scale, rect.height * scale);
    }
    if (images[el.__k352Img] ) drawFittedImage(ctx, images[el.__k352Img], rect, origin, scale);
    if (el.tagName === 'IMG' && imageIsSafe(el)) drawFittedImage(ctx, el, rect, origin, scale);
    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') {
      drawControlText(ctx, el, origin, scale);
      drawBorders(ctx, rect, style, origin, scale);
      return;
    }
    var kids = el.childNodes;
    var i;
    for (i = 0; i < kids.length; i += 1) {
      if (kids[i].nodeType === 3) drawTextNode(ctx, kids[i], origin, scale);
      else if (kids[i].nodeType === 1) drawPainted(ctx, kids[i], origin, scale, images);
    }
    drawBorders(ctx, rect, style, origin, scale);
  }

  function loadPaintImages(root) {
    var nodes = [root].concat(Array.prototype.slice.call(root.querySelectorAll('*')));
    var images = {};
    var jobs = [];
    var seq = 0;
    nodes.forEach(function (el) {
      var bg = '';
      try { bg = window.getComputedStyle(el).backgroundImage || ''; } catch (e) { bg = ''; }
      var match = /url\((['"]?)(.*?)\1\)/.exec(bg);
      if (!match || !match[2]) return;
      var src = match[2];
      if (src.indexOf('data:') !== 0 && src.indexOf(location.origin) !== 0) return;
      var id = 'i' + (seq += 1);
      el.__k352Img = id;
      jobs.push(new Promise(function (resolve) {
        var img = new Image();
        img.onload = function () {
          if (imageIsSafe(img)) images[id] = img;
          resolve();
        };
        img.onerror = function () { resolve(); };
        img.src = src;
      }));
    });
    return Promise.all(jobs).then(function () { return images; });
  }

  function unionBounds(root) {
    var rect = root.getBoundingClientRect();
    var left = rect.left;
    var top = rect.top;
    var right = rect.right;
    var bottom = rect.bottom;
    var list = root.querySelectorAll('*');
    var i;
    for (i = 0; i < list.length; i += 1) {
      if (skipPaint(list[i])) continue;
      var item = list[i].getBoundingClientRect();
      if (item.width < 0.5 && item.height < 0.5) continue;
      if (item.left < left) left = item.left;
      if (item.top < top) top = item.top;
      if (item.right > right) right = item.right;
      if (item.bottom > bottom) bottom = item.bottom;
    }
    return { x: left, y: top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
  }

  function paintLive(root) {
    return loadPaintImages(root).then(function (images) {
      var bounds = unionBounds(root);
      var width = Math.max(1, Math.round(bounds.width || root.offsetWidth || root.scrollWidth || 794));
      var height = Math.max(1, Math.round(bounds.height || root.offsetHeight || root.scrollHeight || 1123));
      var scale = 2;
      while (scale > 0.5 && (width * scale > 1400 || height * scale > 3600)) scale /= 2;
      var canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      drawPainted(ctx, root, { x: bounds.x, y: bounds.y }, scale, images);
      return canvas;
    });
  }

  function openPdf(blob, filename) {
    var file = new File([blob], filename, { type: 'application/pdf' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      return navigator.share({ files: [file], title: filename }).catch(function (err) {
        if (err && err.name === 'AbortError') return;
        window.open(URL.createObjectURL(blob), '_blank');
      });
    }
    window.open(URL.createObjectURL(blob), '_blank');
    return Promise.resolve();
  }

  function canvasHasInk(canvas) {
    try {
      var ctx = canvas.getContext('2d');
      var bands = [0, Math.floor(canvas.height * 0.35), Math.floor(canvas.height * 0.7)];
      var b;
      for (b = 0; b < bands.length; b += 1) {
        var y = Math.min(bands[b], Math.max(0, canvas.height - 1));
        var h = Math.min(80, canvas.height - y);
        if (h < 1) continue;
        var data = ctx.getImageData(0, y, Math.min(canvas.width, 360), h).data;
        var i;
        for (i = 0; i < data.length; i += 16) {
          if (data[i] < 245 || data[i + 1] < 245 || data[i + 2] < 245) return true;
        }
      }
      return false;
    } catch (e) {
      return true;
    }
  }

  function canvasFromText(text) {
    var width = 900;
    var probe = document.createElement('canvas').getContext('2d');
    probe.font = '18px sans-serif';
    var maxW = width - 64;
    var lines = [];
    String(text || '').split('\n').forEach(function (line) {
      var chunk = '';
      var i;
      if (!line) {
        lines.push('');
        return;
      }
      for (i = 0; i < line.length; i += 1) {
        var next = chunk + line.charAt(i);
        if (chunk && probe.measureText(next).width > maxW) {
          lines.push(chunk);
          chunk = line.charAt(i);
        } else {
          chunk = next;
        }
      }
      lines.push(chunk);
    });
    var canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = Math.max(1200, lines.length * 26 + 80);
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#111111';
    ctx.font = '18px sans-serif';
    ctx.textBaseline = 'top';
    lines.forEach(function (line, index) {
      ctx.fillText(line, 32, 32 + index * 26);
    });
    return canvas;
  }

  function printRoot() {
    var record = document.getElementById('record-gaia');
    if (record && (record.innerText || '').replace(/\s/g, '').length > 40) return record;
    var best = record || document.body;
    var bestLen = Infinity;
    var nodes = document.querySelectorAll('div, table');
    var i;
    for (i = 0; i < nodes.length; i += 1) {
      var text = nodes[i].innerText || '';
      if (text.indexOf('御見積') === -1 || text.length < 200) continue;
      if (text.length < bestLen) {
        best = nodes[i];
        bestLen = text.length;
      }
    }
    return best;
  }

  function trimCanvas(canvas) {
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;
    var data;
    try {
      data = ctx.getImageData(0, 0, w, h).data;
    } catch (e) {
      return canvas;
    }
    var minX = w;
    var minY = h;
    var maxX = 0;
    var maxY = 0;
    var step = 3;
    var y;
    var x;
    for (y = 0; y < h; y += step) {
      for (x = 0; x < w; x += step) {
        var i = (y * w + x) * 4;
        if (data[i] < 248 || data[i + 1] < 248 || data[i + 2] < 248) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX <= minX || maxY <= minY) return canvas;
    var pad = 12;
    minX = Math.max(0, minX - pad);
    minY = Math.max(0, minY - pad);
    maxX = Math.min(w - 1, maxX + pad);
    maxY = Math.min(h - 1, maxY + pad);
    var cw = maxX - minX + 1;
    var ch = maxY - minY + 1;
    if (cw > w - 4 && ch > h - 4) return canvas;
    var out = document.createElement('canvas');
    out.width = cw;
    out.height = ch;
    out.getContext('2d').drawImage(canvas, minX, minY, cw, ch, 0, 0, cw, ch);
    return out;
  }

  function blobFitted(canvas) {
    var pageW = 595.28;
    var pageH = 841.89;
    var margin = 16;
    var maxW = pageW - margin * 2;
    var maxH = pageH - margin * 2;
    var scale = Math.min(maxW / canvas.width, maxH / canvas.height);
    var drawW = canvas.width * scale;
    var drawH = canvas.height * scale;
    var x = (pageW - drawW) / 2;
    var y = pageH - margin - drawH;
    var bytes = jpegBytes(canvas);
    var lib = window.PDFLib;
    if (!lib || !lib.PDFDocument) {
      return Promise.resolve(pdfFromJpegs([{ bytes: bytes, w: canvas.width, h: canvas.height }]));
    }
    return lib.PDFDocument.create().then(function (pdf) {
      return pdf.embedJpg(bytes).then(function (image) {
        var sheet = pdf.addPage([pageW, pageH]);
        sheet.drawImage(image, { x: x, y: y, width: drawW, height: drawH });
        return pdf.save();
      });
    }).then(function (out) {
      return new Blob([out], { type: 'application/pdf' });
    });
  }

  function fillCloneFields(root) {
    if (!root || !root.querySelectorAll) return;
    var doc = root.ownerDocument || document;
    root.querySelectorAll('textarea, input, select').forEach(function (el) {
      var type = (el.type || '').toLowerCase();
      if (type === 'radio' || type === 'checkbox' || type === 'file' || type === 'hidden') return;
      var text = el.tagName === 'SELECT'
        ? ((el.options && el.selectedIndex >= 0 && el.options[el.selectedIndex]) ? el.options[el.selectedIndex].textContent : '')
        : (el.value || el.getAttribute('value') || '');
      var span = doc.createElement(el.tagName === 'TEXTAREA' ? 'div' : 'span');
      span.textContent = text;
      span.setAttribute('style', 'white-space:pre-wrap;color:#111;font:inherit;');
      if (el.parentNode) el.parentNode.replaceChild(span, el);
    });
    root.querySelectorAll('.k205-seal-toggle-btn, button').forEach(function (el) {
      el.style.display = 'none';
    });
  }

  function ensureCaptureFrameStyle() {
    if (document.getElementById('k352-h2c-frame')) return;
    var style = document.createElement('style');
    style.id = 'k352-h2c-frame';
    style.textContent = 'iframe.html2canvas-container{visibility:visible!important;opacity:1!important;position:fixed!important;left:0!important;top:0!important;z-index:2147483647!important;pointer-events:none!important;background:#fff!important;}';
    (document.head || document.documentElement).appendChild(style);
  }

  function revealCaptureFrame(doc) {
    var frame = doc.defaultView && doc.defaultView.frameElement;
    if (!frame) return null;
    frame.style.setProperty('visibility', 'visible', 'important');
    frame.style.setProperty('opacity', '1', 'important');
    frame.style.setProperty('position', 'fixed', 'important');
    frame.style.setProperty('left', '0px', 'important');
    frame.style.setProperty('top', '0px', 'important');
    frame.style.setProperty('z-index', '2147483647', 'important');
    frame.style.setProperty('pointer-events', 'none', 'important');
    frame.style.setProperty('background', '#fff', 'important');
    if (doc.body) void doc.body.offsetHeight;
    return doc.defaultView;
  }

  function waitFrames(count) {
    return new Promise(function (resolve) {
      function step(left) {
        if (left <= 0) {
          setTimeout(resolve, 60);
          return;
        }
        requestAnimationFrame(function () { step(left - 1); });
      }
      step(count);
    });
  }

  var PAPER_PX = 1040;

  function contentWidth(node) {
    var widest = Math.max(node.scrollWidth || 0, node.offsetWidth || 0);
    var tables = node.querySelectorAll('table');
    var i;
    for (i = 0; i < tables.length; i += 1) {
      widest = Math.max(widest, tables[i].scrollWidth || 0);
    }
    return Math.min(Math.max(widest, PAPER_PX), 1200);
  }

  function fixYenMarks(root) {
    var yen = '\uFFE5';
    var yenFont = '"Hiragino Sans", "Hiragino Kaku Gothic ProN", "Yu Gothic", Meiryo, sans-serif';
    function hasMark(value) {
      return /[\\\u00A5\uFF3C]/.test(value);
    }
    function asYen(value) {
      return value.replace(/[\\\u00A5\uFF3C](?=\s*\d)/g, yen);
    }
    function useYenFont(el) {
      if (!el || !el.style) return;
      el.style.setProperty('font-family', yenFont, 'important');
    }
    var edits = [];
    var doc = root.ownerDocument || document;
    var walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var node;
    while ((node = walker.nextNode())) {
      var value = node.nodeValue;
      if (!value || !hasMark(value)) continue;
      var next = asYen(value);
      if (next === value && /^[\\\u00A5\uFF3C]\s*$/.test(value)) {
        var sibling = node.nextSibling;
        var siblingText = sibling ? (sibling.nodeValue || sibling.textContent || '') : '';
        if (/^\s*\d/.test(siblingText)) next = value.replace(/[\\\u00A5\uFF3C]/, yen);
      }
      if (next === value) continue;
      edits.push({ node: node, value: value });
      node.nodeValue = next;
      useYenFont(node.parentElement);
    }
    var fields = root.querySelectorAll ? root.querySelectorAll('input, textarea') : [];
    Array.prototype.forEach.call(fields, function (el) {
      if (!el.value || !hasMark(el.value)) return;
      var replaced = asYen(el.value);
      if (replaced === el.value) return;
      edits.push({ node: el, value: el.value, input: true });
      el.value = replaced;
      el.setAttribute('value', replaced);
      useYenFont(el);
    });
    return function restoreYen() {
      edits.forEach(function (item) {
        if (item.input) {
          item.node.value = item.value;
          item.node.setAttribute('value', item.value);
        } else {
          item.node.nodeValue = item.value;
        }
      });
    };
  }

  function relaxTightLines(root) {
    if (!root || !root.querySelectorAll) return;
    var view = root.ownerDocument.defaultView || window;
    var probe = root.ownerDocument.createElement('canvas').getContext('2d');
    if (!probe) return;
    var nodes = root.querySelectorAll('input, textarea, span, div, label, p, a');
    Array.prototype.forEach.call(nodes, function (el) {
      if (el.closest && (el.closest('.subtable-gaia') || el.closest('.k205-seal-img'))) return;
      var text = '';
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
        var type = (el.type || '').toLowerCase();
        if (type === 'radio' || type === 'checkbox' || type === 'file' || type === 'hidden' || type === 'button' || type === 'submit') return;
        text = el.value || '';
      } else if (el.childElementCount) {
        return;
      } else {
        text = el.textContent || '';
      }
      var compact = String(text).replace(/\s+/g, '');
      if (!compact || compact.length > 80 || compact.indexOf('\n') >= 0) return;
      var style;
      try { style = view.getComputedStyle(el); } catch (e) { return; }
      if (!style || style.display === 'none' || style.visibility === 'hidden') return;
      probe.font = (style.fontStyle || 'normal') + ' ' + (style.fontWeight || '400') + ' ' + (style.fontSize || '16px') + ' ' + (style.fontFamily || 'sans-serif');
      var measured = probe.measureText(String(text).replace(/\s+/g, ' ').trim()).width;
      if (!measured) return;
      var pad = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
      var box = el.clientWidth - pad;
      if (!(box > 0)) return;
      var need = measured * 1.18 + 8;
      if (need <= box) return;
      var width = Math.ceil(need + pad);
      el.style.setProperty('box-sizing', 'border-box', 'important');
      el.style.setProperty('width', width + 'px', 'important');
      el.style.setProperty('max-width', 'none', 'important');
      el.style.setProperty('white-space', 'nowrap', 'important');
      el.style.setProperty('overflow', 'visible', 'important');
      var parent = el.parentElement;
      var guard = 0;
      while (parent && parent !== root && guard < 6) {
        parent.style.setProperty('overflow', 'visible', 'important');
        parent.style.setProperty('max-width', 'none', 'important');
        parent = parent.parentElement;
        guard += 1;
      }
    });
  }

  function growToFit(node) {
    if (!node || !node.getBoundingClientRect) return;
    void node.offsetHeight;
    var base = node.getBoundingClientRect();
    var maxRight = base.right;
    var list = node.querySelectorAll('*');
    var i;
    for (i = 0; i < list.length; i += 1) {
      var rect = list[i].getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) continue;
      if (rect.right > maxRight) maxRight = rect.right;
    }
    if (maxRight > base.right + 1) {
      var width = (parseFloat(node.style.width) || base.width) + (maxRight - base.right) + 12;
      node.style.width = Math.ceil(width) + 'px';
      node.style.minWidth = node.style.width;
      node.style.maxWidth = 'none';
      node.style.overflow = 'visible';
    }
  }

  function paintLinkInk(root) {
    if (!root || !root.querySelectorAll) return;
    var nodes = root.querySelectorAll('a, a .control-value-content-gaia, .control-lookup-field-gaia .control-value-content-gaia');
    Array.prototype.forEach.call(nodes, function (el) {
      el.style.setProperty('color', '#000000', 'important');
      el.style.setProperty('-webkit-text-fill-color', '#000000', 'important');
      el.style.setProperty('text-decoration', 'none', 'important');
    });
  }

  function paintUnderlines(root) {
    if (!root || !root.querySelectorAll) return function () {};
    var doc = root.ownerDocument || document;
    var added = [];
    Array.prototype.forEach.call(root.querySelectorAll('.underline-style'), function (el) {
      var line = null;
      var child = el.firstChild;
      while (child) {
        if (child.classList && child.classList.contains('k352-underline')) line = child;
        child = child.nextSibling;
      }
      if (!line) {
        line = doc.createElement('div');
        line.className = 'k352-underline';
        el.appendChild(line);
        added.push(line);
      }
      line.style.setProperty('position', 'absolute', 'important');
      line.style.setProperty('left', '0', 'important');
      line.style.setProperty('right', '0', 'important');
      line.style.setProperty('bottom', '0', 'important');
      line.style.setProperty('height', '1px', 'important');
      line.style.setProperty('background', '#000000', 'important');
      line.style.setProperty('background-color', '#000000', 'important');
      line.style.setProperty('background-image', 'none', 'important');
      line.style.setProperty('border', '0', 'important');
      line.style.setProperty('padding', '0', 'important');
      line.style.setProperty('margin', '0', 'important');
      line.style.setProperty('pointer-events', 'none', 'important');
      line.style.setProperty('z-index', '2', 'important');
      line.style.setProperty('display', 'block', 'important');
    });
    return function restoreLines() {
      added.forEach(function (line) {
        if (line.parentNode) line.parentNode.removeChild(line);
      });
    };
  }

  function paintSheetWhite(root) {
    if (!root || !root.querySelectorAll) return;
    var nodes = [root].concat(Array.prototype.slice.call(root.querySelectorAll('*')));
    nodes.forEach(function (el) {
      if (el.classList && (el.classList.contains('k205-seal-img') || el.classList.contains('k352-underline'))) return;
      el.style.setProperty('background-color', '#ffffff', 'important');
      el.style.setProperty('background-image', 'none', 'important');
      el.style.setProperty('box-shadow', 'none', 'important');
    });
  }

  function columnKind(text) {
    text = String(text || '').replace(/\s+/g, '');
    if (!text) return 'skip';
    if (text.indexOf('商品名') !== -1) return 'name';
    if (text === '項目' || text === '数量' || text === '単位' || text === '単価' || text === '金額') return 'fit';
    return 'other';
  }

  function textWidthOf(probe, style, text) {
    probe.font = (style.fontStyle || 'normal') + ' ' + (style.fontWeight || '400') + ' ' + (style.fontSize || '12px') + ' ' + (style.fontFamily || 'sans-serif');
    return probe.measureText(text).width || 0;
  }

  function findAmountAnchor(root) {
    var coded = root.querySelector('[data-field-code="調整金_js"], [data-kintone-field-code="調整金_js"]');
    if (coded) {
      var codedValue = coded.querySelector('.control-value-gaia') || coded;
      if (codedValue.getBoundingClientRect) return codedValue;
    }
    var controls = root.querySelectorAll('.control-gaia');
    var i;
    var fallback = null;
    for (i = 0; i < controls.length; i += 1) {
      if (controls[i].closest && controls[i].closest('table')) continue;
      var label = controls[i].querySelector('.control-label-gaia');
      var value = controls[i].querySelector('.control-value-gaia');
      if (!value) continue;
      var text = label ? String(label.textContent || '').replace(/\s+/g, '') : '';
      if (text.indexOf('調整金') !== -1) return value;
      if (!fallback && (text.indexOf('税込') !== -1 || text === '合計')) fallback = value;
    }
    return root.querySelector('.value-5526200') || fallback;
  }

  function setBoxWidth(el, px) {
    el.style.setProperty('box-sizing', 'border-box', 'important');
    el.style.setProperty('width', px + 'px', 'important');
    el.style.setProperty('min-width', px + 'px', 'important');
    el.style.setProperty('max-width', px + 'px', 'important');
  }

  function fitSubtable(root) {
    if (!root || !root.querySelectorAll || !root.getBoundingClientRect) return;
    var anchor = findAmountAnchor(root);
    if (!anchor) return;
    var view = root.ownerDocument.defaultView || window;
    var probe = root.ownerDocument.createElement('canvas').getContext('2d');
    if (!probe) return;
    var anchorRight = anchor.getBoundingClientRect().right;
    Array.prototype.forEach.call(root.querySelectorAll('table.subtable-gaia'), function (table) {
      var headers = table.querySelectorAll('thead th');
      if (!headers.length) return;
      var rows = table.querySelectorAll('tbody tr');
      var kinds = [];
      var widths = [];
      var nameIndex = -1;
      var i;
      for (i = 0; i < headers.length; i += 1) {
        var kind = columnKind(headers[i].textContent);
        if (headers[i].classList && headers[i].classList.contains('subtable-operation-gaia')) kind = 'skip';
        kinds.push(kind);
        if (kind === 'name') nameIndex = i;
        var samples = [headers[i]];
        var r;
        for (r = 0; r < rows.length; r += 1) {
          if (rows[r].children[i]) samples.push(rows[r].children[i]);
        }
        var need = 0;
        var s;
        for (s = 0; s < samples.length; s += 1) {
          var style;
          try { style = view.getComputedStyle(samples[s]); } catch (e) { continue; }
          if (!style || style.display === 'none') continue;
          var text = String(samples[s].innerText || samples[s].textContent || '').replace(/\s+/g, ' ').trim();
          var pad = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0) + 10;
          var measured = text ? textWidthOf(probe, style, text) + pad : pad;
          if (measured > need) need = measured;
        }
        widths.push(kind === 'skip' ? 0 : Math.ceil(need));
      }
      var tableBox = table.getBoundingClientRect();
      if (!(tableBox.width > 40)) return;
      var target = Math.round(anchorRight - tableBox.left);
      if (!(target > 80)) return;
      var fixed = 0;
      for (i = 0; i < widths.length; i += 1) {
        if (i !== nameIndex) fixed += widths[i];
      }
      if (nameIndex >= 0) {
        widths[nameIndex] = Math.max(96, target - fixed);
      }
      var sum = 0;
      for (i = 0; i < widths.length; i += 1) sum += widths[i];
      if (nameIndex >= 0 && sum > target) {
        widths[nameIndex] = Math.max(96, widths[nameIndex] - (sum - target));
        sum = 0;
        for (i = 0; i < widths.length; i += 1) sum += widths[i];
      }
      table.style.setProperty('table-layout', 'fixed', 'important');
      table.style.setProperty('width', sum + 'px', 'important');
      table.style.setProperty('max-width', sum + 'px', 'important');
      table.style.setProperty('border-collapse', 'collapse', 'important');
      var cols = table.querySelectorAll('col');
      for (i = 0; i < headers.length; i += 1) {
        setBoxWidth(headers[i], widths[i]);
        if (cols[i]) setBoxWidth(cols[i], widths[i]);
        var wrap = kinds[i] === 'name';
        for (r = 0; r < rows.length; r += 1) {
          var cell = rows[r].children[i];
          if (!cell) continue;
          setBoxWidth(cell, widths[i]);
          cell.style.setProperty('overflow', 'visible', 'important');
          cell.style.setProperty('white-space', wrap ? 'normal' : 'nowrap', 'important');
          var inner = cell.querySelectorAll('.control-gaia, .control-value-gaia, .control-value-content-gaia, a, span');
          var n;
          for (n = 0; n < inner.length; n += 1) {
            inner[n].style.setProperty('max-width', 'none', 'important');
            inner[n].style.setProperty('overflow', 'visible', 'important');
            inner[n].style.setProperty('white-space', wrap ? 'normal' : 'nowrap', 'important');
            if (!wrap) inner[n].style.setProperty('width', 'auto', 'important');
          }
        }
      }
    });
  }

  function layoutPaper(node) {
    var saved = [];
    function pin(el) {
      var i;
      for (i = 0; i < saved.length; i += 1) {
        if (saved[i].el === el) return;
      }
      saved.push({ el: el, style: el.getAttribute('style') });
    }
    var parent = node.parentElement;
    while (parent && parent !== document.documentElement) {
      pin(parent);
      parent.style.overflow = 'visible';
      parent.style.maxWidth = 'none';
      parent = parent.parentElement;
    }
    var width = contentWidth(node);
    [node].concat(Array.prototype.slice.call(node.querySelectorAll('*'))).forEach(pin);
    paintSheetWhite(node);
    node.style.boxSizing = 'border-box';
    node.style.width = width + 'px';
    node.style.minWidth = width + 'px';
    node.style.maxWidth = 'none';
    node.style.overflow = 'visible';
    var restoreYen = fixYenMarks(node);
    relaxTightLines(node);
    paintLinkInk(node);
    fitSubtable(node);
    growToFit(node);
    var restoreLines = paintUnderlines(node);
    return function restore() {
      restoreLines();
      restoreYen();
      saved.forEach(function (item) {
        if (item.style == null) item.el.removeAttribute('style');
        else item.el.setAttribute('style', item.style);
      });
    };
  }

  function captureElement(node) {
    if (typeof html2canvas !== 'function') return Promise.resolve(null);
    ensureCaptureFrameStyle();
    var width = Math.round(Math.max(node.offsetWidth || 0, node.scrollWidth || 0, 794));
    var height = Math.round(Math.max(node.offsetHeight || 0, node.scrollHeight || 0, 1123));
    return html2canvas(node, {
      scale: 1,
      backgroundColor: '#ffffff',
      useCORS: true,
      logging: false,
      windowWidth: Math.max(width, window.innerWidth || width),
      windowHeight: Math.max(height, window.innerHeight || height),
      onclone: function (doc, cloned) {
        var root = cloned || doc.body;
        if (root && root.querySelectorAll) {
          root.querySelectorAll('.k205-seal-toggle-btn, button').forEach(function (el) {
            el.style.visibility = 'hidden';
          });
          paintSheetWhite(root);
          fixYenMarks(root);
          relaxTightLines(root);
          growToFit(root);
          paintLinkInk(root);
          paintUnderlines(root);
        }
        var frameWindow = revealCaptureFrame(doc);
        var frame = doc.defaultView && doc.defaultView.frameElement;
        if (frame) {
          frame.style.width = width + 'px';
          frame.style.height = height + 'px';
        }
        return waitFrames(2).then(function () {
          if (root && root.querySelectorAll) fitSubtable(root);
          if (!frameWindow) return null;
          return new Promise(function (resolve) {
            frameWindow.requestAnimationFrame(function () { frameWindow.requestAnimationFrame(resolve); });
          });
        });
      }
    }).catch(function () { return null; });
  }

  function makePdf() {
    if (busy) return;
    var node = printRoot();
    if (!node) {
      alert('PDFの作成に失敗しました。もう一度お試しください。');
      return;
    }
    busy = true;
    var restore = layoutPaper(node);
    if (node.scrollIntoView) node.scrollIntoView({ block: 'start' });
    new Promise(function (resolve) {
      requestAnimationFrame(function () { setTimeout(resolve, 80); });
    }).then(function () {
      return captureElement(node);
    }).then(function (canvas) {
      restore();
      restore = null;
      if (!canvas || !canvasHasInk(canvas)) throw new Error('blank');
      return blobFitted(trimCanvas(canvas));
    }).then(function (blob) {
      return openPdf(blob, pdfName());
    }).catch(function (err) {
      if (restore) restore();
      console.error(err);
      alert('PDFの作成に失敗しました。もう一度お試しください。');
    }).then(function () {
      busy = false;
    });
  }

  function isPrintButton(node) {
    if (!node || typeof node.closest !== 'function') return false;
    if (node.closest('#print-button-gaia')) return true;
    var current = node;
    var depth = 0;
    while (current && current !== document.body && depth < 5) {
      var text = String(current.value || (current.getAttribute && current.getAttribute('aria-label')) || '');
      if (!text && (current.textContent || '').replace(/\s+/g, '').length <= 6) text = current.textContent || '';
      if (text.replace(/\s+/g, '') === '印刷する') return true;
      current = current.parentElement;
      depth += 1;
    }
    return false;
  }

  function onPress(event) {
    if (!isIpad() || !/\/print/.test(location.pathname)) return;
    if (!isPrintButton(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    makePdf();
  }

  if (isIpad() && /\/print/.test(location.pathname)) {
    window.print = function () {
      makePdf();
    };
  }
  document.addEventListener('pointerdown', onPress, true);
  document.addEventListener('click', onPress, true);
})();
