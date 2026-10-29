(function (root) {
  'use strict';

  var FP = root.SurveyFloorplan;

  function pushTrace(draft, point) {
    var last = draft.trace[draft.trace.length - 1];
    if (!last || FP.dist(last, point) >= 18) draft.trace.push({ x: point.x, y: point.y });
  }

  FP.registerTool({
    id: 'path',
    label: '線',
    onPointerDown: function (ctx, event) {
      ctx.draft = {
        kind: 'path',
        points: [{ x: event.mm.x, y: event.mm.y }],
        trace: [{ x: event.mm.x, y: event.mm.y }],
        knee: null,
        dir: null,
        x: event.mm.x,
        y: event.mm.y
      };
      ctx.selection = null;
      ctx.render();
    },
    onPointerMove: function (ctx, event) {
      if (!ctx.draft || ctx.draft.kind !== 'path') return;
      ctx.draft.x = event.mm.x;
      ctx.draft.y = event.mm.y;
      pushTrace(ctx.draft, event.mm);
      if (!FP.isScrub(FP.traceTip(ctx.draft))) FP.advanceStroke(ctx.draft, event.mm, ctx.tolMm());
      ctx.render();
    },
    onPointerUp: function (ctx, event) {
      if (!ctx.draft || ctx.draft.kind !== 'path') return;
      var draft = ctx.draft;
      var tip = event && event.mm ? event.mm : { x: draft.x, y: draft.y };
      draft.x = tip.x;
      draft.y = tip.y;
      pushTrace(draft, tip);
      var trace = FP.traceTip(draft);
      ctx.draft = null;
      if (FP.isScrub(trace)) {
        var pageNow = ctx.page();
        var result = FP.scrubWalls(FP.visibleWalls(pageNow), trace, FP.scrubRadius(ctx.tolMm()));
        if (!result.changed) {
          ctx.render();
          return;
        }
        ctx.commit(function (page) {
          var hidden = page.walls.filter(function (wall) { return !FP.layerShows(page, wall); });
          page.walls = hidden.concat(result.walls);
        });
        ctx.selection = null;
        ctx.renderPanel();
        return;
      }
      var raw = FP.finishStroke(draft);
      var settled = FP.settlePath(raw, FP.wallVertices(ctx.page(), null), FP.gridStep(ctx.view));
      if (settled.length < 2) {
        ctx.render();
        return;
      }
      ctx.commit(function (page) {
        var i;
        for (i = 1; i < settled.length; i++) {
          if (FP.dist(settled[i - 1], settled[i]) < FP.MIN_WALL_MM) continue;
          page.walls.push({
            id: FP.uid('w'),
            x1: settled[i - 1].x,
            y1: settled[i - 1].y,
            x2: settled[i].x,
            y2: settled[i].y
          });
        }
      });
      ctx.selection = null;
      ctx.renderPanel();
    },
    cancel: function (ctx) {
      ctx.draft = null;
      ctx.render();
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
