(function (root) {
  'use strict';

  var FP = root.SurveyFloorplan = root.SurveyFloorplan || {};

  function clusterPoints(points, eps) {
    var reps = [];
    function add(point) {
      var i;
      for (i = 0; i < reps.length; i++) {
        if (FP.dist(reps[i], point) <= eps) return reps[i];
      }
      var rep = { x: point.x, y: point.y, id: reps.length };
      reps.push(rep);
      return rep;
    }
    return { add: add, reps: reps };
  }

  FP.detectFaces = function (walls) {
    var eps = FP.POINT_MERGE_MM;
    var segments = [];
    var i;
    var j;
    var key;
    for (i = 0; i < (walls || []).length; i++) {
      var wall = walls[i];
      var a = { x: wall.x1, y: wall.y1 };
      var b = { x: wall.x2, y: wall.y2 };
      if (FP.dist(a, b) <= eps) continue;
      segments.push({ a: a, b: b });
    }
    if (segments.length < 3) return [];

    var bucket = clusterPoints([], eps);
    for (i = 0; i < segments.length; i++) {
      bucket.add(segments[i].a);
      bucket.add(segments[i].b);
      for (j = i + 1; j < segments.length; j++) {
        var hit = FP.segmentIntersection(segments[i].a, segments[i].b, segments[j].a, segments[j].b);
        if (hit) bucket.add(hit);
      }
    }

    var edgeSet = {};
    var edges = [];
    function addEdge(a, b) {
      if (!a || !b || a.id === b.id) return;
      if (FP.dist(a, b) <= eps) return;
      var lo = Math.min(a.id, b.id);
      var hi = Math.max(a.id, b.id);
      var key = lo + '-' + hi;
      if (edgeSet[key]) return;
      edgeSet[key] = 1;
      edges.push([lo, hi]);
    }

    for (i = 0; i < segments.length; i++) {
      var onSeg = [bucket.add(segments[i].a), bucket.add(segments[i].b)];
      for (j = 0; j < bucket.reps.length; j++) {
        if (FP.pointOnSegment(bucket.reps[j], segments[i].a, segments[i].b, eps)) onSeg.push(bucket.reps[j]);
      }
      var seen = {};
      var uniq = [];
      for (j = 0; j < onSeg.length; j++) {
        if (seen[onSeg[j].id]) continue;
        seen[onSeg[j].id] = 1;
        uniq.push(onSeg[j]);
      }
      var sx = segments[i].a.x;
      var sy = segments[i].a.y;
      var dx = segments[i].b.x - sx;
      var dy = segments[i].b.y - sy;
      uniq.sort(function (p, q) {
        return ((p.x - sx) * dx + (p.y - sy) * dy) - ((q.x - sx) * dx + (q.y - sy) * dy);
      });
      for (j = 0; j < uniq.length - 1; j++) addEdge(uniq[j], uniq[j + 1]);
    }

    var reps = bucket.reps;
    var adj = [];
    for (i = 0; i < reps.length; i++) adj.push([]);
    for (i = 0; i < edges.length; i++) {
      adj[edges[i][0]].push(edges[i][1]);
      adj[edges[i][1]].push(edges[i][0]);
    }
    function angle(from, to) {
      return Math.atan2(reps[to].y - reps[from].y, reps[to].x - reps[from].x);
    }
    for (i = 0; i < adj.length; i++) {
      adj[i].sort(function (u, v) { return angle(i, u) - angle(i, v); });
    }

    function nextVertex(prev, curr) {
      var list = adj[curr];
      var back = -1;
      for (var n = 0; n < list.length; n++) {
        if (list[n] === prev) back = n;
      }
      if (back < 0 || !list.length) return null;
      return list[(back + 1) % list.length];
    }

    var used = {};
    var faces = [];
    function walk(start, next) {
      var key0 = start + '>' + next;
      if (used[key0]) return;
      var poly = [start];
      var halves = [];
      var prev = start;
      var curr = next;
      var guard = 0;
      while (guard++ < 10000) {
        var half = prev + '>' + curr;
        if (used[half] || halves.indexOf(half) >= 0) return;
        halves.push(half);
        poly.push(curr);
        if (curr === start) break;
        var nxt = nextVertex(prev, curr);
        if (nxt == null) return;
        prev = curr;
        curr = nxt;
      }
      if (poly.length < 4 || poly[poly.length - 1] !== start) return;
      var n;
      for (n = 0; n < halves.length; n++) used[halves[n]] = 1;
      var points = [];
      for (n = 0; n < poly.length - 1; n++) points.push({ x: reps[poly[n]].x, y: reps[poly[n]].y });
      var signed = FP.signedArea(points);
      if (Math.abs(signed) <= 10000) return;
      var center = FP.polygonCentroid(points);
      faces.push({
        points: points,
        signed: signed,
        areaM2: Math.abs(signed) / 1000000,
        cx: center.x,
        cy: center.y
      });
    }

    for (i = 0; i < edges.length; i++) {
      walk(edges[i][0], edges[i][1]);
      walk(edges[i][1], edges[i][0]);
    }

    var byShape = {};
    for (i = 0; i < faces.length; i++) {
      var key = faces[i].points.map(function (p) {
        return Math.round(p.x) + ',' + Math.round(p.y);
      }).sort().join('|');
      if (!byShape[key] || faces[i].signed > byShape[key].signed) byShape[key] = faces[i];
    }
    var unique = [];
    for (key in byShape) {
      if (Object.prototype.hasOwnProperty.call(byShape, key)) unique.push(byShape[key]);
    }
    var minimal = unique.filter(function (face) {
      var n;
      for (n = 0; n < unique.length; n++) {
        var other = unique[n];
        if (other === face) continue;
        if (other.areaM2 >= face.areaM2 - 0.001) continue;
        if (FP.pointInPoly({ x: other.cx, y: other.cy }, face.points)) return false;
      }
      return true;
    });
    return minimal.map(function (face) {
      return { points: face.points, areaM2: face.areaM2, cx: face.cx, cy: face.cy };
    });
  };

  FP.matchRooms = function (rooms, faces) {
    var used = {};
    var result = [];
    var i;
    var r;
    for (i = 0; i < faces.length; i++) {
      var face = faces[i];
      var best = null;
      var bestD = Infinity;
      for (r = 0; r < rooms.length; r++) {
        var room = rooms[r];
        if (used[room.id]) continue;
        if (!FP.pointInPoly({ x: room.cx, y: room.cy }, face.points)) continue;
        var d = FP.dist({ x: room.cx, y: room.cy }, { x: face.cx, y: face.cy });
        if (d < bestD) {
          bestD = d;
          best = room;
        }
      }
      if (!best) {
        for (r = 0; r < rooms.length; r++) {
          room = rooms[r];
          if (used[room.id]) continue;
          d = FP.dist({ x: room.cx, y: room.cy }, { x: face.cx, y: face.cy });
          if (d < 800 && d < bestD) {
            bestD = d;
            best = room;
          }
        }
      }
      if (best) used[best.id] = 1;
      result.push({ face: face, room: best });
    }
    return result;
  };

  FP.syncRoomAnchors = function (page) {
    var faces = FP.detectFaces(page.walls);
    var pairs = FP.matchRooms(page.rooms || [], faces);
    var kept = [];
    var i;
    for (i = 0; i < pairs.length; i++) {
      var pair = pairs[i];
      if (!pair.room || !pair.face || (!pair.room.name && !FP.roomShadeFill(pair.room.shade))) continue;
      if (Math.abs(pair.room.cx - pair.face.cx) > 0.5) pair.room.cx = pair.face.cx;
      if (Math.abs(pair.room.cy - pair.face.cy) > 0.5) pair.room.cy = pair.face.cy;
      kept.push(pair.room);
    }
    page.rooms = kept;
    return faces;
  };

  FP.totalAreaM2 = function (faces) {
    var sum = 0;
    var i;
    for (i = 0; i < faces.length; i++) sum += faces[i].areaM2;
    return sum;
  };

  FP.faceAt = function (page, point) {
    var faces = FP.detectFaces(FP.visibleWalls(page));
    var best = null;
    var i;
    for (i = 0; i < faces.length; i++) {
      if (!FP.pointInPoly(point, faces[i].points)) continue;
      if (!best || faces[i].areaM2 < best.areaM2) best = faces[i];
    }
    return best;
  };
})(typeof window !== 'undefined' ? window : globalThis);
