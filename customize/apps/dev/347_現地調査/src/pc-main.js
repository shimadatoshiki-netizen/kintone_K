(function () {
  'use strict';

  var TOGGLE_FIELD = '現場詳細記載';
  var SHOW_VALUE = '記載する';
  var DETAIL_CODES = [
    '消毒歴', '他社_年前',
    '井戸', '床下', '池',
    '動物', '動物種類',
    'はつり', 'はつり箇所',
    'ねがらみ',
    '害虫', '害虫内容',
    '換気', 'カビ', '土壌の湿気', '水漏れ'
  ];

  function applyVisibility(record) {
    var shown = !record || !record[TOGGLE_FIELD] || record[TOGGLE_FIELD].value !== '記載しない';
    DETAIL_CODES.forEach(function (code) {
      try {
        kintone.app.record.setFieldShown(code, shown);
      } catch (e) {}
    });
  }

  kintone.events.on(['app.record.create.show', 'app.record.edit.show', 'app.record.detail.show', 'app.record.print.show'], function (event) {
    if (event.type.indexOf('create.show') >= 0) {
      if (event.record[TOGGLE_FIELD] && !event.record[TOGGLE_FIELD].value) {
        event.record[TOGGLE_FIELD].value = SHOW_VALUE;
      }
    }
    applyVisibility(event.record);
    return event;
  });

  kintone.events.on(['app.record.create.change.' + TOGGLE_FIELD, 'app.record.edit.change.' + TOGGLE_FIELD], function (event) {
    applyVisibility(event.record);
    return event;
  });
})();
