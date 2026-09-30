(function () {
  'use strict';

  var TYPE_FIELD = '取引区分';
  var COPY_BUTTON_SPACE = 'auto_copy';
  var COPY_BUTTON_ID = 'copy-btoc-button';
  var BTOB_GROUP = 'BtoB';
  var BTOC_GROUP = 'BtoC';

  var BTOB_FIELDS = [
    '工務店名',
    '工務店担当者',
    '工務店住所',
    '工務店電話番号_0',
    'FAX'
  ];

  var BTOC_FIELDS = [
    '連絡者氏名',
    '連絡者ふりがな',
    '閲覧用カルテルックアップ',
    '連絡者住所',
    '連絡者電話番号'
  ];

  var BTOC_COPY_FIELDS = [
    { from: '連絡者氏名', to: '現場名' },
    { from: '連絡者ふりがな', to: '現場ふりがな' },
    { from: '連絡者住所', to: '現場住所' },
    { from: '連絡者電話番号', to: '電話番号' }
  ];

  var COMMON_FIELDS = [
    '現場名',
    '現場ふりがな',
    '現場住所',
    '電話番号',
    '電話番号_予備',
    '通話日時',
    '通話項目',
    '通話内容',
    '電話ステータス',
    '報告時電話ステータス',
    '対応内容',
    '顧客ID',
    '事務担当者',
    '営業担当者'
  ];

  var SHOW_EVENTS = ['app.record.create.show', 'app.record.edit.show'];
  var CHANGE_EVENTS = [
    'app.record.create.change.' + TYPE_FIELD,
    'app.record.edit.change.' + TYPE_FIELD
  ];

  function getValue(record, fieldCode) {
    if (!record || !record[fieldCode] || record[fieldCode].value == null) {
      return '';
    }
    return String(record[fieldCode].value);
  }

  function showField(fieldCode, shown) {
    try {
      kintone.app.record.setFieldShown(fieldCode, shown);
    } catch (error) {
      console.warn('[350 trade-type] setFieldShown failed', fieldCode, error);
    }
  }

  function isEmpty(value) {
    if (value === null || value === undefined) return true;
    if (Array.isArray(value)) return value.length === 0;
    return String(value).trim() === '';
  }

  function hasValue(record, fieldCode) {
    return !!(record && record[fieldCode] && !isEmpty(record[fieldCode].value));
  }

  function isBtoC(record) {
    return getValue(record, TYPE_FIELD) === 'BtoC';
  }

  function isBtoB(record) {
    return getValue(record, TYPE_FIELD) === 'BtoB';
  }

  function getCopySpace() {
    try {
      return kintone.app.record.getSpaceElement(COPY_BUTTON_SPACE);
    } catch (error) {
      return null;
    }
  }

  function updateCopyButtonVisibility(shown) {
    var button = document.getElementById(COPY_BUTTON_ID);
    if (button) {
      button.style.display = shown ? '' : 'none';
    }
    var space = getCopySpace();
    if (!space) return;
    var control = space.closest('.control-spacer-field-gaia') || space;
    control.style.display = shown ? '' : 'none';
  }

  function updateTradeTypeFields(record) {
    var showBtoB = isBtoB(record);
    var showBtoC = isBtoC(record);

    showField(BTOB_GROUP, showBtoB);
    showField(BTOC_GROUP, showBtoC);

    BTOB_FIELDS.forEach(function (fieldCode) {
      showField(fieldCode, showBtoB);
    });
    BTOC_FIELDS.forEach(function (fieldCode) {
      showField(fieldCode, showBtoC);
    });

    updateCopyButtonVisibility(showBtoC);
  }

  function hideEmptyDetailFields(record) {
    var fields = BTOB_FIELDS.concat(BTOC_FIELDS, COMMON_FIELDS);
    fields.forEach(function (fieldCode) {
      if (!record[fieldCode]) return;
      showField(fieldCode, hasValue(record, fieldCode));
    });
    showField(
      BTOB_GROUP,
      BTOB_FIELDS.some(function (fieldCode) {
        return hasValue(record, fieldCode);
      })
    );
    showField(
      BTOC_GROUP,
      BTOC_FIELDS.some(function (fieldCode) {
        return hasValue(record, fieldCode);
      })
    );
  }

  function copyBtoCToSite(record) {
    BTOC_COPY_FIELDS.forEach(function (field) {
      if (record[field.from] && record[field.to]) {
        record[field.to].value = record[field.from].value;
      }
    });
  }

  function createCopyButton() {
    if (document.getElementById(COPY_BUTTON_ID)) return;

    var space = getCopySpace();
    if (!space) return;

    var button = document.createElement('button');
    button.id = COPY_BUTTON_ID;
    button.type = 'button';
    button.className = 'js-auto-copy-btn';
    button.textContent = '自動反映';
    button.title = '連絡者の氏名・ふりがな・住所・電話番号を現場へ反映します';

    button.addEventListener('click', function () {
      button.disabled = true;
      try {
        var current = kintone.app.record.get();
        if (!current || !current.record) {
          throw new Error('レコードを取得できませんでした。');
        }
        if (!isBtoC(current.record)) {
          alert('自動反映はBtoCのときだけ使えます。');
          return;
        }
        copyBtoCToSite(current.record);
        kintone.app.record.set({ record: current.record });
      } catch (error) {
        console.error('[350 trade-type] 自動反映エラー', error);
        alert('自動反映中にエラーが発生しました。\n\n' + (error.message || ''));
      } finally {
        button.disabled = false;
      }
    });

    space.appendChild(button);
  }

  function initialize(event) {
    updateTradeTypeFields(event.record);
    setTimeout(function () {
      updateTradeTypeFields(event.record);
      createCopyButton();
      updateCopyButtonVisibility(isBtoC(event.record));
    }, 300);
    return event;
  }

  SHOW_EVENTS.forEach(function (ev) {
    kintone.events.on(ev, initialize);
  });

  kintone.events.on(CHANGE_EVENTS, function (event) {
    updateTradeTypeFields(event.record);
    createCopyButton();
    updateCopyButtonVisibility(isBtoC(event.record));
    return event;
  });

  kintone.events.on('app.record.detail.show', function (event) {
    hideEmptyDetailFields(event.record);
    updateCopyButtonVisibility(false);
    return event;
  });
})();
