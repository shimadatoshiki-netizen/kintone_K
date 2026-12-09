(function () {
  'use strict';

  function keepSummaryOnly() {
    var wrap = document.getElementById('cost-expand-ui');
    if (!wrap) return;
    var inputs = wrap.querySelectorAll('input[name="cost_expand_mode"]');
    Array.prototype.forEach.call(inputs, function (input) {
      if (input.value === 'stack') {
        var label = input.closest('label');
        if (label) label.remove();
        else input.remove();
        return;
      }
      if (input.value === 'summary') input.checked = true;
    });
  }

  kintone.events.on(['app.record.create.show', 'app.record.edit.show'], function (event) {
    keepSummaryOnly();
    setTimeout(keepSummaryOnly, 0);
    setTimeout(keepSummaryOnly, 300);
    return event;
  });
})();
