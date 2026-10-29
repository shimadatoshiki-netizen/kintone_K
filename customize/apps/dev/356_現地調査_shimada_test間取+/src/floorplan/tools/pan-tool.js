(function (root) {
  'use strict';

  var FP = root.SurveyFloorplan;

  FP.registerTool({
    id: 'pan',
    label: '移動',
    onPointerDown: function (ctx, event) {
      ctx.panDrag = {
        x: event.clientX,
        y: event.clientY,
        view: FP.clone(ctx.view)
      };
    },
    onPointerMove: function (ctx, event) {
      if (!ctx.panDrag) return;
      var rect = ctx.svg.getBoundingClientRect();
      var dx = (event.clientX - ctx.panDrag.x) / rect.width * ctx.panDrag.view.w;
      var dy = (event.clientY - ctx.panDrag.y) / rect.height * ctx.panDrag.view.h;
      ctx.view.x = ctx.panDrag.view.x - dx;
      ctx.view.y = ctx.panDrag.view.y - dy;
      ctx.view.w = ctx.panDrag.view.w;
      ctx.view.h = ctx.panDrag.view.h;
      ctx.render();
    },
    onPointerUp: function (ctx) {
      ctx.panDrag = null;
    },
    cancel: function (ctx) {
      ctx.panDrag = null;
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
