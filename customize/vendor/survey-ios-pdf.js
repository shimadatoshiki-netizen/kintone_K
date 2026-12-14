(function (global) {
  'use strict';

  var PAGE_W = 595.28;
  var PAGE_H = 841.89;
  var MARGIN = 28;

  function bytesFromBase64(value) {
    var bin = atob(value || '');
    var out = new Uint8Array(bin.length);
    var i;
    for (i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i) & 255;
    return out;
  }

  function sheetEl(name) {
    return document.querySelector('#survey-root .survey-sheet[data-sheet="' + name + '"]');
  }

  function halfWidthDigits(value) {
    return String(value == null ? '' : value).replace(/[０-９．]/g, function (ch) {
      return String.fromCharCode(ch.charCodeAt(0) - 0xfee0);
    });
  }

  function measureText(code, value) {
    var text = halfWidthDigits(value);
    if (code === '面積') {
      text = text.replace(/[^\d.]/g, '');
      var dot = text.indexOf('.');
      if (dot >= 0) text = text.slice(0, dot + 1) + text.slice(dot + 1).replace(/\./g, '');
      return text.replace(/\.$/, '');
    }
    if (code === '床高') return text.replace(/[^\d]/g, '');
    return text;
  }

  function fieldText(root, code) {
    if (!root) return '';
    var el = root.querySelector('[data-field="' + code + '"]');
    if (!el) return '';
    var extra = el.closest && el.closest('.animal-extra');
    if (el.hasAttribute('hidden') || (extra && extra.hasAttribute('hidden'))) return '';
    return el.value || '';
  }

  function choiceValue(root, name) {
    var state = choiceState(root, name);
    return state.hidden ? '' : state.selected;
  }

  function yesSuffix(root, name, text) {
    var selected = choiceState(root, name).selected;
    return selected === '有' && text ? text : '';
  }

  function choiceState(root, name) {
    var options = [];
    var selected = '';
    var hidden = false;
    if (!root) return { options: options, selected: selected, hidden: true };
    root.querySelectorAll('input[data-choice="' + name + '"]').forEach(function (el) {
      var label = el.closest && el.closest('label');
      if (label && label.classList.contains('is-pending')) return;
      if (el.value) options.push(el.value);
      if (!el.checked) return;
      selected = el.value || '';
      var item = el.closest && el.closest('.survey-paper-item, .survey-paper-row');
      if (item && item.classList.contains('is-detail-hidden')) hidden = true;
    });
    return { options: options, selected: selected, hidden: hidden };
  }

  function checkValues(root, name) {
    return checkState(root, name).selected;
  }

  function checkState(root, name) {
    var options = [];
    var selected = [];
    if (!root) return { options: options, selected: selected };
    root.querySelectorAll('input[data-check="' + name + '"]').forEach(function (el) {
      var label = el.closest && el.closest('label');
      if (label && label.classList.contains('is-pending')) return;
      var extra = el.closest && el.closest('.animal-extra');
      if (extra && extra.hasAttribute('hidden')) return;
      if (el.value) options.push(el.value);
      if (!el.checked) return;
      var item = el.closest && el.closest('.survey-paper-item, .survey-paper-row');
      if (item && item.classList.contains('is-detail-hidden')) return;
      if (el.value) selected.push(el.value);
    });
    return { options: options, selected: selected };
  }

  function dateText(root) {
    var el = root && root.querySelector('.js-date-jp');
    var text = el ? (el.textContent || '').trim() : '';
    if (!text || text.indexOf('年') < 0) return '　　年　　月　　日';
    return text;
  }

  function companyText(root) {
    var el = root && root.querySelector('.js-company');
    return el ? (el.textContent || '').trim() : '';
  }

  function imageBytes(img) {
    if (!img || !img.getAttribute('src') || !img.naturalWidth) return Promise.resolve(null);
    if (img.style && img.style.display === 'none') return Promise.resolve(null);
    return fetch(img.src).then(function (res) {
      if (!res.ok) return null;
      return res.arrayBuffer();
    }).then(function (buf) {
      return buf ? new Uint8Array(buf) : null;
    }).catch(function () {
      return null;
    });
  }

  function embedImage(pdf, bytes) {
    if (!bytes || bytes.length < 8) return Promise.resolve(null);
    var png = bytes[0] === 0x89 && bytes[1] === 0x50;
    var jpg = bytes[0] === 0xFF && bytes[1] === 0xD8;
    var first = png ? pdf.embedPng(bytes) : pdf.embedJpg(bytes);
    return first.catch(function () {
      var second = png ? pdf.embedJpg(bytes) : pdf.embedPng(bytes);
      return second.catch(function () { return null; });
    });
  }

  function activeFont(fonts) {
    return fonts.font || fonts.jp;
  }

  function textWidth(fonts, text, size) {
    var font = activeFont(fonts);
    var value = String(text || '');
    if (!value) return 0;
    try {
      return font.widthOfTextAtSize(value, size);
    } catch (e) {
      var width = 0;
      var i;
      for (i = 0; i < value.length; i++) {
        try { width += font.widthOfTextAtSize(value.charAt(i), size); } catch (err) { width += size; }
      }
      return width;
    }
  }

  function drawText(page, fonts, text, x, y, size, color) {
    var value = String(text || '');
    if (!value || y < 12 || y > PAGE_H - 8) return x;
    var font = activeFont(fonts);
    try {
      page.drawText(value, { x: x, y: y, size: size, font: font, color: color });
      return x + font.widthOfTextAtSize(value, size);
    } catch (e) {
      var cursor = x;
      var i;
      for (i = 0; i < value.length; i++) {
        var ch = value.charAt(i);
        try {
          page.drawText(ch, { x: cursor, y: y, size: size, font: font, color: color });
          cursor += font.widthOfTextAtSize(ch, size);
        } catch (err) {}
      }
      return cursor;
    }
  }

  function drawOptionRun(page, fonts, x, y, size, color, options, selected) {
    var chosen = {};
    (selected || []).forEach(function (value) { chosen[value] = true; });
    var cursor = x;
    (options || []).forEach(function (opt, index) {
      if (index) cursor = drawText(page, fonts, '・', cursor, y, size, color);
      var width = textWidth(fonts, opt, size);
      var on = !!chosen[opt];
      var rx = width / 2 + size * 0.28;
      var ry = size * 0.7;
      if (opt.length <= 1) {
        rx = size * 0.78;
        ry = size * 0.72;
      }
      var pad = on ? Math.max(size * 0.22, rx - width / 2 + size * 0.12) : 0;
      cursor += pad;
      drawText(page, fonts, opt, cursor, y, size, color);
      if (on) {
        page.drawEllipse({
          x: cursor + width / 2,
          y: y + size * 0.35,
          xScale: rx,
          yScale: ry,
          borderColor: color,
          borderWidth: 0.9
        });
      }
      cursor += width + pad;
    });
    return cursor;
  }

  function lockPage(page) {
    try {
      page.setMediaBox(0, 0, PAGE_W, PAGE_H);
      page.setCropBox(0, 0, PAGE_W, PAGE_H);
    } catch (e) {}
  }

  function wrapText(fonts, text, size, maxWidth) {
    var lines = [];
    String(text || '').split('\n').forEach(function (para) {
      if (!para) {
        lines.push('');
        return;
      }
      var line = '';
      var i;
      for (i = 0; i < para.length; i++) {
        var next = line + para.charAt(i);
        if (line && textWidth(fonts, next, size) > maxWidth) {
          lines.push(line);
          line = para.charAt(i);
        } else {
          line = next;
        }
      }
      lines.push(line);
    });
    return lines;
  }

  function fitImage(image, box) {
    var scale = Math.min(box.w / image.width, box.h / image.height);
    var w = image.width * scale;
    var h = image.height * scale;
    return {
      x: box.x + (box.w - w) / 2,
      y: box.y + (box.h - h) / 2,
      w: w,
      h: h
    };
  }

  function drawFittedImage(page, image, box) {
    if (!image) return null;
    var fit = fitImage(image, box);
    page.drawImage(image, { x: fit.x, y: fit.y, width: fit.w, height: fit.h });
    return fit;
  }

  function clipSegment(x1, y1, x2, y2, rect) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    var p = [-dx, dx, -dy, dy];
    var q = [x1 - rect.x, rect.x + rect.w - x1, y1 - rect.y, rect.y + rect.h - y1];
    var u1 = 0;
    var u2 = 1;
    var i;
    for (i = 0; i < 4; i++) {
      if (Math.abs(p[i]) < 1e-8) {
        if (q[i] < 0) return null;
      } else {
        var t = q[i] / p[i];
        if (p[i] < 0) {
          if (t > u2) return null;
          if (t > u1) u1 = t;
        } else {
          if (t < u1) return null;
          if (t < u2) u2 = t;
        }
      }
    }
    if (u2 < u1) return null;
    return [x1 + u1 * dx, y1 + u1 * dy, x1 + u2 * dx, y1 + u2 * dy];
  }

  function rule(page, x1, y1, x2, y2, color, width, dash) {
    var pageRect = { x: 0, y: 0, w: PAGE_W, h: PAGE_H };
    var rect = pageRect;
    if (page.__clip) {
      var clip = page.__clip;
      var x = Math.max(pageRect.x, clip.x);
      var y = Math.max(pageRect.y, clip.y);
      var right = Math.min(pageRect.x + pageRect.w, clip.x + clip.w);
      var top = Math.min(pageRect.y + pageRect.h, clip.y + clip.h);
      rect = { x: x, y: y, w: Math.max(0, right - x), h: Math.max(0, top - y) };
    }
    var seg = clipSegment(x1, y1, x2, y2, rect);
    if (!seg) return;
    var line = {
      start: { x: seg[0], y: seg[1] },
      end: { x: seg[2], y: seg[3] },
      thickness: width || 0.6,
      color: color
    };
    if (dash) line.dashArray = dash;
    if (arguments.length > 8 && arguments[8]) line.lineCap = arguments[8];
    page.drawLine(line);
  }

  function dots(page, x1, y, x2, color) {
    if (x2 - x1 < 4) return;
    rule(page, x1, y, x2, y, color, 0.6, [0.6, 1.8]);
  }

  function trackedWidth(fonts, text, size, tracking) {
    var value = String(text || '');
    var gap = size * (tracking || 0);
    var width = 0;
    var i;
    for (i = 0; i < value.length; i++) {
      width += textWidth(fonts, value.charAt(i), size);
      if (i < value.length - 1) width += gap;
    }
    return width;
  }

  function drawTracked(page, fonts, text, x, y, size, color, tracking) {
    var value = String(text || '');
    var gap = size * (tracking || 0);
    var cursor = x;
    var i;
    for (i = 0; i < value.length; i++) {
      var ch = value.charAt(i);
      drawText(page, fonts, ch, cursor, y, size, color);
      cursor += textWidth(fonts, ch, size);
      if (i < value.length - 1) cursor += gap;
    }
    return cursor;
  }

  function boxOf(page, x, y, w, h, color) {
    page.drawRectangle({
      x: x,
      y: y,
      width: w,
      height: h,
      borderColor: color,
      borderWidth: 0.8
    });
  }

  function arrowParts(x1, y1, x2, y2, headLen, wing) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    var ux = dx / len;
    var uy = dy / len;
    var full = headLen || 28;
    var head = Math.min(full, len * 0.72);
    var spread = (wing || head * 0.46) * (head / full);
    var bx = x2 - ux * head;
    var by = y2 - uy * head;
    return {
      x1: x1, y1: y1, x2: bx, y2: by,
      tipX: x2, tipY: y2,
      leftX: bx - uy * spread, leftY: by + ux * spread,
      rightX: bx + uy * spread, rightY: by - ux * spread
    };
  }

  function fillHead(page, tipX, tipY, leftX, leftY, rightX, rightY, color) {
    var path = 'M 0 0 L ' + (leftX - tipX) + ' ' + (tipY - leftY) + ' L ' + (rightX - tipX) + ' ' + (tipY - rightY) + ' Z';
    page.drawSvgPath(path, { x: tipX, y: tipY, color: color });
  }

  function markMetrics(markSize, box, layerWidth) {
    var level = markSize >= 1 && markSize <= 5 ? Math.round(markSize) : 3;
    var screen = [0, 12, 16, 22, 28, 36][level] || 22;
    var scale = layerWidth > 2 ? box.w / layerWidth : box.w / 340;
    var radius = screen * scale;
    return {
      radius: radius,
      font: radius * 1.05,
      ring: Math.max(0.7, radius * 0.16),
      stroke: Math.max(0.9, radius * 0.42),
      head: radius * 2.1,
      wing: radius * 0.95
    };
  }

  function markPoint(box, nx, ny) {
    return { x: box.x + nx * box.w, y: box.y + (1 - ny) * box.h };
  }

  var FLOOR_STAMPS = [
    { id: 'higai', label: '被害', w: 240, h: 86 },
    { id: 'chisel', label: 'ハツリ', w: 132, h: 156 },
    { id: 'fan-out', label: '換気扇(排気)', w: 176, h: 142 },
    { id: 'fan-mix', label: '換気扇(撹拌)', w: 156, h: 168 },
    { id: 'timer', label: 'タイマー', w: 132, h: 156 },
    { id: 'foundation', label: '基礎補強', w: 240, h: 84 },
    { id: 'doma', label: '土間', w: 136, h: 136 },
    { id: 'blow', label: '吹き込み', w: 300, h: 78 },
    { id: 'entry', label: '進入口', w: 136, h: 160 }
  ];

  function floorStampById(id) {
    var i;
    for (i = 0; i < FLOOR_STAMPS.length; i++) {
      if (FLOOR_STAMPS[i].id === id) return FLOOR_STAMPS[i];
    }
    return null;
  }

  function paintArrowShape(p, x1, y1, x2, y2, color, sw) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    var ux = dx / len;
    var uy = dy / len;
    var head = Math.min(sw * 3.1, len * 0.55);
    var spread = head * 0.62;
    var bx = x2 - ux * head;
    var by = y2 - uy * head;
    p.line(x1, y1, bx, by, color, sw);
    p.fillPoly([
      [x2, y2],
      [bx - uy * spread, by + ux * spread],
      [bx + uy * spread, by - ux * spread]
    ], color);
  }

  function paintFanShape(p, cx, cy, r, color) {
    var i;
    for (i = 0; i < 3; i++) {
      p.save();
      p.translate(cx, cy);
      p.rotate(i * 120);
      p.fillEllipse(0, -r * 0.46, r * 0.3, r * 0.5, color);
      p.restore();
    }
    p.fillCircle(cx, cy, r * 0.2, '#ffffff');
    p.strokeCircle(cx, cy, r * 0.2, color, Math.max(1.6, r * 0.08));
  }

  function paintArcArrow(p, cx, cy, radius, a0, a1, color, sw, hx, hy) {
    var steps = 14;
    var i;
    var prev = null;
    var end = null;
    for (i = 0; i <= steps; i++) {
      var rad = (a0 + (a1 - a0) * (i / steps)) * Math.PI / 180;
      var x = cx + Math.cos(rad) * radius;
      var y = cy + Math.sin(rad) * radius;
      if (prev) p.line(prev.x, prev.y, x, y, color, sw);
      prev = { x: x, y: y };
      end = prev;
    }
    var norm = Math.sqrt(hx * hx + hy * hy) || 1;
    var ux = hx / norm;
    var uy = hy / norm;
    var head = sw * 3.2;
    var px = -uy;
    var py = ux;
    p.fillPoly([
      [end.x + ux * head, end.y + uy * head],
      [end.x - ux * head * 0.2 + px * head * 0.7, end.y - uy * head * 0.2 + py * head * 0.7],
      [end.x - ux * head * 0.2 - px * head * 0.7, end.y - uy * head * 0.2 - py * head * 0.7]
    ], color);
  }

  function paintCrossShape(p, s, fill) {
    function bars(half, color) {
      [-45, 45].forEach(function (deg) {
        p.save();
        p.rotate(deg);
        p.fillRoundRect(-half, -s * 0.46, half * 2, s * 0.92, half, color);
        p.restore();
      });
    }
    bars(s * 0.14, '#ffffff');
    bars(s * 0.085, fill);
  }

  function paintFloorStamp(p, id, W, H) {
    var RED = '#e10600';
    var BLUE = '#1568c0';
    var ORANGE = '#f08a12';
    var GREEN = '#1f9d4a';
    var GREEN_DARK = '#146b32';
    var NAVY = '#1a2a8a';
    var PURPLE = '#9b2d8b';
    var GRAY = '#444444';
    var top = -H / 2;
    var i;
    if (id === 'higai') {
      var band = H * 0.58;
      var sw = Math.max(5, W * 0.034);
      p.save();
      p.clipRect(-W / 2, top, W, band);
      for (i = 0; i < 16; i++) {
        var x = -W / 2 + (i + 0.5) * (W / 16);
        var lean = band * 0.42;
        p.line(x - lean, top + band - sw * 0.2, x + lean, top + sw * 0.2, RED, sw);
      }
      p.restore();
      p.caption('被害', 0, top + band + (H - band) * 0.58, H * 0.3, RED);
      return;
    }
    if (id === 'foundation') {
      var capH = H * 0.4;
      var barH = H - capH;
      var border = Math.max(3, H * 0.07);
      p.fillRoundRect(-W / 2, top, W, barH, 2, GREEN);
      p.save();
      p.clipRect(-W / 2 + border * 0.4, top + border * 0.35, W - border * 0.8, barH - border * 0.7);
      for (i = -2; i < 14; i++) {
        var fx = -W / 2 + i * (W / 11);
        p.line(fx, top + barH, fx + barH * 0.72, top, '#ffffff', Math.max(4, W * 0.028));
      }
      p.restore();
      p.strokeRoundRect(-W / 2, top, W, barH, 2, GREEN_DARK, border);
      p.caption('基礎補強', 0, top + barH + capH * 0.58, Math.min(H * 0.34, W * 0.15), GREEN_DARK);
      return;
    }
    if (id === 'blow') {
      var shaft = H * 0.34;
      var x1 = -W * 0.02;
      var x2 = W / 2 - H * 0.28;
      paintArrowShape(p, x1, 0, x2, 0, '#ffffff', shaft * 1.55);
      paintArrowShape(p, x1, 0, x2, 0, PURPLE, shaft);
      p.caption('吹き込み', -W * 0.22, 1, H * 0.48, PURPLE);
      return;
    }
    if (id === 'doma') {
      var radius = Math.min(W, H) * 0.46;
      p.fillCircle(0, 0, radius, '#ffffff');
      p.strokeCircle(0, 0, radius, GRAY, radius * 0.09);
      p.caption('土間', 0, radius * 0.04, radius * 0.62, '#333333', false);
      return;
    }
    if (id === 'chisel') {
      var icon = Math.min(W, H * 0.72);
      p.save();
      p.translate(0, top + icon * 0.5);
      paintCrossShape(p, icon * 0.92, ORANGE);
      p.restore();
      p.caption('ハツリ', 0, top + icon + (H / 2 - (top + icon)) * 0.62, H * 0.2, ORANGE);
      return;
    }
    if (id === 'entry') {
      var side = Math.min(W * 0.96, H * 0.7);
      var thick = side * 0.055;
      p.fillRoundRect(-side / 2, top, side, side, 0, '#ffffff');
      p.strokeRoundRect(-side / 2, top, side, side, 0, NAVY, thick);
      p.line(-side / 2, top, side / 2, top + side, NAVY, thick * 0.85);
      p.line(side / 2, top, -side / 2, top + side, NAVY, thick * 0.85);
      p.caption('進入口', 0, top + side + (H / 2 - top - side) * 0.62, H * 0.18, NAVY);
      return;
    }
    if (id === 'timer') {
      var box = Math.min(W * 0.96, H * 0.7);
      var stroke = box * 0.065;
      p.fillRoundRect(-box / 2, top, box, box, box * 0.08, '#ffffff');
      p.strokeRoundRect(-box / 2, top, box, box, box * 0.08, BLUE, stroke);
      var ccx = 0;
      var ccy = top + box * 0.5;
      var cr = box * 0.3;
      p.strokeCircle(ccx, ccy, cr, BLUE, stroke * 0.85);
      p.line(ccx, ccy, ccx, ccy - cr * 0.72, BLUE, stroke * 0.85);
      p.line(ccx, ccy, ccx + cr * 0.72, ccy, BLUE, stroke * 0.85);
      p.caption('タイマー', 0, top + box + (H / 2 - top - box) * 0.62, H * 0.18, BLUE);
      return;
    }
    if (id === 'fan-out') {
      var capBand = H * 0.28;
      var iconH = H - capBand;
      var boxW = W * 0.64;
      var boxH = iconH * 0.9;
      var boxTop = top + (iconH - boxH) / 2;
      var boxLeft = -W / 2;
      p.fillRoundRect(boxLeft, boxTop, boxW, boxH, boxH * 0.08, '#ffffff');
      p.strokeRoundRect(boxLeft, boxTop, boxW, boxH, boxH * 0.08, BLUE, Math.max(3, boxH * 0.06));
      paintFanShape(p, boxLeft + boxW * 0.48, boxTop + boxH * 0.5, Math.min(boxW, boxH) * 0.34, BLUE);
      paintArrowShape(p, boxLeft + boxW + W * 0.045, boxTop + boxH * 0.5, W / 2 - H * 0.14, boxTop + boxH * 0.5, RED, H * 0.1);
      p.caption('換気扇(排気)', 0, top + iconH + capBand * 0.55, Math.min(H * 0.16, W * 0.105), BLUE);
      return;
    }
    if (id === 'fan-mix') {
      var mixCap = H * 0.26;
      var mixR = Math.min(W, H - mixCap) * 0.4;
      var mixY = top + mixR + 2;
      p.fillCircle(0, mixY, mixR, '#ffffff');
      p.strokeCircle(0, mixY, mixR, BLUE, mixR * 0.08);
      paintFanShape(p, 0, mixY, mixR * 0.62, BLUE);
      paintArcArrow(p, 0, mixY, mixR * 1.22, 190, 258, RED, mixR * 0.09, 0.2, -1);
      paintArcArrow(p, 0, mixY, mixR * 1.22, 12, 72, RED, mixR * 0.09, -0.25, 1);
      p.caption('換気扇(撹拌)', 0, top + mixR * 2 + 6 + (H / 2 - (top + mixR * 2 + 6)) * 0.62, Math.min(H * 0.15, W * 0.12), BLUE);
    }
  }

  function roundPoly(x, y, w, h, rx) {
    var rr = Math.max(0, Math.min(rx || 0, Math.abs(w) / 2, Math.abs(h) / 2));
    var pts = [];
    function arc(cx, cy, a0, a1) {
      var steps = rr < 0.4 ? 0 : 3;
      var i;
      for (i = 0; i <= steps; i++) {
        var a = a0 + (a1 - a0) * (steps ? i / steps : 0);
        pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
      }
    }
    if (rr < 0.4) return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
    arc(x + w - rr, y + rr, -Math.PI / 2, 0);
    arc(x + w - rr, y + h - rr, 0, Math.PI / 2);
    arc(x + rr, y + h - rr, Math.PI / 2, Math.PI);
    arc(x + rr, y + rr, Math.PI, Math.PI * 1.5);
    return pts;
  }

  function pdfHex(hex) {
    var raw = String(hex || '').replace('#', '');
    if (raw.length === 3) raw = raw.charAt(0) + raw.charAt(0) + raw.charAt(1) + raw.charAt(1) + raw.charAt(2) + raw.charAt(2);
    var n = parseInt(raw, 16);
    if (!isFinite(n)) n = 0;
    return PDFLib.rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
  }

  function pdfStampPainter(page, mapPoint) {
    var stack = [{ m: [1, 0, 0, 1, 0, 0], clip: null }];
    function cur() { return stack[stack.length - 1]; }
    function multiply(a, b) {
      return [
        a[0] * b[0] + a[2] * b[1],
        a[1] * b[0] + a[3] * b[1],
        a[0] * b[2] + a[2] * b[3],
        a[1] * b[2] + a[3] * b[3],
        a[0] * b[4] + a[2] * b[5] + a[4],
        a[1] * b[4] + a[3] * b[5] + a[5]
      ];
    }
    function rootOf(x, y) {
      var m = cur().m;
      return { x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] };
    }
    function pageOf(x, y) {
      var p = rootOf(x, y);
      return mapPoint(p.x, p.y);
    }
    function scaleOf() {
      var o = pageOf(0, 0);
      var x = pageOf(1, 0);
      var y = pageOf(0, 1);
      var sx = Math.sqrt(Math.pow(x.x - o.x, 2) + Math.pow(x.y - o.y, 2));
      var sy = Math.sqrt(Math.pow(y.x - o.x, 2) + Math.pow(y.y - o.y, 2));
      return Math.max(0.05, (sx + sy) / 2);
    }
    function clipSeg(x1, y1, x2, y2) {
      var clip = cur().clip;
      if (!clip) return [x1, y1, x2, y2];
      var dx = x2 - x1;
      var dy = y2 - y1;
      var limits = [-dx, dx, -dy, dy];
      var inside = [x1 - clip.l, clip.r - x1, y1 - clip.t, clip.b - y1];
      var u1 = 0;
      var u2 = 1;
      var i;
      for (i = 0; i < 4; i++) {
        if (Math.abs(limits[i]) < 1e-8) {
          if (inside[i] < 0) return null;
        } else {
          var t = inside[i] / limits[i];
          if (limits[i] < 0) {
            if (t > u2) return null;
            if (t > u1) u1 = t;
          } else {
            if (t < u1) return null;
            if (t < u2) u2 = t;
          }
        }
      }
      if (u2 < u1) return null;
      return [x1 + u1 * dx, y1 + u1 * dy, x1 + u2 * dx, y1 + u2 * dy];
    }
    function polyPath(pts) {
      var height = page.getHeight();
      var d = '';
      var i;
      for (i = 0; i < pts.length; i++) {
        var at = pageOf(pts[i][0], pts[i][1]);
        d += (i ? 'L' : 'M') + at.x.toFixed(2) + ' ' + (height - at.y).toFixed(2) + ' ';
      }
      return d + 'Z';
    }
    var cap = PDFLib.LineCapStyle && PDFLib.LineCapStyle.Round;
    var painter = {
      save: function () {
        stack.push({ m: cur().m.slice(), clip: cur().clip });
      },
      restore: function () {
        if (stack.length > 1) stack.pop();
      },
      translate: function (x, y) {
        cur().m = multiply(cur().m, [1, 0, 0, 1, x, y]);
      },
      rotate: function (deg) {
        var rad = deg * Math.PI / 180;
        var c = Math.cos(rad);
        var s = Math.sin(rad);
        cur().m = multiply(cur().m, [c, s, -s, c, 0, 0]);
      },
      clipRect: function (x, y, w, h) {
        var corners = [[x, y], [x + w, y], [x, y + h], [x + w, y + h]];
        var l = Infinity;
        var t = Infinity;
        var r = -Infinity;
        var b = -Infinity;
        corners.forEach(function (corner) {
          var at = rootOf(corner[0], corner[1]);
          if (at.x < l) l = at.x;
          if (at.y < t) t = at.y;
          if (at.x > r) r = at.x;
          if (at.y > b) b = at.y;
        });
        var prev = cur().clip;
        if (prev) {
          l = Math.max(l, prev.l);
          t = Math.max(t, prev.t);
          r = Math.min(r, prev.r);
          b = Math.min(b, prev.b);
        }
        cur().clip = { l: l, t: t, r: r, b: b };
      },
      fillRoundRect: function (x, y, w, h, rx, fill) {
        page.drawSvgPath(polyPath(roundPoly(x, y, w, h, rx)), { x: 0, y: page.getHeight(), color: pdfHex(fill) });
      },
      strokeRoundRect: function (x, y, w, h, rx, color, sw) {
        var pts = roundPoly(x, y, w, h, rx);
        var n;
        for (n = 0; n < pts.length; n++) {
          painter.line(pts[n][0], pts[n][1], pts[(n + 1) % pts.length][0], pts[(n + 1) % pts.length][1], color, sw);
        }
      },
      fillCircle: function (cx, cy, r, fill) {
        painter.fillEllipse(cx, cy, r, r, fill);
      },
      strokeCircle: function (cx, cy, r, color, sw) {
        var steps = 28;
        var n;
        for (n = 0; n < steps; n++) {
          var a0 = (n / steps) * Math.PI * 2;
          var a1 = ((n + 1) / steps) * Math.PI * 2;
          painter.line(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r, cx + Math.cos(a1) * r, cy + Math.sin(a1) * r, color, sw);
        }
      },
      fillEllipse: function (cx, cy, rx, ry, fill) {
        var pts = [];
        var n;
        for (n = 0; n < 28; n++) {
          var a = (n / 28) * Math.PI * 2;
          pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
        }
        page.drawSvgPath(polyPath(pts), { x: 0, y: page.getHeight(), color: pdfHex(fill) });
      },
      line: function (x1, y1, x2, y2, color, sw) {
        var a = rootOf(x1, y1);
        var b = rootOf(x2, y2);
        var seg = clipSeg(a.x, a.y, b.x, b.y);
        if (!seg) return;
        var p1 = mapPoint(seg[0], seg[1]);
        var p2 = mapPoint(seg[2], seg[3]);
        rule(page, p1.x, p1.y, p2.x, p2.y, pdfHex(color), Math.max(0.25, (sw || 1) * scaleOf()), null, cap);
      },
      fillPoly: function (pts, fill) {
        if (!pts || pts.length < 3) return;
        page.drawSvgPath(polyPath(pts), { x: 0, y: page.getHeight(), color: pdfHex(fill) });
      },
      caption: function (text, x, y, size, fill, halo) {
        var value = String(text || '');
        if (!value || !page.__fonts) return;
        var font = activeFont(page.__fonts);
        var pageSize = Math.max(3.5, size * scaleOf());
        var width = textWidth(page.__fonts, value, pageSize);
        var origin = pageOf(x, y);
        var axis = pageOf(x + 1, y);
        var ang = Math.atan2(axis.y - origin.y, axis.x - origin.x);
        var cos = Math.cos(ang);
        var sin = Math.sin(ang);
        var bx = origin.x + sin * pageSize * 0.35;
        var by = origin.y - cos * pageSize * 0.35;
        var sx = bx - cos * width / 2;
        var sy = by - sin * width / 2;
        function paint(px, py, col) {
          var opts = { x: px, y: py, size: pageSize, font: font, color: col };
          if (PDFLib.degrees) opts.rotate = PDFLib.degrees(ang * 180 / Math.PI);
          try {
            page.drawText(value, opts);
          } catch (e) {
            var cursorX = px;
            var cursorY = py;
            var n;
            for (n = 0; n < value.length; n++) {
              var ch = value.charAt(n);
              var cw = pageSize;
              try { cw = font.widthOfTextAtSize(ch, pageSize); } catch (err) {}
              try {
                page.drawText(ch, { x: cursorX, y: cursorY, size: pageSize, font: font, color: col, rotate: opts.rotate });
              } catch (err2) {}
              cursorX += cos * cw;
              cursorY += sin * cw;
            }
          }
        }
        if (halo !== false) {
          var d = Math.max(0.4, pageSize * 0.07);
          paint(sx + d, sy, PDFLib.rgb(1, 1, 1));
          paint(sx - d, sy, PDFLib.rgb(1, 1, 1));
          paint(sx, sy + d, PDFLib.rgb(1, 1, 1));
          paint(sx, sy - d, PDFLib.rgb(1, 1, 1));
        }
        paint(sx, sy, pdfHex(fill));
      }
    };
    return painter;
  }

  function drawPdfStamp(page, box, mark) {
    var spec = floorStampById(mark.stamp);
    if (!spec) return;
    var hw = Math.abs(mark.hw) * box.w;
    var hh = Math.abs(mark.hh) * box.h;
    if (hw < 0.4 || hh < 0.4) return;
    var cx = box.x + mark.cx * box.w;
    var cy = box.y + (1 - mark.cy) * box.h;
    var rot = mark.rot || 0;
    var cos = Math.cos(rot);
    var sin = Math.sin(rot);
    function mapPoint(lx, ly) {
      var sx = lx * (hw * 2 / spec.w);
      var sy = ly * (hh * 2 / spec.h);
      var fy = -sy;
      return {
        x: cx + sx * cos - fy * sin,
        y: cy + sx * sin + fy * cos
      };
    }
    paintFloorStamp(pdfStampPainter(page, mapPoint), spec.id, spec.w, spec.h);
  }

  function drawMarks(page, box, marks, markSize, color, layerWidth) {
    var metrics = markMetrics(markSize, box, layerWidth);
    var cap = PDFLib.LineCapStyle && PDFLib.LineCapStyle.Round;
    var previous = page.__clip;
    page.__clip = box;
    (marks || []).forEach(function (mark) {
      if (mark.kind === 'number') {
        var at = markPoint(box, mark.x, mark.y);
        page.drawCircle({
          x: at.x,
          y: at.y,
          size: metrics.radius,
          color: PDFLib.rgb(1, 1, 1),
          borderColor: color,
          borderWidth: metrics.ring
        });
        var label = String(mark.n == null ? '' : mark.n);
        var size = label.length > 1 ? metrics.font * 0.82 : metrics.font;
        drawText(page, page.__fonts, label, at.x - textWidth(page.__fonts, label, size) / 2, at.y - size * 0.35, size, color);
        return;
      }
      if (mark.kind === 'arrow') {
        var a = markPoint(box, mark.x1, mark.y1);
        var b = markPoint(box, mark.x2, mark.y2);
        var parts = arrowParts(a.x, a.y, b.x, b.y, metrics.head, metrics.wing);
        rule(page, parts.x1, parts.y1, parts.x2, parts.y2, color, metrics.stroke, null, cap);
        fillHead(page, parts.tipX, parts.tipY, parts.leftX, parts.leftY, parts.rightX, parts.rightY, color);
        return;
      }
      if (mark.kind === 'area') drawArea(page, box, mark, metrics, color);
      if (mark.kind === 'stamp') drawPdfStamp(page, box, mark);
    });
    page.__clip = previous;
  }

  function drawArea(page, box, mark, metrics, color) {
    var radius = metrics.radius || 8;
    var hw = Math.abs(mark.hw) * box.w;
    var hh = Math.abs(mark.hh) * box.h;
    if (hw < 1 || hh < 1) return;
    var cx = box.x + mark.cx * box.w;
    var cy = box.y + (1 - mark.cy) * box.h;
    var rot = mark.rot || 0;
    var cos = Math.cos(rot);
    var sin = Math.sin(rot);
    function local(lx, ly) {
      var sy = -ly;
      return { x: cx + lx * cos - sy * sin, y: cy + lx * sin + sy * cos };
    }
    var corners = [local(-hw, -hh), local(hw, -hh), local(hw, hh), local(-hw, hh)];
    var i;
    for (i = 0; i < 4; i++) {
      var p = corners[i];
      var q = corners[(i + 1) % 4];
      rule(page, p.x, p.y, q.x, q.y, color, Math.max(0.8, metrics.stroke * 0.55));
    }
    var gap = Math.max(3, radius * 0.5);
    var span = (hw + hh) * 2;
    var offset;
    for (offset = -span; offset <= span; offset += gap) {
      var clipped = clipLocal(-hw, -hh + offset, hw, -hh + offset + hw * 2, hw, hh);
      if (!clipped) continue;
      var a = local(clipped[0], clipped[1]);
      var b = local(clipped[2], clipped[3]);
      rule(page, a.x, a.y, b.x, b.y, color, Math.max(0.6, metrics.stroke * 0.35));
    }
  }

  function clipLocal(x1, y1, x2, y2, hw, hh) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    var p = [-dx, dx, -dy, dy];
    var q = [x1 + hw, hw - x1, y1 + hh, hh - y1];
    var u1 = 0;
    var u2 = 1;
    var i;
    for (i = 0; i < 4; i++) {
      if (Math.abs(p[i]) < 1e-8) {
        if (q[i] < 0) return null;
      } else {
        var t = q[i] / p[i];
        if (p[i] < 0) {
          if (t > u2) return null;
          if (t > u1) u1 = t;
        } else {
          if (t < u1) return null;
          if (t < u2) u2 = t;
        }
      }
    }
    if (u2 < u1) return null;
    return [x1 + u1 * dx, y1 + u1 * dy, x1 + u2 * dx, y1 + u2 * dy];
  }

  function drawSurvey(pdf, fonts, page, data, color, muted) {
    var inner = PAGE_W - MARGIN * 2;
    var title = '現地調査報告書';
    var titleSize = 16;
    var titleW = trackedWidth(fonts, title, titleSize, 0.45);
    drawTracked(page, fonts, title, (PAGE_W - titleW) / 2, PAGE_H - 40, titleSize, color, 0.45);
    var dateLabel = '調査日　';
    var date = dateLabel + (data.date || '');
    drawText(page, fonts, date, PAGE_W - MARGIN - textWidth(fonts, date, 11), PAGE_H - 62, 11, color);
    var y = PAGE_H - 86;
    var labelSize = 11;
    var valueSize = 12;
    var cursor = drawTracked(page, fonts, '氏名', MARGIN, y, labelSize, color, 0.4);
    cursor += 8;
    var honor = '様';
    var telLabel = 'TEL';
    var openParen = '（';
    var closeParen = '）';
    var fixed = textWidth(fonts, honor, 13) + textWidth(fonts, telLabel, labelSize) + textWidth(fonts, openParen, valueSize) + textWidth(fonts, closeParen, valueSize) + 28;
    var flex = Math.max(80, PAGE_W - MARGIN - cursor - fixed);
    var nameField = flex / 1.8;
    var telField = flex - nameField;
    var nameText = data.name || '';
    if (textWidth(fonts, nameText, valueSize) > nameField - 4) nameText = wrapText(fonts, nameText, valueSize, nameField - 4)[0] || '';
    drawText(page, fonts, nameText, cursor + 2, y, valueSize, color);
    dots(page, cursor, y - 2, cursor + nameField, muted);
    cursor += nameField + 6;
    drawText(page, fonts, honor, cursor, y, 13, color);
    cursor += textWidth(fonts, honor, 13) + 10;
    drawText(page, fonts, telLabel, cursor, y, labelSize, color);
    cursor += textWidth(fonts, telLabel, labelSize) + 4;
    drawText(page, fonts, openParen, cursor, y, valueSize, color);
    cursor += textWidth(fonts, openParen, valueSize);
    var telText = data.tel || '';
    if (textWidth(fonts, telText, valueSize) > telField - 4) telText = wrapText(fonts, telText, valueSize, telField - 4)[0] || '';
    drawText(page, fonts, telText, cursor + 2, y, valueSize, color);
    dots(page, cursor, y - 2, cursor + telField, muted);
    cursor += telField;
    drawText(page, fonts, closeParen, cursor, y, valueSize, color);
    y -= 20;
    cursor = drawTracked(page, fonts, '住所', MARGIN, y, labelSize, color, 0.4);
    var addressX = cursor + 8;
    var addressLines = wrapText(fonts, data.address || '', valueSize, PAGE_W - MARGIN - addressX).slice(0, 2);
    if (!addressLines.length) addressLines = [''];
    addressLines.forEach(function (line, index) {
      var lineY = y - index * 16;
      drawText(page, fonts, line, addressX, lineY, valueSize, color);
      dots(page, addressX, lineY - 2, PAGE_W - MARGIN, muted);
    });
    y -= 12 + addressLines.length * 16;
    var rows = data.showDetail ? (data.details || []) : [];
    var leftRows = rows.filter(function (row) { return row.col === 'left'; });
    var rightRows = rows.filter(function (row) { return row.col !== 'left'; });
    var rowCount = Math.max(leftRows.length, rightRows.length);
    var rowH = 22;
    var boxBottom = 62;
    var detailPad = 16;
    var detailH = rowCount ? rowCount * rowH + detailPad : 0;
    if (y - boxBottom - detailH < 160 && rowCount) {
      rowH = Math.max(18, Math.floor((y - boxBottom - 160 - detailPad) / rowCount));
      detailH = rowCount * rowH + detailPad;
    }
    var boxTop = y;
    var split = MARGIN + inner * 0.592;
    var detailSplit = MARGIN + 214;
    var detailTop = boxBottom + detailH;
    var floorBox = {
      x: MARGIN + 8,
      y: detailTop + 16,
      w: split - MARGIN - 16,
      h: Math.max(40, boxTop - detailTop - 28)
    };
    var fitted = drawFittedImage(page, data.floorImage, floorBox);
    if (fitted && data.drawMarks) drawMarks(page, fitted, data.marks, data.markSize, color, data.markLayerWidth);
    if (!data.floorImage) {
      var empty = '間取図なし';
      drawText(page, fonts, empty, floorBox.x + (floorBox.w - textWidth(fonts, empty, 11)) / 2, floorBox.y + floorBox.h / 2, 11, muted);
    }
    var rightX = split + 8;
    var rightW = PAGE_W - MARGIN - rightX - 8;
    function centerHead(text, yy) {
      var w = trackedWidth(fonts, text, 11, 0.2);
      drawTracked(page, fonts, text, rightX + Math.max(0, (rightW - w) / 2), yy, 11, color, 0.2);
    }
    var ry = boxTop - 18;
    centerHead('白蟻被害', ry);
    ry -= 18;
    drawText(page, fonts, '被害', rightX, ry, 10, color);
    drawOptionRun(page, fonts, rightX + textWidth(fonts, '被害', 10) + 8, ry, 10, color, data.damageOptions, data.damageSelected);
    if (data.habitatOptions && data.habitatOptions.length) {
      ry -= 16;
      drawText(page, fonts, '生息状況', rightX, ry, 10, color);
      drawOptionRun(page, fonts, rightX + textWidth(fonts, '生息状況', 10) + 8, ry, 10, color, data.habitatOptions, data.habitatSelected);
    }
    ry -= 16;
    drawText(page, fonts, '種類', rightX, ry, 10, color);
    drawOptionRun(page, fonts, rightX + textWidth(fonts, '種類', 10) + 8, ry, 10, color, data.kindOptions, data.kindSelected);
    ry -= 12;
    rule(page, split, ry, PAGE_W - MARGIN, ry, color, 0.8);
    ry -= 16;
    centerHead('状況（被害程度）', ry);
    ry -= 16;
    var situation = wrapText(fonts, data.situation || '', 9, rightW);
    var maxLines = Math.max(1, Math.floor((ry - detailTop - 10) / 12));
    situation.slice(0, maxLines).forEach(function (line) {
      drawText(page, fonts, line, rightX, ry, 9, color);
      ry -= 12;
    });
    page.drawRectangle({
      x: MARGIN - 1,
      y: 0,
      width: inner + 2,
      height: detailTop,
      color: PDFLib.rgb(1, 1, 1)
    });
    boxOf(page, MARGIN, boxBottom, inner, boxTop - boxBottom, color);
    if (detailH) rule(page, MARGIN, detailTop, MARGIN + inner, detailTop, color, 0.8);
    rule(page, split, detailTop, split, boxTop, color, 0.8);
    if (detailH) rule(page, detailSplit, boxBottom, detailSplit, detailTop, color, 0.8);
    function paintUnit(unit, x, yy) {
      if (unit === '㎡') {
        drawText(page, fonts, 'm', x, yy, 9, color);
        drawText(page, fonts, '2', x + textWidth(fonts, 'm', 9) - 1, yy + 4, 6, color);
        return;
      }
      drawText(page, fonts, unit, x, yy, 9, color);
    }
    function paintRows(list, x, width) {
      list.forEach(function (row, index) {
        var rowY = detailTop - detailPad - index * rowH;
        var labelWidth = Math.max(52, textWidth(fonts, row.label, 9) + 4);
        drawText(page, fonts, row.label, x, rowY, 9, color);
        var textX = x + labelWidth;
        if (row.options && row.options.length) {
          var run = drawOptionRun(page, fonts, textX, rowY, 8.5, color, row.options, row.selected);
          if (row.extra && row.extra.options && row.extra.options.length) {
            run = drawOptionRun(page, fonts, run + 5, rowY, 8.5, color, row.extra.options, row.extra.selected);
          }
          if (row.suffix) drawText(page, fonts, row.suffix, run + 3, rowY, 8.5, color);
        } else {
          var unit = row.unit || '';
          var unitWidth = unit === '㎡' ? 16 : (unit ? textWidth(fonts, unit, 9) + 4 : 0);
          var lineEnd = Math.min(x + width - 10 - unitWidth, textX + 78);
          var value = wrapText(fonts, row.value, 9, Math.max(12, lineEnd - textX - 4))[0] || '';
          drawText(page, fonts, value, textX, rowY, 9, color);
          dots(page, textX, rowY - 2, lineEnd, muted);
          if (unit) paintUnit(unit, lineEnd + 4, rowY);
        }
        if (index < list.length - 1) {
          dots(page, x - 2, rowY - 8, x + width - 8, PDFLib.rgb(0.75, 0.75, 0.75));
        }
      });
    }
    if (detailH) {
      paintRows(leftRows, MARGIN + 8, detailSplit - MARGIN - 10);
      paintRows(rightRows, detailSplit + 8, PAGE_W - MARGIN - detailSplit - 10);
    }
    var company = data.company || '';
    var companyW = trackedWidth(fonts, company, 12, 0.12);
    drawTracked(page, fonts, company, (PAGE_W - companyW) / 2, 26, 12, color, 0.12);
    var staffLabel = '担当';
    var staffX = PAGE_W - MARGIN - 92;
    drawText(page, fonts, staffLabel, staffX, 26, 11, color);
    dots(page, staffX + textWidth(fonts, staffLabel, 11) + 4, 24, PAGE_W - MARGIN, muted);
    if (data.staff) drawText(page, fonts, data.staff, staffX + textWidth(fonts, staffLabel, 11) + 6, 26, 11, color);
  }

  function drawPhotoMeta(page, fonts, data, color, muted, top) {
    var x = MARGIN;
    var w = PAGE_W - MARGIN * 2;
    var labelW = 74;
    var row1 = 22;
    var row2 = 22;
    var row3 = 36;
    var height = row1 + row2 + row3;
    var bottom = top - height;
    boxOf(page, x, bottom, w, height, color);
    rule(page, x + labelW, bottom, x + labelW, top, color, 0.8);
    rule(page, x, top - row1, x + w, top - row1, color, 0.8);
    rule(page, x, top - row1 - row2, x + w, top - row1 - row2, color, 0.8);
    var y1 = top - 16;
    drawText(page, fonts, '点検日時', x + 6, y1, 11, color);
    drawText(page, fonts, data.date || '', x + labelW + 8, y1, 12, color);
    dots(page, x + labelW + 8, y1 - 2, x + w - 8, muted);
    var y2 = top - row1 - 16;
    drawText(page, fonts, 'お名前', x + 6, y2, 11, color);
    var honor = '様邸';
    var honorW = textWidth(fonts, honor, 12);
    drawText(page, fonts, data.name || '', x + labelW + 8, y2, 12, color);
    dots(page, x + labelW + 8, y2 - 2, x + w - honorW - 18, muted);
    drawText(page, fonts, honor, x + w - honorW - 8, y2, 12, color);
    var y3 = top - row1 - row2 - 14;
    drawText(page, fonts, '住所', x + 6, y3 - 8, 11, color);
    var addressLines = wrapText(fonts, data.address || '', 12, w - labelW - 20).slice(0, 2);
    if (!addressLines.length) addressLines = [''];
    if (addressLines.length < 2) addressLines.push('');
    addressLines.forEach(function (line, index) {
      var lineY = y3 - index * 15;
      drawText(page, fonts, line, x + labelW + 8, lineY, 12, color);
      dots(page, x + labelW + 8, lineY - 2, x + w - 8, muted);
    });
    return bottom;
  }

  function drawPhotoPages(pdf, fonts, data, color, muted) {
    var placeholder = '箇所（例: 蟻道）';
    var photos = (data.photos || []).slice();
    while (photos.length < 4) photos.push({ caption: '', placeholder: placeholder, image: null });
    if (photos.length % 2) photos.push({ caption: '', placeholder: placeholder, image: null });
    var perPage = 4;
    var total = Math.ceil(photos.length / perPage);
    var pages = [];
    var pageNo;
    for (pageNo = 0; pageNo < total; pageNo++) {
      var page = pdf.addPage([PAGE_W, PAGE_H]);
      page.__fonts = fonts;
      lockPage(page);
      pages.push(page);
      var title = '現地状況写真';
      var titleSize = 16;
      var titleW = trackedWidth(fonts, title, titleSize, 0.4);
      drawTracked(page, fonts, title, (PAGE_W - titleW) / 2, PAGE_H - 36, titleSize, color, 0.4);
      var gridTop = PAGE_H - 50;
      if (pageNo === 0) gridTop = drawPhotoMeta(page, fonts, data, color, muted, PAGE_H - 54) - 6;
      var slice = photos.slice(pageNo * perPage, pageNo * perPage + perPage);
      var rowsOnPage = Math.ceil(slice.length / 2);
      var capH = 18;
      var last = pageNo === total - 1;
      var companyY = 18;
      var commentGap = 8;
      var minComment = 72;
      var floorY = last ? companyY + 20 + commentGap : MARGIN;
      var available = gridTop - floorY;
      var preferred = rowsOnPage * (capH + 150);
      var commentH = 0;
      var gridH;
      if (last) {
        if (available - preferred >= minComment) {
          gridH = preferred;
          commentH = available - preferred;
        } else {
          commentH = Math.min(minComment, Math.max(48, available * 0.22));
          gridH = Math.max(rowsOnPage * (capH + 80), available - commentH);
        }
      } else {
        gridH = available;
      }
      var gridBottom = gridTop - gridH;
      var cellW = (PAGE_W - MARGIN * 2) / 2;
      var cellH = gridH / rowsOnPage;
      boxOf(page, MARGIN, gridBottom, PAGE_W - MARGIN * 2, gridH, color);
      rule(page, MARGIN + cellW, gridBottom, MARGIN + cellW, gridTop, color, 0.8);
      var rowIndex;
      for (rowIndex = 1; rowIndex < rowsOnPage; rowIndex++) {
        var splitY = gridTop - rowIndex * cellH;
        rule(page, MARGIN, splitY, PAGE_W - MARGIN, splitY, color, 0.8);
      }
      slice.forEach(function (photo, i) {
        var col = i % 2;
        var row = Math.floor(i / 2);
        var x = MARGIN + col * cellW;
        var top = gridTop - row * cellH;
        rule(page, x, top - capH, x + cellW, top - capH, color, 0.8);
        var capText = photo.caption || photo.placeholder || placeholder;
        var capSize = 10;
        var capLines = wrapText(fonts, capText, capSize, cellW - 12).slice(0, 1);
        var capLine = capLines[0] || '';
        var capW = textWidth(fonts, capLine, capSize);
        drawText(page, fonts, capLine, x + (cellW - capW) / 2, top - 13, capSize, color);
        if (photo.image) {
          drawFittedImage(page, photo.image, {
            x: x + 8,
            y: top - cellH + 6,
            w: cellW - 16,
            h: cellH - capH - 12
          });
        }
      });
      if (last) {
        var commentBottom = companyY + 20;
        var commentTop = gridBottom - commentGap;
        if (commentTop - commentBottom > 24) {
          boxOf(page, MARGIN, commentBottom, PAGE_W - MARGIN * 2, commentTop - commentBottom, color);
          var commentLines = wrapText(fonts, data.photoComment || '', 10, PAGE_W - MARGIN * 2 - 16);
          var maxLines = Math.max(1, Math.floor((commentTop - commentBottom - 12) / 14));
          commentLines.slice(0, maxLines).forEach(function (line, lineIndex) {
            drawText(page, fonts, line, MARGIN + 8, commentTop - 16 - lineIndex * 14, 10, color);
          });
        }
        var company = data.company || '';
        var companyW = trackedWidth(fonts, company, 12, 0.08);
        drawTracked(page, fonts, company, PAGE_W - MARGIN - companyW, companyY, 12, color, 0.08);
      }
    }
    return pages;
  }

  function drawWork(pdf, fonts, page, data, color, muted) {
    var title = '施工報告書';
    drawText(page, fonts, title, (PAGE_W - textWidth(fonts, title, 18)) / 2, PAGE_H - 46, 18, color);
    drawText(page, fonts, data.date, PAGE_W - MARGIN - textWidth(fonts, data.date, 11), PAGE_H - 70, 11, color);
    var y = PAGE_H - 96;
    drawText(page, fonts, '氏名：' + (data.name || '') + ' 様', MARGIN, y, 12, color);
    y -= 16;
    var floorTop = y;
    var floorH = 340;
    boxOf(page, MARGIN, floorTop - floorH, PAGE_W - MARGIN * 2, floorH, color);
    drawText(page, fonts, '【見取図】', MARGIN + 8, floorTop - 16, 11, color);
    var floorBox = { x: MARGIN + 10, y: floorTop - floorH + 10, w: PAGE_W - MARGIN * 2 - 20, h: floorH - 32 };
    var fitted = drawFittedImage(page, data.floorImage, floorBox);
    if (fitted && data.drawMarks) drawMarks(page, fitted, data.marks, data.markSize, color, data.markLayerWidth);
    y = floorTop - floorH - 24;
    drawText(page, fonts, '工事スタッフのコメント', MARGIN, y, 10, color);
    y -= 14;
    wrapText(fonts, data.staffComment || '', 9, PAGE_W - MARGIN * 2).slice(0, 4).forEach(function (line) {
      drawText(page, fonts, line, MARGIN, y, 9, color);
      y -= 12;
    });
    y -= 8;
    drawText(page, fonts, '担当営業のコメント', MARGIN, y, 10, color);
    y -= 14;
    wrapText(fonts, data.salesComment || '', 9, PAGE_W - MARGIN * 2).slice(0, 4).forEach(function (line) {
      drawText(page, fonts, line, MARGIN, y, 9, color);
      y -= 12;
    });
    var company = data.company || '';
    drawText(page, fonts, company, MARGIN, 56, 11, color);
    if (data.sign) {
      wrapText(fonts, data.sign, 9, 260).slice(0, 3).forEach(function (line, index) {
        drawText(page, fonts, line, MARGIN, 42 - index * 12, 9, color);
      });
    }
    drawText(page, fonts, '工事担当　' + (data.builder || ''), PAGE_W / 2, 42, 10, color);
    drawText(page, fonts, '担当営業　' + (data.staff || ''), PAGE_W / 2, 26, 10, color);
  }

  function detailRows(root) {
    var grid = root && root.querySelector('.survey-paper-grid');
    if (!grid || grid.classList.contains('is-hidden')) return { show: false, rows: [] };
    function row(col, label, value, unit) {
      return { col: col, label: label, value: value || '', unit: unit || '', keep: col === 'left' };
    }
    function choiceRow(col, label, name, suffix, extraName) {
      var state = choiceState(root, name);
      var extra = extraName ? checkState(root, extraName) : null;
      return {
        col: col,
        label: label,
        value: state.selected || '',
        options: state.options,
        selected: state.hidden || !state.selected ? [] : [state.selected],
        suffix: state.hidden ? '' : (suffix || ''),
        extra: state.hidden ? null : extra,
        hidden: state.hidden
      };
    }
    var rows = [
      row('left', '面積', measureText('面積', fieldText(root, '面積')), '㎡'),
      row('left', '床高', (function () {
        var height = measureText('床高', fieldText(root, '床高'));
        return height ? '約　' + height : '約　40';
      })(), 'cm'),
      row('left', '築年', fieldText(root, '築年数'), '年'),
      row('left', '建物種別', fieldText(root, '建物種別')),
      row('left', '建物構造', fieldText(root, '建物構造')),
      choiceRow('right', '消毒歴', '消毒歴', yesSuffix(root, '消毒歴', fieldText(root, '他社_年前') ? '　他社（' + fieldText(root, '他社_年前') + '）年前' : '')),
      choiceRow('right', '井戸', '井戸'),
      (function () {
        var checks = checkState(root, '床下');
        if (!checks.options.length) return choiceRow('right', '床下', '床下');
        var input = root.querySelector('input[data-check="床下"]');
        var item = input && input.closest && input.closest('.survey-paper-item');
        var hidden = !!(item && item.classList.contains('is-detail-hidden'));
        return {
          col: 'right',
          label: '床下',
          value: '',
          options: checks.options,
          selected: hidden ? [] : checks.selected,
          suffix: '',
          extra: null,
          hidden: hidden
        };
      })(),
      choiceRow('right', '池', '池'),
      choiceRow('right', '動物', '動物', fieldText(root, '動物その他') ? '　' + fieldText(root, '動物その他') : '', '動物種類'),
      choiceRow('right', 'はつり', 'はつり', yesSuffix(root, 'はつり', fieldText(root, 'はつり箇所') ? '　（' + fieldText(root, 'はつり箇所') + '）箇所' : '')),
      choiceRow('right', 'ねがらみ', 'ねがらみ'),
      choiceRow('right', '害虫', '害虫', yesSuffix(root, '害虫', fieldText(root, '害虫内容') ? '　' + fieldText(root, '害虫内容') : '')),
      choiceRow('right', '換気', '換気'),
      choiceRow('right', 'カビ', 'カビ'),
      choiceRow('right', '土壌の湿気', '土壌の湿気'),
      choiceRow('right', '水漏れ', '水漏れ')
    ];
    rows = rows.filter(function (item) {
      if (item.hidden) return false;
      if (item.keep) return true;
      if (item.options && item.options.length) return true;
      return !!item.value;
    });
    return { show: true, rows: rows };
  }

  function collectSurvey(root, opts) {
    var floor = root && root.querySelector('#paper-floor-img');
    var layer = root && root.querySelector('.floor-mark-layer');
    var details = detailRows(root);
    return {
      date: dateText(root),
      name: fieldText(root, '顧客名'),
      tel: fieldText(root, '電話番号'),
      address: fieldText(root, '顧客住所'),
      damageOptions: choiceState(root, '被害有無').options,
      damageSelected: (function () {
        var state = choiceState(root, '被害有無');
        return state.selected ? [state.selected] : [];
      })(),
      habitatOptions: choiceState(root, '生息状況').options,
      habitatSelected: (function () {
        var state = choiceState(root, '生息状況');
        return state.selected ? [state.selected] : [];
      })(),
      kindOptions: checkState(root, '種類').options,
      kindSelected: checkState(root, '種類').selected,
      situation: fieldText(root, '状況_被害程度'),
      company: companyText(root),
      staff: fieldText(root, '担当者名'),
      showDetail: details.show,
      details: details.rows,
      floorEl: floor,
      drawMarks: !!(layer && !layer.hidden && opts.marks && opts.marks.length),
      marks: opts.marks || [],
      markSize: opts.markSize || 3,
      markLayerWidth: layer && (layer.clientWidth || layer.offsetWidth) || 0
    };
  }

  function collectPhotos(root) {
    var photos = [];
    if (!root) return photos;
    root.querySelectorAll('.photo-cell').forEach(function (cell) {
      var cap = cell.querySelector('[data-cap]');
      var img = cell.querySelector('img');
      var caption = cap ? (cap.value || '') : '';
      var placeholder = cap ? (cap.getAttribute('placeholder') || '箇所（例: 蟻道）') : '箇所（例: 蟻道）';
      var hasImage = img && img.getAttribute('src') && img.naturalWidth && img.style.display !== 'none';
      photos.push({ caption: caption, placeholder: placeholder, img: hasImage ? img : null });
    });
    return photos;
  }

  function collectWork(root, opts) {
    var sign = root && root.querySelector('.work-sign-company');
    var sales = root && root.querySelector('.work-sales');
    var builder = root && root.querySelector('.js-builder');
    var floor = root && root.querySelector('#work-floor-img');
    var layer = document.querySelector('#survey-root .survey-sheet[data-sheet="survey"] .floor-mark-layer');
    return {
      date: dateText(root),
      name: fieldText(root, '顧客名'),
      company: companyText(root),
      staff: fieldText(root, '担当者名'),
      staffComment: fieldText(root, '特記事項'),
      salesComment: sales ? (sales.textContent || '').trim() : '',
      sign: sign ? (sign.innerText || '').replace(/\n{2,}/g, '\n').trim() : '',
      builder: builder ? (builder.textContent || '').trim() : '',
      floorEl: floor,
      drawMarks: !!(layer && !layer.hidden && opts.marks && opts.marks.length),
      marks: opts.marks || [],
      markSize: opts.markSize || 3,
      markLayerWidth: layer && (layer.clientWidth || layer.offsetWidth) || 0
    };
  }

  function surveyBuildIosPdf(opts) {
    opts = opts || {};
    if (!global.PDFLib || !global.fontkit) return Promise.reject(new Error('pdf'));
    if (!global.SURVEY_IOS_FONT) return Promise.reject(new Error('font'));
    var sheets = opts.batch ? ['survey', 'photo'] : [opts.sheet || 'survey'];
    var surveyRoot = sheetEl('survey');
    var photoRoot = sheetEl('photo');
    var workRoot = sheetEl('work');
    var survey = collectSurvey(surveyRoot, opts);
    var work = collectWork(workRoot, opts);
    var photoItems = collectPhotos(photoRoot);
    var pdf = null;
    var fonts = null;
    return PDFLib.PDFDocument.create().then(function (doc) {
      pdf = doc;
      pdf.registerFontkit(global.fontkit);
      return Promise.all([
        pdf.embedFont(bytesFromBase64(global.SURVEY_IOS_FONT.font || global.SURVEY_IOS_FONT.jp), { subset: true }),
        imageBytes(survey.floorEl),
        imageBytes(work.floorEl),
        Promise.all(photoItems.map(function (item) { return imageBytes(item.img); }))
      ]);
    }).then(function (loaded) {
      fonts = { font: loaded[0] };
      return Promise.all([
        embedImage(pdf, loaded[1]),
        embedImage(pdf, loaded[2]),
        Promise.all(loaded[3].map(function (bytes) { return embedImage(pdf, bytes); }))
      ]);
    }).then(function (images) {
      var color = PDFLib.rgb(0.1, 0.1, 0.1);
      var muted = PDFLib.rgb(0.35, 0.35, 0.35);
      survey.floorImage = images[0];
      work.floorImage = images[1];
      var photoData = {
        date: dateText(photoRoot),
        name: fieldText(photoRoot, '顧客名'),
        address: fieldText(photoRoot, '顧客住所'),
        company: companyText(photoRoot),
        photoComment: fieldText(photoRoot, '対策_ご提案'),
        photos: photoItems.map(function (item, index) {
          return { caption: item.caption, placeholder: item.placeholder, image: images[2][index] };
        })
      };
      sheets.forEach(function (name) {
        if (name === 'survey') {
          var page = pdf.addPage([PAGE_W, PAGE_H]);
          page.__fonts = fonts;
          lockPage(page);
          drawSurvey(pdf, fonts, page, survey, color, muted);
        } else if (name === 'photo') {
          drawPhotoPages(pdf, fonts, photoData, color, muted);
        } else if (name === 'work') {
          var workPage = pdf.addPage([PAGE_W, PAGE_H]);
          workPage.__fonts = fonts;
          lockPage(workPage);
          drawWork(pdf, fonts, workPage, work, color, muted);
        }
      });
      if (!pdf.getPageCount()) pdf.addPage([PAGE_W, PAGE_H]);
      return pdf.save();
    }).then(function (bytes) {
      return new Blob([bytes], { type: 'application/pdf' });
    });
  }

  global.surveyBuildIosPdf = surveyBuildIosPdf;
  global.surveyFloorStamps = FLOOR_STAMPS;
  global.surveyPaintFloorStamp = paintFloorStamp;
})(window);
