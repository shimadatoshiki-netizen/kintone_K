(function (root) {
  'use strict';

  var FP = root.SurveyFloorplan = root.SurveyFloorplan || {};

  FP.ROOM_WORDS = {
    'ト': ['トイレ', 'トランクルーム'],
    'セ': ['洗面所', '洗面脱衣室', '洗濯室', '洗面脱衣'],
    'フ': ['風呂', '吹き抜け', '仏間'],
    'キ': ['キッチン', '客間', '子供部屋'],
    'ヨ': ['洋室', '浴室'],
    'ワ': ['和室', 'ワークスペース'],
    'ロ': ['廊下'],
    'イ': ['居間'],
    'せ': ['洗面所', '洗面脱衣室', '洗濯室', '洗面脱衣'],
    'と': ['トイレ', '物置'],
    'ふ': ['風呂', '吹き抜け', '仏間'],
    'き': ['キッチン', '客間', '子供部屋'],
    'よ': ['洋室', '浴室'],
    'わ': ['和室', 'ワークスペース'],
    'し': ['寝室', '食堂', '書斎', '収納'],
    'り': ['リビング', 'リビングダイニング'],
    'べ': ['ベランダ', 'バルコニー'],
    'だ': ['ダイニング', '脱衣室'],
    '玄': ['玄関', '玄関ホール'],
    'い': ['居間'],
    'さ': ['サンルーム'],
    '納': ['納戸'],
    '階': ['階段'],
    'ろ': ['廊下'],
    'ゆ': ['ユーティリティ'],
    'お': ['押し入れ']
  };

  FP.wordsForInitial = function (initial) {
    var words = FP.ROOM_WORDS[initial];
    return words ? words.slice() : [];
  };

  FP.initialForWord = function (word) {
    var key;
    var i;
    for (key in FP.ROOM_WORDS) {
      if (!Object.prototype.hasOwnProperty.call(FP.ROOM_WORDS, key)) continue;
      var list = FP.ROOM_WORDS[key];
      for (i = 0; i < list.length; i++) {
        if (list[i] === word) return key;
      }
    }
    return word ? String(word).charAt(0) : '';
  };

  FP.hitLabel = function (page, point) {
    var faces = FP.detectFaces(FP.visibleWalls(page));
    var pairs = FP.matchRooms(page.rooms || [], faces);
    var best = null;
    var bestD = Infinity;
    var i;
    for (i = 0; i < pairs.length; i++) {
      var room = pairs[i].room;
      var face = pairs[i].face;
      if (!room || !room.name || !face || !FP.layerShows(page, room)) continue;
      var y = face.cy - (page.areaVisible ? 90 : 0);
      var dx = Math.abs(point.x - face.cx);
      var dy = Math.abs(point.y - y);
      if (dx <= Math.max(240, String(room.name).length * 160) && dy <= 240 && dx + dy < bestD) {
        bestD = dx + dy;
        best = { kind: 'room', x: face.cx, y: y, word: room.name };
      }
    }
    for (i = 0; i < (page.texts || []).length; i++) {
      var text = page.texts[i];
      if (!text || !text.text || !FP.layerShows(page, text)) continue;
      dx = Math.abs(point.x - text.x);
      dy = Math.abs(point.y - text.y);
      if (dx <= Math.max(240, String(text.text).length * 160) && dy <= 240 && dx + dy < bestD) {
        bestD = dx + dy;
        best = { kind: 'text', x: text.x, y: text.y, word: text.text, textId: text.id };
      }
    }
    return best;
  };

  function dist(a, b) {
    var dx = a.x - b.x;
    var dy = a.y - b.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function bounds(stroke) {
    var minX = Infinity;
    var minY = Infinity;
    var maxX = -Infinity;
    var maxY = -Infinity;
    var i;
    for (i = 0; i < stroke.length; i++) {
      if (stroke[i].x < minX) minX = stroke[i].x;
      if (stroke[i].y < minY) minY = stroke[i].y;
      if (stroke[i].x > maxX) maxX = stroke[i].x;
      if (stroke[i].y > maxY) maxY = stroke[i].y;
    }
    return {
      minX: minX,
      minY: minY,
      maxX: maxX,
      maxY: maxY,
      w: Math.max(0, maxX - minX),
      h: Math.max(0, maxY - minY),
      cx: (minX + maxX) / 2,
      cy: (minY + maxY) / 2
    };
  }

  function pathLength(stroke) {
    var total = 0;
    var i;
    for (i = 1; i < stroke.length; i++) total += dist(stroke[i - 1], stroke[i]);
    return total;
  }

  function dirOf(dx, dy) {
    var ax = Math.abs(dx);
    var ay = Math.abs(dy);
    if (ax < 0.01 && ay < 0.01) return '';
    if (ax >= ay * 1.8) return 'H';
    if (ay >= ax * 1.8) return 'V';
    return dx * dy >= 0 ? 'B' : 'S';
  }

  function resample(stroke, step) {
    var out = [{ x: stroke[0].x, y: stroke[0].y }];
    var acc = 0;
    var i;
    for (i = 1; i < stroke.length; i++) {
      var a = stroke[i - 1];
      var b = stroke[i];
      var seg = dist(a, b);
      if (seg < 0.0001) continue;
      var pos = 0;
      while (pos < seg - 0.0001) {
        var need = step - acc;
        if (pos + need <= seg + 0.0001) {
          pos += need;
          if (pos > seg) pos = seg;
          var t = pos / seg;
          out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
          acc = 0;
        } else {
          acc += seg - pos;
          break;
        }
      }
    }
    var last = stroke[stroke.length - 1];
    if (dist(out[out.length - 1], last) > step * 0.4) out.push({ x: last.x, y: last.y });
    return out;
  }

  function analyzeStroke(stroke, minRun) {
    var len = pathLength(stroke);
    var step = Math.max(6, Math.min(len / 14, minRun * 0.4));
    var pts = resample(stroke, step);
    var look = Math.max(1, Math.round(minRun / Math.max(step, 1)));
    var runs = [];
    var box = bounds(stroke);
    if (pts.length < 2) return { stroke: stroke, box: box, len: len, runs: [] };
    var current = '';
    var start = 0;
    function push(from, to, dir) {
      if (!dir || to <= from) return;
      var slice = pts.slice(from, to + 1);
      var runLen = pathLength(slice);
      if (runLen < minRun * 0.45) return;
      runs.push({ dir: dir, pts: slice, box: bounds(slice), len: runLen });
    }
    var i;
    for (i = 0; i < pts.length; i++) {
      var j0 = Math.max(0, i - look);
      var j1 = Math.min(pts.length - 1, i + look);
      var dir = dirOf(pts[j1].x - pts[j0].x, pts[j1].y - pts[j0].y);
      if (!dir) continue;
      if (!current) {
        current = dir;
        start = i;
        continue;
      }
      if (dir !== current) {
        push(start, Math.max(start + 1, i), current);
        current = dir;
        start = i;
      }
    }
    push(start, pts.length - 1, current);
    var merged = [];
    for (i = 0; i < runs.length; i++) {
      var prev = merged[merged.length - 1];
      if (prev && prev.dir === runs[i].dir) {
        prev.pts = prev.pts.concat(runs[i].pts);
        prev.box = bounds(prev.pts);
        prev.len += runs[i].len;
      } else {
        merged.push(runs[i]);
      }
    }
    return { stroke: stroke, box: box, len: len, runs: merged };
  }

  function majorDirs(item) {
    var map = {};
    var i;
    for (i = 0; i < item.runs.length; i++) {
      if (item.runs[i].len < item.len * 0.2) continue;
      map[item.runs[i].dir] = true;
    }
    return map;
  }

  function hasDir(item, dir) {
    return !!majorDirs(item)[dir];
  }

  function onlyDirs(item, allowed) {
    var map = majorDirs(item);
    var key;
    for (key in map) {
      if (!Object.prototype.hasOwnProperty.call(map, key)) continue;
      if (allowed.indexOf(key) < 0) return false;
    }
    return true;
  }

  function crossesThrough(pts, bar, tol) {
    var y = bar.box.cy;
    var above = false;
    var below = false;
    var i;
    for (i = 0; i < pts.length; i++) {
      if (pts[i].y < y - 6) above = true;
      if (pts[i].y > y + 6) below = true;
    }
    if (!above || !below) return false;
    for (i = 1; i < pts.length; i++) {
      var a = pts[i - 1];
      var b = pts[i];
      if ((a.y - y) * (b.y - y) > 0) continue;
      var dy = b.y - a.y;
      var t = Math.abs(dy) < 0.001 ? 0 : (y - a.y) / dy;
      if (t < 0) t = 0;
      if (t > 1) t = 1;
      var x = a.x + (b.x - a.x) * t;
      if (x >= bar.box.minX - tol && x <= bar.box.maxX + tol) return true;
    }
    return false;
  }

  function barsOf(items) {
    var list = [];
    var i;
    for (i = 0; i < items.length; i++) {
      if (hasDir(items[i], 'H') && onlyDirs(items[i], ['H'])) list.push(items[i]);
    }
    list.sort(function (a, b) { return a.box.cy - b.box.cy; });
    return list;
  }

  function separated(list, gap) {
    var out = [];
    var i;
    for (i = 0; i < list.length; i++) {
      if (!out.length || list[i].box.cy - out[out.length - 1].box.cy >= gap) out.push(list[i]);
    }
    return out;
  }

  function overlapX(a, b) {
    return Math.min(a.box.maxX, b.box.maxX) - Math.max(a.box.minX, b.box.minX);
  }

  function horizLevels(items, size) {
    var runs = [];
    var i;
    var j;
    for (i = 0; i < items.length; i++) {
      for (j = 0; j < items[i].runs.length; j++) {
        var run = items[i].runs[j];
        if (run.dir !== 'H') continue;
        if (run.box.w < size * 0.22) continue;
        if (run.len < items[i].len * 0.16) continue;
        runs.push(run);
      }
    }
    runs.sort(function (a, b) { return a.box.cy - b.box.cy; });
    return separated(runs, size * 0.1);
  }

  function matchYo(items, size, tol) {
    if (items.length < 3 || items.length > 4) return false;
    var bars = horizLevels(items, size);
    if (bars.length !== 3) return false;
    if (overlapX(bars[0], bars[1]) < size * 0.18) return false;
    if (overlapX(bars[1], bars[2]) < size * 0.18) return false;
    var cloud = [];
    var i;
    var j;
    for (i = 0; i < items.length; i++) cloud = cloud.concat(items[i].stroke);
    var box = bounds(cloud);
    for (i = 0; i < items.length; i++) {
      for (j = 0; j < items[i].runs.length; j++) {
        var run = items[i].runs[j];
        if (run.dir !== 'V' || run.box.h < size * 0.12) continue;
        if (run.box.cx >= box.minX + box.w * 0.55) return true;
      }
      var hits = 0;
      if (!hasDir(items[i], 'V')) continue;
      for (j = 0; j < bars.length; j++) {
        if (crossesThrough(items[i].stroke, bars[j], tol)) hits += 1;
      }
      if (hits >= 2) return true;
    }
    return false;
  }

  function matchKi(items, size, tol) {
    if (items.length !== 3) return false;
    var bars = separated(barsOf(items), size * 0.12);
    if (bars.length !== 2) return false;
    if (overlapX(bars[0], bars[1]) < size * 0.25) return false;
    var stem = null;
    var i;
    for (i = 0; i < items.length; i++) {
      if (items[i] === bars[0] || items[i] === bars[1]) continue;
      stem = items[i];
    }
    if (!stem) return false;
    var dirs = majorDirs(stem);
    if (!(dirs.V || dirs.B || dirs.S)) return false;
    return crossesThrough(stem.stroke, bars[0], tol) && crossesThrough(stem.stroke, bars[1], tol);
  }

  function sideRuns(items) {
    var horiz = [];
    var vert = [];
    var i;
    var j;
    for (i = 0; i < items.length; i++) {
      for (j = 0; j < items[i].runs.length; j++) {
        var run = items[i].runs[j];
        if (run.len < items[i].len * 0.18 && run.len < 40) continue;
        if (run.dir === 'H') horiz.push(run);
        if (run.dir === 'V') vert.push(run);
      }
    }
    return { horiz: horiz, vert: vert };
  }

  function matchRo(items, size) {
    if (!items.length || items.length > 4) return false;
    var sides = sideRuns(items);
    var box = bounds(items.reduce(function (pts, item) { return pts.concat(item.stroke); }, []));
    var top = false;
    var bottom = false;
    var left = false;
    var right = false;
    var i;
    for (i = 0; i < sides.horiz.length; i++) {
      var h = sides.horiz[i];
      if (h.box.w < size * 0.35) continue;
      if (h.box.cy <= box.minY + box.h * 0.28) top = true;
      if (h.box.cy >= box.maxY - box.h * 0.28) bottom = true;
    }
    for (i = 0; i < sides.vert.length; i++) {
      var v = sides.vert[i];
      if (v.box.h < size * 0.35) continue;
      if (v.box.cx <= box.minX + box.w * 0.32) left = true;
      if (v.box.cx >= box.maxX - box.w * 0.32) right = true;
    }
    return top && bottom && left && right;
  }

  function pointsIn(stroke, test) {
    var list = [];
    var i;
    for (i = 0; i < stroke.length; i++) {
      if (test(stroke[i])) list.push(stroke[i]);
    }
    return list;
  }

  function matchWaHook(item, size) {
    var box = item.box;
    if (box.w < size * 0.4 || box.h < size * 0.5) return false;
    var topPts = pointsIn(item.stroke, function (p) { return p.y <= box.minY + box.h * 0.32; });
    if (topPts.length < 2) return false;
    var topBox = bounds(topPts);
    if (topBox.w < box.w * 0.5) return false;
    var rightLow = false;
    var i;
    for (i = 0; i < item.stroke.length; i++) {
      var p = item.stroke[i];
      if (p.x >= box.minX + box.w * 0.58 && p.y >= box.minY + box.h * 0.7) rightLow = true;
    }
    if (!rightLow) return false;
    var leftPts = pointsIn(item.stroke, function (p) { return p.x <= box.minX + box.w * 0.24; });
    if (leftPts.length < 2) return false;
    var leftBox = bounds(leftPts);
    if (leftBox.h < Math.max(12, box.h * 0.05)) return false;
    if (leftBox.maxY > box.minY + box.h * 0.75) return false;
    var bottomPts = pointsIn(item.stroke, function (p) { return p.y >= box.maxY - box.h * 0.16; });
    if (bottomPts.length > 1 && bounds(bottomPts).w > box.w * 0.5) return false;
    return true;
  }

  function matchWa(items, size) {
    if (matchRo(items, size)) return false;
    if (items.length === 1) return matchWaHook(items[0], size);
    if (items.length < 2 || items.length > 3) return false;
    var sides = sideRuns(items);
    var box = bounds(items.reduce(function (pts, item) { return pts.concat(item.stroke); }, []));
    var top = false;
    var left = false;
    var right = false;
    var bottom = false;
    var i;
    for (i = 0; i < sides.horiz.length; i++) {
      var h = sides.horiz[i];
      if (h.box.w < size * 0.35) continue;
      if (h.box.cy <= box.minY + box.h * 0.32) top = true;
      if (h.box.cy >= box.maxY - box.h * 0.22) bottom = true;
    }
    for (i = 0; i < sides.vert.length; i++) {
      var v = sides.vert[i];
      if (v.box.cx <= box.minX + box.w * 0.35 && v.box.h >= size * 0.45) left = true;
      if (v.box.cx >= box.maxX - box.w * 0.35 && v.box.h >= size * 0.28) right = true;
    }
    if (top && left && right && !bottom) return true;
    var desc = false;
    for (i = 0; i < items.length; i++) {
      if ((hasDir(items[i], 'B') || hasDir(items[i], 'S') || hasDir(items[i], 'V')) && items[i].box.maxY >= box.minY + box.h * 0.7 && items[i].box.cx >= box.minX + box.w * 0.45) {
        desc = true;
      }
    }
    return top && left && desc && !bottom;
  }

  function matchSe(items, tol) {
    if (items.length !== 2) return false;
    var i;
    var k;
    for (i = 0; i < 2; i++) {
      var spine = items[i];
      var top = items[1 - i];
      if (!hasDir(spine, 'V')) continue;
      var spineH = null;
      for (k = 0; k < spine.runs.length; k++) {
        var run = spine.runs[k];
        if (run.dir !== 'H' || run.len < spine.len * 0.14) continue;
        if (run.box.cy < spine.box.minY + spine.box.h * 0.42) continue;
        if (!spineH || run.box.cy > spineH.box.cy) spineH = run;
      }
      if (!spineH) continue;
      var topH = null;
      for (k = 0; k < top.runs.length; k++) {
        if (top.runs[k].dir !== 'H' || top.runs[k].len < top.len * 0.16) continue;
        if (!topH || top.runs[k].box.cy < topH.box.cy) topH = top.runs[k];
      }
      if (!topH && top.box.w > top.box.h * 1.15) topH = { box: top.box };
      if (!topH) continue;
      if (spineH.box.cy <= topH.box.cy + Math.max(12, tol * 0.25)) continue;
      if (crossesThrough(spine.stroke, topH, tol)) return true;
    }
    return false;
  }

  function matchLegacySe(items) {
    if (items.length !== 3) return false;
    var horiz = 0;
    var vert = 0;
    var hook = 0;
    var i;
    for (i = 0; i < items.length; i++) {
      var dirs = majorDirs(items[i]);
      var pureH = dirs.H && !dirs.V && !dirs.B && !dirs.S;
      var pureV = dirs.V && !dirs.H && !dirs.B && !dirs.S;
      var start = items[i].stroke[0];
      var end = items[i].stroke[items[i].stroke.length - 1];
      var bent = end.y > start.y + 18 && end.x > start.x + 18 && !pureH && !pureV;
      if (pureH) horiz += 1;
      else if (pureV) vert += 1;
      else if (bent) hook += 1;
    }
    return horiz === 1 && vert === 1 && hook === 1;
  }

  function matchFu(items) {
    if (items.length !== 1) return false;
    var item = items[0];
    if (!hasDir(item, 'H')) return false;
    if (!(hasDir(item, 'B') || hasDir(item, 'S'))) return false;
    if (hasDir(item, 'V')) return false;
    return true;
  }

  function distPointSeg(p, a, b) {
    var dx = b.x - a.x;
    var dy = b.y - a.y;
    var len2 = dx * dx + dy * dy;
    if (len2 < 0.01) return dist(p, a);
    var t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
    if (t < 0) t = 0;
    if (t > 1) t = 1;
    return dist(p, { x: a.x + dx * t, y: a.y + dy * t });
  }

  function distToStroke(pt, stroke) {
    var best = Infinity;
    var i;
    for (i = 1; i < stroke.length; i++) {
      var gap = distPointSeg(pt, stroke[i - 1], stroke[i]);
      if (gap < best) best = gap;
    }
    return best;
  }

  function matchTo(items, size) {
    if (items.length !== 2) return false;
    var stem = items[0].box.h >= items[1].box.h ? items[0] : items[1];
    var cap = stem === items[0] ? items[1] : items[0];
    if (stem.box.h < stem.box.w * 1.5) return false;
    if (cap.box.w < cap.box.h * 1.2) return false;
    if (cap.len > stem.len * 1.15) return false;
    var tol = Math.max(24, size * 0.14);
    var ends = [cap.stroke[0], cap.stroke[cap.stroke.length - 1]];
    var touched = false;
    var i;
    for (i = 0; i < ends.length; i++) {
      if (distToStroke(ends[i], stem.stroke) <= tol) touched = true;
    }
    var crossed = crossesThrough(stem.stroke, cap, tol);
    var onTop = stem.box.minY <= cap.box.cy + tol * 0.35 &&
      stem.box.cx >= cap.box.minX - tol && stem.box.cx <= cap.box.maxX + tol;
    if (!touched && !crossed && !onTop) return false;
    if (cap.box.cy > stem.box.minY + stem.box.h * 0.62) return false;
    if (stem.box.maxY < cap.box.maxY + stem.box.h * 0.18) return false;
    return true;
  }

  function matchI(items) {
    if (items.length !== 2) return false;
    var stem = null;
    var slash = null;
    var i;
    for (i = 0; i < items.length; i++) {
      if (hasDir(items[i], 'V') && onlyDirs(items[i], ['V'])) stem = items[i];
      else if ((hasDir(items[i], 'B') || hasDir(items[i], 'S')) && !hasDir(items[i], 'H') && !hasDir(items[i], 'V')) slash = items[i];
    }
    if (!stem || !slash) return false;
    if (slash.len < stem.len * 0.45) return false;
    if (slash.box.h < stem.box.h * 0.35) return false;
    var overlap = Math.min(stem.box.maxY, slash.box.maxY) - Math.max(stem.box.minY, slash.box.minY);
    return overlap > stem.box.h * 0.2;
  }

  FP.recognizeInitial = function (strokes) {
    var raw = [];
    var i;
    for (i = 0; i < (strokes || []).length; i++) {
      var stroke = strokes[i];
      if (!stroke || stroke.length < 2) continue;
      raw.push(stroke);
    }
    if (!raw.length) return '';
    var cloud = [];
    for (i = 0; i < raw.length; i++) cloud = cloud.concat(raw[i]);
    var all = bounds(cloud);
    var size = Math.max(all.w, all.h);
    if (size < 36) return '';
    var minRun = Math.max(20, size * 0.1);
    var items = [];
    for (i = 0; i < raw.length; i++) {
      var len = pathLength(raw[i]);
      var box = bounds(raw[i]);
      if (len < minRun * 0.4 && box.w < minRun && box.h < minRun) continue;
      items.push(analyzeStroke(raw[i], minRun));
    }
    if (!items.length) return '';
    var tol = Math.max(18, size * 0.14);
    if (matchYo(items, size, tol)) return 'ヨ';
    if (matchKi(items, size, tol)) return 'キ';
    if (matchRo(items, size)) return 'ロ';
    if (matchWa(items, size)) return 'ワ';
    if (matchSe(items, tol) || matchLegacySe(items)) return 'セ';
    if (matchFu(items)) return 'フ';
    if (matchTo(items, size)) return 'ト';
    if (matchI(items)) return 'イ';
    return '';
  };
})(typeof window !== 'undefined' ? window : globalThis);
