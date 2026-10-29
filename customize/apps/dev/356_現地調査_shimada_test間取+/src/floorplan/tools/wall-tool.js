(function (root) {
  'use strict';

  var FP = root.SurveyFloorplan;

  function boxOf(rect) {
    return {
      left: Math.min(rect.x1, rect.x2),
      right: Math.max(rect.x1, rect.x2),
      top: Math.min(rect.y1, rect.y2),
      bottom: Math.max(rect.y1, rect.y2)
    };
  }

  FP.registerTool({
    id: 'wall',
    label: '四角',
    onPointerDown: function (ctx, event) {
      ctx.draft = { kind: 'rect', x1: event.mm.x, y1: event.mm.y, x2: event.mm.x, y2: event.mm.y };
      ctx.selection = null;
      ctx.render();
    },
    onPointerMove: function (ctx, event) {
      if (!ctx.draft) return;
      ctx.draft.x2 = event.mm.x;
      ctx.draft.y2 = event.mm.y;
      ctx.render();
    },
    onPointerUp: function (ctx) {
      if (!ctx.draft) return;
      var draft = ctx.draft;
      ctx.draft = null;
      var settled = FP.settleRect(
        { x: draft.x1, y: draft.y1 },
        { x: draft.x2, y: draft.y2 },
        FP.wallVertices(ctx.page(), null),
        FP.gridStep(ctx.view)
      );
      var box = boxOf(settled);
      if (box.right - box.left < FP.MIN_WALL_MM || box.bottom - box.top < FP.MIN_WALL_MM) {
        ctx.render();
        return;
      }
      ctx.commit(function (page) {
        var segs = [
          [box.left, box.top, box.right, box.top],
          [box.right, box.top, box.right, box.bottom],
          [box.right, box.bottom, box.left, box.bottom],
          [box.left, box.bottom, box.left, box.top]
        ];
        var i;
        for (i = 0; i < segs.length; i++) {
          page.walls.push({
            id: FP.uid('w'),
            x1: segs[i][0],
            y1: segs[i][1],
            x2: segs[i][2],
            y2: segs[i][3]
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
