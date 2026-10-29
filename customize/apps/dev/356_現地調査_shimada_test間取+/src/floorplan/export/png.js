(function (root) {
  'use strict';

  var FP = root.SurveyFloorplan = root.SurveyFloorplan || {};

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function markerSvg(parts) {
    var out = [];
    var i;
    var key;
    for (i = 0; i < (parts || []).length; i++) {
      var attrs = [];
      for (key in parts[i].attrs) {
        if (Object.prototype.hasOwnProperty.call(parts[i].attrs, key)) attrs.push(key + '="' + parts[i].attrs[key] + '"');
      }
      if (parts[i].text != null) out.push('<' + parts[i].tag + ' ' + attrs.join(' ') + '>' + esc(parts[i].text) + '</' + parts[i].tag + '>');
      else out.push('<' + parts[i].tag + ' ' + attrs.join(' ') + '/>');
    }
    return out.join('');
  }

  function formatArea(areaM2) {
    return (Math.round(areaM2 * 100) / 100).toFixed(2);
  }

  FP.formatArea = formatArea;

  FP.buildPlanSvg = function (doc) {
    var page = FP.activePage(doc);
    var drawWalls = FP.visibleSorted(page, page.walls);
    var drawTatami = FP.visibleSorted(page, page.tatami);
    var drawTexts = FP.visibleSorted(page, page.texts);
    var drawSymbols = FP.visibleSorted(page, page.symbols);
    var drawStrokes = FP.visibleSorted(page, page.strokes);
    var faces = FP.detectFaces(drawWalls);
    var pairs = FP.matchRooms(FP.visibleSorted(page, page.rooms), faces);
    var points = FP.pagePoints(page);
    var bounds = FP.boundsOf(points) || { minX: 0, minY: 0, maxX: 8000, maxY: 6000 };
    var pad = 500;
    var x = bounds.minX - pad;
    var y = bounds.minY - pad;
    var w = Math.max(1000, bounds.maxX - bounds.minX + pad * 2);
    var h = Math.max(1000, bounds.maxY - bounds.minY + pad * 2);
    var pxW = 1400;
    var pxH = Math.round(pxW * h / w);
    if (pxH > 1800) {
      pxH = 1800;
      pxW = Math.round(pxH * w / h);
    }

    var body = [];
    body.push('<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="#ffffff"/>');
    var i;
    for (i = 0; i < pairs.length; i++) {
      var face = pairs[i].face;
      var poly = face.points.map(function (p) { return p.x + ',' + p.y; }).join(' ');
      body.push('<polygon points="' + poly + '" fill="' + (FP.roomShadeFill(pairs[i].room && pairs[i].room.shade) || '#eef3f8') + '" stroke="none"/>');
    }
    for (i = 0; i < drawTatami.length; i++) {
      body.push(markerSvg(FP.paintTatami(drawTatami[i], '#333333')));
    }
    for (i = 0; i < drawWalls.length; i++) {
      var wall = drawWalls[i];
      body.push('<line x1="' + wall.x1 + '" y1="' + wall.y1 + '" x2="' + wall.x2 + '" y2="' + wall.y2 + '" stroke="#222222" stroke-width="90" stroke-linecap="square"/>');
    }
    for (i = 0; i < pairs.length; i++) {
      face = pairs[i].face;
      if (pairs[i].room && pairs[i].room.name) {
        body.push('<text x="' + face.cx + '" y="' + (face.cy - (page.areaVisible ? 80 : 0)) + '" text-anchor="middle" dominant-baseline="middle" font-size="280" fill="#222222" font-family="sans-serif">' + esc(pairs[i].room.name) + '</text>');
      }
      if (page.areaVisible) {
        body.push('<text x="' + face.cx + '" y="' + (face.cy + 180) + '" text-anchor="middle" dominant-baseline="middle" font-size="220" fill="#555555" font-family="sans-serif">' + formatArea(face.areaM2) + '㎡</text>');
      }
    }
    for (i = 0; i < drawTexts.length; i++) {
      var text = drawTexts[i];
      body.push('<text x="' + text.x + '" y="' + text.y + '" text-anchor="middle" dominant-baseline="middle" font-size="' + (text.sizeMm || 280) + '" fill="#222222" font-family="sans-serif">' + esc(text.text) + '</text>');
    }
    for (i = 0; i < drawSymbols.length; i++) {
      body.push(markerSvg(FP.paintMarker(drawSymbols[i], '#222222')));
    }
    for (i = 0; i < drawStrokes.length; i++) {
      body.push(markerSvg(FP.paintStroke(drawStrokes[i])));
    }

    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + pxW + '" height="' + pxH + '" viewBox="' + [x, y, w, h].join(' ') + '">' + body.join('') + '</svg>';
    return { svg: svg, width: pxW, height: pxH };
  };

  FP.svgToPngBlob = function (built) {
    return new Promise(function (resolve, reject) {
      var blob = new Blob([built.svg], { type: 'image/svg+xml;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var image = new Image();
      image.onload = function () {
        var canvas = document.createElement('canvas');
        canvas.width = built.width;
        canvas.height = built.height;
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        canvas.toBlob(function (png) {
          if (!png) reject(new Error('プレビュー画像を作れませんでした'));
          else resolve(png);
        }, 'image/png');
      };
      image.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('プレビュー画像を作れませんでした'));
      };
      image.src = url;
    });
  };
})(typeof window !== 'undefined' ? window : globalThis);
