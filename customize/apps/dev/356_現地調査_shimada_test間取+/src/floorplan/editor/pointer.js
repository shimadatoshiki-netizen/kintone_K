(function (root) {
  'use strict';

  var FP = root.SurveyFloorplan = root.SurveyFloorplan || {};

  FP.attachPointers = function (el, handlers) {
    var pointers = new Map();

    function positions() {
      return Array.from(pointers.values());
    }

    function pinchInfo() {
      var list = positions();
      if (list.length < 2) return null;
      var a = list[0];
      var b = list[1];
      return {
        dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2
      };
    }

    function pointEvent(e) {
      return {
        pointerId: e.pointerId,
        pointerType: e.pointerType,
        clientX: e.clientX,
        clientY: e.clientY
      };
    }

    function onDown(e) {
      if (e.button != null && e.button !== 0) return;
      el.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { id: e.pointerId, x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        handlers.cancel && handlers.cancel();
        handlers.pinchStart && handlers.pinchStart(pinchInfo());
        return;
      }
      if (pointers.size > 2) return;
      handlers.down && handlers.down(pointEvent(e));
    }

    function onMove(e) {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { id: e.pointerId, x: e.clientX, y: e.clientY });
      if (pointers.size >= 2) {
        handlers.pinch && handlers.pinch(pinchInfo());
        return;
      }
      handlers.move && handlers.move(pointEvent(e));
    }

    function onUp(e) {
      var pinching = pointers.size >= 2;
      pointers.delete(e.pointerId);
      if (pinching) {
        if (pointers.size < 2 && handlers.pinchEnd) handlers.pinchEnd();
        return;
      }
      handlers.up && handlers.up(pointEvent(e));
    }

    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);

    return function detach() {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
