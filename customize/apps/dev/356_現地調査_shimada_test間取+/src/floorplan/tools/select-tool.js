(function (root) {
  'use strict';

  var FP = root.SurveyFloorplan;

  function wallById(page, id) {
    var i;
    for (i = 0; i < page.walls.length; i++) {
      if (page.walls[i].id === id) return page.walls[i];
    }
    return null;
  }

  function onBoundary(point, face) {
    var pts = face.points || [];
    var eps = Math.max(FP.POINT_MERGE_MM || 50, 80);
    var i;
    for (i = 0; i < pts.length; i++) {
      if (FP.dist(point, pts[i]) <= eps) return true;
      if (FP.distToSegment(point, pts[i], pts[(i + 1) % pts.length]) <= eps) return true;
    }
    return false;
  }

  FP.wallsTouchingFace = function (page, face) {
    var ids = [];
    var i;
    if (!face) return ids;
    for (i = 0; i < page.walls.length; i++) {
      var wall = page.walls[i];
      if (!FP.layerShows(page, wall)) continue;
      if (onBoundary({ x: wall.x1, y: wall.y1 }, face) && onBoundary({ x: wall.x2, y: wall.y2 }, face)) {
        ids.push(wall.id);
      }
    }
    return ids;
  };

  function idsInside(list, face, xKey, yKey) {
    var ids = [];
    var i;
    for (i = 0; i < (list || []).length; i++) {
      var item = list[i];
      if (FP.pointInPoly({ x: item[xKey], y: item[yKey] }, face.points)) ids.push(item.id);
    }
    return ids;
  }

  function movingPoints(origin, hit) {
    var points = [];
    var wanted = {};
    var i;
    if (hit.type === 'shape') {
      for (i = 0; i < hit.wallIds.length; i++) wanted[hit.wallIds[i]] = 1;
    }
    if (hit.type === 'wall' || hit.type === 'shape') {
      for (i = 0; i < origin.walls.length; i++) {
        var wall = origin.walls[i];
        if (hit.type === 'wall' && wall.id !== hit.id) continue;
        if (hit.type === 'shape' && !wanted[wall.id]) continue;
        points.push({ x: wall.x1, y: wall.y1 });
        points.push({ x: wall.x2, y: wall.y2 });
      }
    }
    if (hit.type === 'text') {
      for (i = 0; i < origin.texts.length; i++) {
        if (origin.texts[i].id === hit.id) points.push({ x: origin.texts[i].x, y: origin.texts[i].y });
      }
    }
    if (hit.type === 'tatami') {
      for (i = 0; i < (origin.tatami || []).length; i++) {
        var tatami = origin.tatami[i];
        if (tatami.id !== hit.id) continue;
        points.push({ x: tatami.x, y: tatami.y });
        points.push({ x: tatami.x + tatami.w, y: tatami.y + tatami.h });
      }
    }
    if (hit.type === 'stroke') {
      for (i = 0; i < (origin.strokes || []).length; i++) {
        var stroke = origin.strokes[i];
        if (stroke.id !== hit.id) continue;
        var minX = stroke.points[0].x;
        var minY = stroke.points[0].y;
        var maxX = minX;
        var maxY = minY;
        var p;
        for (p = 1; p < stroke.points.length; p++) {
          if (stroke.points[p].x < minX) minX = stroke.points[p].x;
          if (stroke.points[p].y < minY) minY = stroke.points[p].y;
          if (stroke.points[p].x > maxX) maxX = stroke.points[p].x;
          if (stroke.points[p].y > maxY) maxY = stroke.points[p].y;
        }
        points.push({ x: minX, y: minY });
        points.push({ x: maxX, y: maxY });
      }
    }
    if (hit.type === 'symbol') {
      for (i = 0; i < (origin.symbols || []).length; i++) {
        var symbol = origin.symbols[i];
        if (symbol.id !== hit.id) continue;
        if (symbol.kind === 'arrow') {
          points.push({ x: symbol.x1, y: symbol.y1 });
          points.push({ x: symbol.x2, y: symbol.y2 });
        } else {
          points.push({ x: symbol.x, y: symbol.y });
        }
      }
    }
    return points;
  }

  function shiftTatami(current, origin, ids, dx, dy) {
    var wanted = {};
    var i;
    var j;
    for (i = 0; i < ids.length; i++) wanted[ids[i]] = 1;
    for (i = 0; i < current.length; i++) {
      if (!wanted[current[i].id]) continue;
      var source = null;
      for (j = 0; j < origin.length; j++) {
        if (origin[j].id === current[i].id) source = origin[j];
      }
      if (!source) continue;
      current[i].x = source.x + dx;
      current[i].y = source.y + dy;
      current[i].mats = source.mats.map(function (mat) {
        return { x: mat.x + dx, y: mat.y + dy, w: mat.w, h: mat.h };
      });
    }
  }

  function tatamiInside(list, face) {
    var ids = [];
    var i;
    for (i = 0; i < (list || []).length; i++) {
      var item = list[i];
      if (FP.pointInPoly({ x: item.x + item.w / 2, y: item.y + item.h / 2 }, face.points)) ids.push(item.id);
    }
    return ids;
  }

  function shiftStrokes(current, origin, ids, dx, dy) {
    var wanted = {};
    var i;
    var j;
    for (i = 0; i < ids.length; i++) wanted[ids[i]] = 1;
    for (i = 0; i < current.length; i++) {
      if (!wanted[current[i].id]) continue;
      var source = null;
      for (j = 0; j < origin.length; j++) {
        if (origin[j].id === current[i].id) source = origin[j];
      }
      if (!source) continue;
      current[i].points = source.points.map(function (point) {
        return { x: point.x + dx, y: point.y + dy };
      });
    }
  }

  function strokesInside(list, face) {
    var ids = [];
    var i;
    for (i = 0; i < (list || []).length; i++) {
      var anchor = FP.strokeAnchor(list[i]);
      if (anchor && FP.pointInPoly(anchor, face.points)) ids.push(list[i].id);
    }
    return ids;
  }

  function symbolsInside(list, face) {
    var ids = [];
    var i;
    for (i = 0; i < (list || []).length; i++) {
      var anchor = FP.symbolAnchor(list[i]);
      if (anchor && FP.pointInPoly(anchor, face.points)) ids.push(list[i].id);
    }
    return ids;
  }

  function shiftSymbols(current, origin, ids, dx, dy) {
    var wanted = {};
    var i;
    var j;
    for (i = 0; i < ids.length; i++) wanted[ids[i]] = 1;
    for (i = 0; i < current.length; i++) {
      if (!wanted[current[i].id]) continue;
      var source = null;
      for (j = 0; j < origin.length; j++) {
        if (origin[j].id === current[i].id) source = origin[j];
      }
      if (!source) continue;
      if (source.kind === 'arrow') {
        current[i].x1 = source.x1 + dx;
        current[i].y1 = source.y1 + dy;
        current[i].x2 = source.x2 + dx;
        current[i].y2 = source.y2 + dy;
      } else {
        current[i].x = source.x + dx;
        current[i].y = source.y + dy;
      }
    }
  }

  function shiftById(current, origin, ids, dx, dy, fields) {
    var wanted = {};
    var i;
    var j;
    for (i = 0; i < ids.length; i++) wanted[ids[i]] = 1;
    for (i = 0; i < current.length; i++) {
      if (!wanted[current[i].id]) continue;
      var source = null;
      for (j = 0; j < origin.length; j++) {
        if (origin[j].id === current[i].id) source = origin[j];
      }
      if (!source) continue;
      for (j = 0; j < fields.length; j++) {
        current[i][fields[j]] = source[fields[j]] + (fields[j].indexOf('y') >= 0 ? dy : dx);
      }
    }
  }

  function preferHit(page, item, d, best, bestD) {
    if (!best) return true;
    var rank = FP.layerRank(page, item) - FP.layerRank(page, best);
    if (rank > 0) return true;
    if (rank < 0) return false;
    return d < bestD;
  }

  FP.hitTest = function (page, point, tol, selection) {
    if (selection && selection.type === 'wall') {
      var selected = wallById(page, selection.id);
      if (selected && FP.layerShows(page, selected)) {
        var handleR = tol * 1.6;
        if (FP.dist(point, { x: selected.x1, y: selected.y1 }) <= handleR) {
          return { type: 'handle', wallId: selected.id, which: 'start' };
        }
        if (FP.dist(point, { x: selected.x2, y: selected.y2 }) <= handleR) {
          return { type: 'handle', wallId: selected.id, which: 'end' };
        }
      }
    }

    var i;
    var d;
    var bestStroke = null;
    var bestStrokeD = Infinity;
    for (i = 0; i < (page.strokes || []).length; i++) {
      var stroke = page.strokes[i];
      if (!FP.layerShows(page, stroke)) continue;
      d = FP.strokeDistance(point, stroke);
      var strokeLimit = Math.max((stroke.width || 90) / 2, tol);
      if (d <= strokeLimit && preferHit(page, stroke, d, bestStroke, bestStrokeD)) {
        bestStrokeD = d;
        bestStroke = stroke;
      }
    }
    if (bestStroke) return { type: 'stroke', id: bestStroke.id };

    var bestSymbol = null;
    var bestSymbolD = Infinity;
    for (i = 0; i < (page.symbols || []).length; i++) {
      var symbol = page.symbols[i];
      if (!FP.layerShows(page, symbol)) continue;
      var limit = tol;
      if (symbol.kind === 'number') {
        d = FP.dist(point, symbol);
        limit = FP.markerRadius(symbol.n);
      } else if (symbol.kind === 'arrow') {
        d = FP.distToSegment(point, { x: symbol.x1, y: symbol.y1 }, { x: symbol.x2, y: symbol.y2 });
        limit = Math.max(tol, 140);
      } else {
        continue;
      }
      if (d <= limit && preferHit(page, symbol, d, bestSymbol, bestSymbolD)) {
        bestSymbolD = d;
        bestSymbol = symbol;
      }
    }
    if (bestSymbol) return { type: 'symbol', id: bestSymbol.id };

    var bestText = null;
    var bestTextD = tol * 1.4;
    for (i = 0; i < page.texts.length; i++) {
      var text = page.texts[i];
      if (!FP.layerShows(page, text)) continue;
      d = FP.dist(point, text);
      if (d <= tol * 1.4 && preferHit(page, text, d, bestText, bestTextD)) {
        bestTextD = d;
        bestText = text;
      }
    }
    if (bestText) return { type: 'text', id: bestText.id };

    var bestWall = null;
    var bestWallD = tol;
    for (i = 0; i < page.walls.length; i++) {
      var wall = page.walls[i];
      if (!FP.layerShows(page, wall)) continue;
      d = FP.distToSegment(point, { x: wall.x1, y: wall.y1 }, { x: wall.x2, y: wall.y2 });
      if (d <= tol && preferHit(page, wall, d, bestWall, bestWallD)) {
        bestWallD = d;
        bestWall = wall;
      }
    }
    if (bestWall) return { type: 'wall', id: bestWall.id };
    var tatamiHit = FP.tatamiAt(page, point);
    if (tatamiHit) return { type: 'tatami', id: tatamiHit.id };
    return null;
  };

  FP.registerTool({
    id: 'select',
    label: '選択',
    onPointerDown: function (ctx, event) {
      var page = ctx.page();
      var label = FP.hitLabel(page, event.mm);
      if (label) {
        ctx.drag = null;
        ctx.selection = {
          type: 'glyph',
          x: label.x,
          y: label.y,
          initial: FP.initialForWord(label.word),
          inside: label.kind === 'room',
          word: label.word,
          textId: label.textId || '',
          editing: true
        };
        ctx.render();
        ctx.renderPanel(true);
        return;
      }
      var hit = FP.hitTest(page, event.mm, ctx.tolMm(), ctx.selection);
      ctx.drag = null;
      if (hit && (hit.type === 'handle' || hit.type === 'wall' || hit.type === 'text' || hit.type === 'symbol' || hit.type === 'stroke' || hit.type === 'tatami')) {
        ctx.drag = {
          hit: hit,
          start: event.mm,
          moved: false,
          origin: FP.clone(page)
        };
        if (hit.type === 'wall' || hit.type === 'handle') ctx.selection = { type: 'wall', id: hit.wallId || hit.id };
        else ctx.selection = { type: hit.type, id: hit.id };
        ctx.render();
        ctx.renderPanel();
        return;
      }
      var face = FP.faceAt(page, event.mm);
      if (face) {
        var wallIds = FP.wallsTouchingFace(page, face);
        ctx.selection = { type: 'room', x: event.mm.x, y: event.mm.y };
        if (wallIds.length) {
          ctx.drag = {
            hit: {
              type: 'shape',
              wallIds: wallIds,
              textIds: idsInside(FP.visibleSorted(page, page.texts), face, 'x', 'y'),
              roomIds: idsInside(FP.visibleSorted(page, page.rooms), face, 'cx', 'cy'),
              symbolIds: symbolsInside(FP.visibleSorted(page, page.symbols), face),
              strokeIds: strokesInside(FP.visibleSorted(page, page.strokes), face),
              tatamiIds: tatamiInside(FP.visibleSorted(page, page.tatami), face)
            },
            start: event.mm,
            moved: false,
            origin: FP.clone(page)
          };
        }
        ctx.render();
        ctx.renderPanel();
        return;
      }
      ctx.selection = null;
      ctx.render();
      ctx.renderPanel();
    },
    onPointerMove: function (ctx, event) {
      if (!ctx.drag) return;
      if (!ctx.drag.moved && FP.dist(ctx.drag.start, event.mm) < ctx.tolMm() * 0.35) return;
      ctx.drag.moved = true;
      var page = ctx.page();
      var origin = ctx.drag.origin;
      var hit = ctx.drag.hit;
      var snap = null;
      var dx = 0;
      var dy = 0;
      if (hit.type === 'wall' || hit.type === 'text' || hit.type === 'symbol' || hit.type === 'stroke' || hit.type === 'tatami' || hit.type === 'shape') {
        snap = FP.guideSnapDelta(
          movingPoints(origin, hit),
          event.mm.x - ctx.drag.start.x,
          event.mm.y - ctx.drag.start.y,
          FP.gridStep(ctx.view)
        );
        dx = snap.dx;
        dy = snap.dy;
        ctx.snapGuides = snap.guides;
      }
      if (hit.type === 'wall') {
        var source = null;
        var i;
        for (i = 0; i < origin.walls.length; i++) {
          if (origin.walls[i].id === hit.id) source = origin.walls[i];
        }
        var wall = null;
        for (i = 0; i < page.walls.length; i++) {
          if (page.walls[i].id === hit.id) wall = page.walls[i];
        }
        if (!source || !wall) return;
        wall.x1 = source.x1 + dx;
        wall.y1 = source.y1 + dy;
        wall.x2 = source.x2 + dx;
        wall.y2 = source.y2 + dy;
      } else if (hit.type === 'handle') {
        for (i = 0; i < origin.walls.length; i++) {
          if (origin.walls[i].id === hit.wallId) source = origin.walls[i];
        }
        for (i = 0; i < page.walls.length; i++) {
          if (page.walls[i].id === hit.wallId) wall = page.walls[i];
        }
        if (!source || !wall) return;
        var fixed = hit.which === 'start'
          ? { x: source.x2, y: source.y2 }
          : { x: source.x1, y: source.y1 };
        var snapped = ctx.snapWallEnd(fixed, event.mm, FP.wallVertices(page, wall.id));
        if (hit.which === 'start') {
          wall.x1 = snapped.x;
          wall.y1 = snapped.y;
          wall.x2 = source.x2;
          wall.y2 = source.y2;
        } else {
          wall.x1 = source.x1;
          wall.y1 = source.y1;
          wall.x2 = snapped.x;
          wall.y2 = snapped.y;
        }
      } else if (hit.type === 'text') {
        var textSource = null;
        var text = null;
        for (i = 0; i < origin.texts.length; i++) {
          if (origin.texts[i].id === hit.id) textSource = origin.texts[i];
        }
        for (i = 0; i < page.texts.length; i++) {
          if (page.texts[i].id === hit.id) text = page.texts[i];
        }
        if (!textSource || !text) return;
        text.x = textSource.x + dx;
        text.y = textSource.y + dy;
      } else if (hit.type === 'symbol') {
        shiftSymbols(page.symbols || [], origin.symbols || [], [hit.id], dx, dy);
      } else if (hit.type === 'stroke') {
        shiftStrokes(page.strokes || [], origin.strokes || [], [hit.id], dx, dy);
      } else if (hit.type === 'tatami') {
        shiftTatami(page.tatami || [], origin.tatami || [], [hit.id], dx, dy);
        var tatamiSource = null;
        for (i = 0; i < (origin.tatami || []).length; i++) {
          if (origin.tatami[i].id === hit.id) tatamiSource = origin.tatami[i];
        }
        if (tatamiSource && tatamiSource.wallIds && tatamiSource.wallIds.length) {
          shiftById(page.walls, origin.walls, tatamiSource.wallIds, dx, dy, ['x1', 'y1', 'x2', 'y2']);
        }
        if (tatamiSource && tatamiSource.roomId) {
          shiftById(page.rooms, origin.rooms || [], [tatamiSource.roomId], dx, dy, ['cx', 'cy']);
        }
      } else if (hit.type === 'shape') {
        shiftById(page.walls, origin.walls, hit.wallIds, dx, dy, ['x1', 'y1', 'x2', 'y2']);
        shiftById(page.texts, origin.texts, hit.textIds, dx, dy, ['x', 'y']);
        shiftById(page.rooms, origin.rooms || [], hit.roomIds, dx, dy, ['cx', 'cy']);
        shiftSymbols(page.symbols || [], origin.symbols || [], hit.symbolIds || [], dx, dy);
        shiftStrokes(page.strokes || [], origin.strokes || [], hit.strokeIds || [], dx, dy);
        shiftTatami(page.tatami || [], origin.tatami || [], hit.tatamiIds || [], dx, dy);
        if (ctx.selection && ctx.selection.type === 'room') {
          ctx.selection.x = ctx.drag.start.x + dx;
          ctx.selection.y = ctx.drag.start.y + dy;
        }
      }
      ctx.render();
    },
    onPointerUp: function (ctx) {
      if (ctx.drag && ctx.drag.moved) ctx.endGesture();
      ctx.drag = null;
      ctx.snapGuides = null;
      ctx.render();
    },
    cancel: function (ctx) {
      ctx.snapGuides = null;
      if (ctx.drag && ctx.drag.moved) {
        var page = ctx.page();
        page.walls = ctx.drag.origin.walls;
        page.texts = ctx.drag.origin.texts;
        page.rooms = ctx.drag.origin.rooms;
        page.symbols = ctx.drag.origin.symbols;
        page.strokes = ctx.drag.origin.strokes;
        page.tatami = ctx.drag.origin.tatami;
      }
      ctx.drag = null;
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
