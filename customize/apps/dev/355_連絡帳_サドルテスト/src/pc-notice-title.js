(function () {
  'use strict';

  var FIELD_CODE = '通知見出し';
  var TYPE_FIELD = '取引区分';
  var SHOW_EVENTS = [
    'app.record.create.show',
    'app.record.edit.show',
    'app.record.detail.show',
    'app.record.index.edit.show'
  ];
  var CHANGE_EVENTS = [
    'app.record.create.change.' + TYPE_FIELD,
    'app.record.edit.change.' + TYPE_FIELD,
    'app.record.create.change.工務店名',
    'app.record.edit.change.工務店名',
    'app.record.create.change.工務店担当者',
    'app.record.edit.change.工務店担当者',
    'app.record.create.change.通話項目',
    'app.record.edit.change.通話項目',
    'app.record.create.change.連絡者氏名',
    'app.record.edit.change.連絡者氏名',
    'app.record.create.change.連絡者住所',
    'app.record.edit.change.連絡者住所',
    'app.record.index.edit.change.' + TYPE_FIELD,
    'app.record.index.edit.change.工務店名',
    'app.record.index.edit.change.工務店担当者',
    'app.record.index.edit.change.通話項目',
    'app.record.index.edit.change.連絡者氏名',
    'app.record.index.edit.change.連絡者住所'
  ];
  var SUBMIT_EVENTS = [
    'app.record.create.submit',
    'app.record.edit.submit',
    'app.record.index.edit.submit'
  ];

  function fieldText(record, code) {
    if (!record || !record[code] || record[code].value == null) return '';
    return String(record[code].value);
  }

  function stripKagawaPref(address) {
    return String(address || '')
      .split('香川県')
      .join('')
      .replace(/[ \u3000]+/g, ' ')
      .trim();
  }

  function cityOnly(address) {
    var s = stripKagawaPref(address);
    var m = s.match(/^(.+?(?:市|区|町|村))/);
    return m ? m[1] : s;
  }

  function buildNoticeTitle(record) {
    var type = fieldText(record, TYPE_FIELD);
    var item = fieldText(record, '通話項目');
    if (type === 'BtoB') {
      return [
        fieldText(record, '工務店名'),
        fieldText(record, '工務店担当者'),
        item
      ].join(',');
    }
    return [
      fieldText(record, '連絡者氏名'),
      cityOnly(fieldText(record, '連絡者住所')),
      item
    ].join(',');
  }

  function applyNoticeTitle(record) {
    if (!record || !record[FIELD_CODE]) return;
    record[FIELD_CODE].value = buildNoticeTitle(record);
    record[FIELD_CODE].disabled = true;
  }

  function hideNoticeTitle() {
    try {
      kintone.app.record.setFieldShown(FIELD_CODE, false);
    } catch (e) {}
  }

  kintone.events.on(SHOW_EVENTS, function (event) {
    applyNoticeTitle(event.record);
    hideNoticeTitle();
    return event;
  });

  kintone.events.on(CHANGE_EVENTS, function (event) {
    applyNoticeTitle(event.record);
    return event;
  });

  kintone.events.on(SUBMIT_EVENTS, function (event) {
    applyNoticeTitle(event.record);
    return event;
  });
})();
