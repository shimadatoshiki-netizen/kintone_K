(function (root) {
  'use strict';

  var FP = root.SurveyFloorplan = root.SurveyFloorplan || {};

  FP.dist = function (a, b) {
    var dx = a.x - b.x;
    var dy = a.y - b.y;
    return Math.sqrt(dx * dx + dy * dy);
  };

  FP.wallLength = function (wall) {
    return FP.dist({ x: wall.x1, y: wall.y1 }, { x: wall.x2, y: wall.y2 });
  };

  FP.snapGrid = function (value) {
    var grid = FP.GRID_MM;
    return Math.round(value / grid) * grid;
  };

  FP.gridStep = function (view) {
    var step = FP.GUIDE_MM;
    var span = view ? Math.max(view.w || 0, view.h || 0) : step;
    if (!isFinite(span) || span <= 0) span = step;
    while (span / step > 48) step *= 2;
    return step;
  };

  FP.snapGuide = function (value, step) {
    var grid = step || FP.GUIDE_MM;
    var nearest = Math.round(value / grid) * grid;
    if (Math.abs(value - nearest) <= grid * 0.36) return nearest;
    return Math.round(value);
  };

  function guideCorrection(values, grid, limit) {
    var best = 0;
    var bestAbs = limit + 1;
    var i;
    for (i = 0; i < values.length; i++) {
      var nearest = Math.round(values[i] / grid) * grid;
      var delta = nearest - values[i];
      var abs = Math.abs(delta);
      if (abs <= limit && abs < bestAbs) {
        best = delta;
        bestAbs = abs;
      }
    }
    return bestAbs <= limit ? best : 0;
  }

  function guideLines(values, correction, grid, limit) {
    var lines = [];
    var seen = {};
    var i;
    for (i = 0; i < values.length; i++) {
      var nearest = Math.round((values[i] + correction) / grid) * grid;
      if (Math.abs(values[i] + correction - nearest) > 0.5) continue;
      if (Math.abs(values[i] - nearest) > limit) continue;
      if (seen[nearest]) continue;
      seen[nearest] = 1;
      lines.push(nearest);
    }
    return lines;
  }

  FP.guideSnapDelta = function (points, dx, dy, step) {
    var grid = step || FP.GUIDE_MM;
    var limit = grid * 0.36;
    var xs = [];
    var ys = [];
    var i;
    for (i = 0; i < (points || []).length; i++) {
      xs.push(points[i].x + dx);
      ys.push(points[i].y + dy);
    }
    var cx = guideCorrection(xs, grid, limit);
    var cy = guideCorrection(ys, grid, limit);
    return {
      dx: dx + cx,
      dy: dy + cy,
      guides: {
        x: guideLines(xs, cx, grid, limit),
        y: guideLines(ys, cy, grid, limit)
      }
    };
  };

  FP.settlePoint = function (raw, vertices, step) {
    var hit = FP.nearestPoint(raw, vertices || [], FP.VERTEX_SNAP_MM);
    if (hit) return { x: hit.x, y: hit.y };
    return { x: FP.snapGuide(raw.x, step), y: FP.snapGuide(raw.y, step) };
  };

  FP.settleRect = function (a, b, vertices, step) {
    var p = FP.settlePoint(a, vertices, step);
    var q = FP.settlePoint(b, vertices, step);
    return { x1: p.x, y1: p.y, x2: q.x, y2: q.y };
  };

  function angleDeg(a, b) {
    return Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
  }

  function rayOffset(origin, dirDeg, point) {
    var rad = dirDeg * Math.PI / 180;
    var dx = point.x - origin.x;
    var dy = point.y - origin.y;
    return {
      along: dx * Math.cos(rad) + dy * Math.sin(rad),
      perp: Math.abs(-dx * Math.sin(rad) + dy * Math.cos(rad))
    };
  }

  function pointOnRay(origin, dirDeg, along) {
    var rad = dirDeg * Math.PI / 180;
    return {
      x: origin.x + Math.cos(rad) * along,
      y: origin.y + Math.sin(rad) * along
    };
  }

  function bendOf(origin, dirDeg, point) {
    var ray = rayOffset(origin, dirDeg, point);
    return {
      along: ray.along,
      perp: ray.perp,
      bend: ray.perp / Math.max(Math.abs(ray.along), 1)
    };
  }

  FP.advanceStroke = function (draft, point) {
    var last = draft.points[draft.points.length - 1];
    var gap = FP.PATH_POINT_GAP_MM || 900;
    draft.x = point.x;
    draft.y = point.y;
    if (FP.dist(last, point) < 30) return draft;
    if (draft.dir == null) {
      if (FP.dist(last, point) >= FP.PATH_ESTABLISH_MM) {
        draft.dir = angleDeg(last, point);
        draft.knee = pointOnRay(last, draft.dir, FP.dist(last, point));
      }
      return draft;
    }
    var ray = bendOf(last, draft.dir, point);
    if (ray.along < 40) return draft;
    if (ray.bend <= 0.2) {
      draft.knee = pointOnRay(last, draft.dir, ray.along);
      return draft;
    }
    if (ray.bend >= 0.38 && draft.knee && FP.dist(last, draft.knee) >= gap && FP.dist(draft.knee, point) >= gap * 0.55) {
      draft.points.push({ x: draft.knee.x, y: draft.knee.y });
      var origin = draft.points[draft.points.length - 1];
      draft.dir = FP.dist(origin, point) >= FP.PATH_ESTABLISH_MM ? angleDeg(origin, point) : null;
      draft.knee = draft.dir == null ? { x: point.x, y: point.y } : pointOnRay(origin, draft.dir, FP.dist(origin, point));
    }
    return draft;
  };

  function straightEnd(origin, dirDeg, tip) {
    if (dirDeg == null) return null;
    var ray = bendOf(origin, dirDeg, tip);
    if (ray.along < FP.MIN_WALL_MM || ray.bend > 0.2) return null;
    return pointOnRay(origin, dirDeg, ray.along);
  }

  FP.strokePreview = function (draft) {
    var seq = draft.points.map(function (p) { return { x: p.x, y: p.y }; });
    var last = seq[seq.length - 1];
    var tip = { x: draft.x, y: draft.y };
    var end = straightEnd(last, draft.dir, tip);
    if (end) {
      if (FP.dist(last, end) >= 1) seq.push(end);
      return seq;
    }
    if (draft.knee && FP.dist(last, draft.knee) >= 20 && FP.dist(draft.knee, tip) >= 20) {
      seq.push({ x: draft.knee.x, y: draft.knee.y });
      last = seq[seq.length - 1];
    }
    if (FP.dist(last, tip) >= 1) seq.push(tip);
    return seq;
  };

  FP.simplifyPath = function (points) {
    var gap = FP.PATH_POINT_GAP_MM || 900;
    if (!points || points.length < 3) return points || [];
    var out = [points[0]];
    var i;
    for (i = 1; i < points.length - 1; i++) {
      var prev = out[out.length - 1];
      var curr = points[i];
      var next = points[i + 1];
      var turn = headingDelta(angleDeg(prev, curr), angleDeg(curr, next));
      var dev = FP.distToSegment(curr, prev, next);
      if (FP.dist(prev, curr) < gap && turn < 42) continue;
      if (dev < Math.max(260, FP.dist(prev, next) * 0.14) && turn < 32) continue;
      out.push(curr);
    }
    out.push(points[points.length - 1]);
    return out;
  };

  FP.finishStroke = function (draft) {
    var points = draft.points.map(function (p) { return { x: p.x, y: p.y }; });
    var last = points[points.length - 1];
    var tip = { x: draft.x, y: draft.y };
    var end = straightEnd(last, draft.dir, tip);
    if (end) {
      if (FP.dist(last, end) >= FP.MIN_WALL_MM) points.push(end);
      return FP.simplifyPath(points);
    }
    if (draft.knee && FP.dist(last, draft.knee) >= FP.MIN_WALL_MM && FP.dist(draft.knee, tip) >= 40) {
      points.push({ x: draft.knee.x, y: draft.knee.y });
      last = points[points.length - 1];
    }
    if (FP.dist(last, tip) >= FP.MIN_WALL_MM) points.push(tip);
    return FP.simplifyPath(points);
  };

  function headingDelta(a, b) {
    var d = Math.abs(a - b) % 360;
    if (d > 180) d = 360 - d;
    return d;
  }

  FP.traceTip = function (draft) {
    var trace = (draft.trace || []).map(function (p) { return { x: p.x, y: p.y }; });
    var tip = { x: draft.x, y: draft.y };
    if (!trace.length || FP.dist(trace[trace.length - 1], tip) >= 8) trace.push(tip);
    return trace;
  };

  FP.isScrub = function (trace) {
    if (!trace || trace.length < 4) return false;
    var anchors = [trace[0]];
    var last = trace[0];
    var i;
    for (i = 1; i < trace.length; i++) {
      if (FP.dist(last, trace[i]) >= 70) {
        anchors.push(trace[i]);
        last = trace[i];
      }
    }
    if (anchors.length < 4) return false;
    var reversals = 0;
    var prev = angleDeg(anchors[0], anchors[1]);
    for (i = 2; i < anchors.length; i++) {
      var ang = angleDeg(anchors[i - 1], anchors[i]);
      if (headingDelta(prev, ang) >= 110) reversals += 1;
      prev = ang;
    }
    return reversals >= 2;
  };

  FP.scrubRadius = function (tolMm) {
    return Math.max(420, (tolMm || 120) * 2);
  };

  function nearTrace(point, trace, radius) {
    var i;
    if (FP.dist(point, trace[0]) <= radius) return true;
    for (i = 1; i < trace.length; i++) {
      if (FP.distToSegment(point, trace[i - 1], trace[i]) <= radius) return true;
    }
    return false;
  }

  function wallMask(wall, trace, radius) {
    var a = { x: wall.x1, y: wall.y1 };
    var b = { x: wall.x2, y: wall.y2 };
    var len = FP.dist(a, b);
    if (len < 1 || !trace || trace.length < 2) return null;
    var step = Math.max(24, Math.min(radius * 0.45, 70));
    var n = Math.max(2, Math.ceil(len / step));
    var keep = [];
    var hit = false;
    var i;
    for (i = 0; i <= n; i++) {
      var t = i / n;
      var p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      var gone = nearTrace(p, trace, radius);
      keep.push(!gone);
      if (gone) hit = true;
    }
    return { a: a, b: b, n: n, keep: keep, hit: hit };
  }

  function maskSpans(mask, keepValue) {
    var spans = [];
    var start = null;
    var i;
    for (i = 0; i <= mask.n; i++) {
      if (mask.keep[i] === keepValue) {
        if (start == null) start = i;
      } else if (start != null) {
        spans.push([start, i - 1]);
        start = null;
      }
    }
    if (start != null) spans.push([start, mask.n]);
    var segs = [];
    for (i = 0; i < spans.length; i++) {
      var t0 = spans[i][0] / mask.n;
      var t1 = spans[i][1] / mask.n;
      segs.push({
        x1: mask.a.x + (mask.b.x - mask.a.x) * t0,
        y1: mask.a.y + (mask.b.y - mask.a.y) * t0,
        x2: mask.a.x + (mask.b.x - mask.a.x) * t1,
        y2: mask.a.y + (mask.b.y - mask.a.y) * t1
      });
    }
    return segs;
  }

  function scrubHitLength(mask) {
    var spans = maskSpans(mask, false);
    var total = 0;
    var i;
    for (i = 0; i < spans.length; i++) {
      total += FP.dist({ x: spans[i].x1, y: spans[i].y1 }, { x: spans[i].x2, y: spans[i].y2 });
    }
    return total;
  }

  function wallScrubbed(wall, trace, radius) {
    var mask = wallMask(wall, trace, radius);
    if (!mask || !mask.hit) return false;
    var len = FP.dist(mask.a, mask.b);
    var hit = scrubHitLength(mask);
    return hit >= Math.min(len * 0.34, 700) || hit >= len * 0.72;
  }

  FP.scrubMarks = function (walls, trace, radius) {
    var marks = [];
    var i;
    for (i = 0; i < (walls || []).length; i++) {
      if (!wallScrubbed(walls[i], trace, radius)) continue;
      marks.push({
        x1: walls[i].x1,
        y1: walls[i].y1,
        x2: walls[i].x2,
        y2: walls[i].y2
      });
    }
    return marks;
  };

  FP.scrubWalls = function (walls, trace, radius) {
    var out = [];
    var changed = false;
    var i;
    for (i = 0; i < (walls || []).length; i++) {
      if (wallScrubbed(walls[i], trace, radius)) {
        changed = true;
        continue;
      }
      out.push(walls[i]);
    }
    return { walls: out, changed: changed };
  };

  FP.settlePath = function (points, vertices, step) {
    var settled = [];
    var i;
    var j;
    for (i = 0; i < points.length; i++) {
      var pool = (vertices || []).slice();
      for (j = 0; j < settled.length - 1; j++) pool.push(settled[j]);
      settled.push(FP.settlePoint(points[i], pool, step));
    }
    return settled;
  };

  FP.nearestPoint = function (point, points, radius) {
    var best = null;
    var bestD = radius;
    var i;
    for (i = 0; i < points.length; i++) {
      var d = FP.dist(point, points[i]);
      if (d <= bestD) {
        bestD = d;
        best = points[i];
      }
    }
    return best;
  };

  FP.snapFree = function (raw, vertices) {
    var hit = FP.nearestPoint(raw, vertices || [], FP.VERTEX_SNAP_MM);
    if (hit) return { x: hit.x, y: hit.y };
    return { x: FP.snapGrid(raw.x), y: FP.snapGrid(raw.y) };
  };

  FP.snapWallEnd = function (start, raw, vertices) {
    var hit = FP.nearestPoint(raw, vertices || [], FP.VERTEX_SNAP_MM);
    if (hit && FP.dist(hit, start) >= FP.MIN_WALL_MM) return { x: hit.x, y: hit.y };

    var dx = raw.x - start.x;
    var dy = raw.y - start.y;
    var deg = Math.abs(Math.atan2(dy, dx) * 180 / Math.PI);
    var axis = FP.AXIS_SNAP_DEG;
    var point;
    if (deg <= axis || deg >= 180 - axis) point = { x: FP.snapGrid(raw.x), y: start.y };
    else if (Math.abs(deg - 90) <= axis) point = { x: start.x, y: FP.snapGrid(raw.y) };
    else point = { x: FP.snapGrid(raw.x), y: FP.snapGrid(raw.y) };

    var hit2 = FP.nearestPoint(point, vertices || [], 150);
    if (hit2 && FP.dist(hit2, start) >= FP.MIN_WALL_MM) return { x: hit2.x, y: hit2.y };
    return point;
  };

  FP.distToSegment = function (point, a, b) {
    var dx = b.x - a.x;
    var dy = b.y - a.y;
    var len2 = dx * dx + dy * dy;
    if (len2 === 0) return FP.dist(point, a);
    var t = ((point.x - a.x) * dx + (point.y - a.y) * dy) / len2;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    return FP.dist(point, { x: a.x + t * dx, y: a.y + t * dy });
  };

  FP.pointOnSegment = function (point, a, b, eps) {
    var ab = FP.dist(a, b);
    if (ab <= eps) return FP.dist(point, a) <= eps;
    return Math.abs(FP.dist(a, point) + FP.dist(point, b) - ab) <= eps;
  };

  FP.segmentIntersection = function (a, b, c, d) {
    var rx = b.x - a.x;
    var ry = b.y - a.y;
    var sx = d.x - c.x;
    var sy = d.y - c.y;
    var denom = rx * sy - ry * sx;
    if (Math.abs(denom) < 1e-6) return null;
    var qpx = c.x - a.x;
    var qpy = c.y - a.y;
    var t = (qpx * sy - qpy * sx) / denom;
    var u = (qpx * ry - qpy * rx) / denom;
    if (t < -1e-4 || t > 1 + 1e-4 || u < -1e-4 || u > 1 + 1e-4) return null;
    return { x: a.x + t * rx, y: a.y + t * ry };
  };

  FP.signedArea = function (points) {
    var sum = 0;
    var i;
    for (i = 0; i < points.length; i++) {
      var j = (i + 1) % points.length;
      sum += points[i].x * points[j].y - points[j].x * points[i].y;
    }
    return sum / 2;
  };

  FP.polygonCentroid = function (points) {
    var area = FP.signedArea(points);
    if (Math.abs(area) < 1) {
      var sx = 0;
      var sy = 0;
      var i;
      for (i = 0; i < points.length; i++) {
        sx += points[i].x;
        sy += points[i].y;
      }
      return { x: sx / points.length, y: sy / points.length };
    }
    var cx = 0;
    var cy = 0;
    for (i = 0; i < points.length; i++) {
      var j = (i + 1) % points.length;
      var cross = points[i].x * points[j].y - points[j].x * points[i].y;
      cx += (points[i].x + points[j].x) * cross;
      cy += (points[i].y + points[j].y) * cross;
    }
    return { x: cx / (6 * area), y: cy / (6 * area) };
  };

  FP.pointInPoly = function (point, points) {
    var inside = false;
    var i;
    var j;
    for (i = 0, j = points.length - 1; i < points.length; j = i++) {
      var yi = points[i].y;
      var yj = points[j].y;
      var xi = points[i].x;
      var xj = points[j].x;
      var intersect = ((yi > point.y) !== (yj > point.y)) &&
        (point.x < (xj - xi) * (point.y - yi) / ((yj - yi) || 1e-9) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  };

  FP.boundsOf = function (points) {
    if (!points.length) return null;
    var minX = points[0].x;
    var minY = points[0].y;
    var maxX = points[0].x;
    var maxY = points[0].y;
    var i;
    for (i = 1; i < points.length; i++) {
      if (points[i].x < minX) minX = points[i].x;
      if (points[i].y < minY) minY = points[i].y;
      if (points[i].x > maxX) maxX = points[i].x;
      if (points[i].y > maxY) maxY = points[i].y;
    }
    return { minX: minX, minY: minY, maxX: maxX, maxY: maxY };
  };

  FP.pagePoints = function (page) {
    var points = [];
    var i;
    for (i = 0; i < page.walls.length; i++) {
      if (!FP.layerShows(page, page.walls[i])) continue;
      points.push({ x: page.walls[i].x1, y: page.walls[i].y1 });
      points.push({ x: page.walls[i].x2, y: page.walls[i].y2 });
    }
    for (i = 0; i < page.texts.length; i++) {
      if (!FP.layerShows(page, page.texts[i])) continue;
      points.push({ x: page.texts[i].x, y: page.texts[i].y });
    }
    for (i = 0; i < (page.symbols || []).length; i++) {
      var symbol = page.symbols[i];
      if (!FP.layerShows(page, symbol)) continue;
      if (symbol.kind === 'arrow') {
        points.push({ x: symbol.x1, y: symbol.y1 });
        points.push({ x: symbol.x2, y: symbol.y2 });
      } else if (isFinite(symbol.x) && isFinite(symbol.y)) {
        points.push({ x: symbol.x, y: symbol.y });
      }
    }
    for (i = 0; i < (page.strokes || []).length; i++) {
      if (!FP.layerShows(page, page.strokes[i])) continue;
      var strokePoints = page.strokes[i].points || [];
      var j;
      for (j = 0; j < strokePoints.length; j++) points.push(strokePoints[j]);
    }
    for (i = 0; i < (page.tatami || []).length; i++) {
      if (!FP.layerShows(page, page.tatami[i])) continue;
      var tatami = page.tatami[i];
      points.push({ x: tatami.x, y: tatami.y });
      points.push({ x: tatami.x + tatami.w, y: tatami.y + tatami.h });
    }
    for (i = 0; i < page.rooms.length; i++) {
      if (!FP.layerShows(page, page.rooms[i])) continue;
      points.push({ x: page.rooms[i].cx, y: page.rooms[i].cy });
    }
    return points;
  };

  FP.wallVertices = function (page, skipWallId) {
    var points = [];
    var i;
    for (i = 0; i < page.walls.length; i++) {
      if (!FP.layerShows(page, page.walls[i])) continue;
      if (page.walls[i].id === skipWallId) continue;
      points.push({ x: page.walls[i].x1, y: page.walls[i].y1 });
      points.push({ x: page.walls[i].x2, y: page.walls[i].y2 });
    }
    return points;
  };
})(typeof window !== 'undefined' ? window : globalThis);
