(function () {
  'use strict';

  var NUMBER_CODES = [
    '現地調査レコード番号', '消費税', 'コミッション率_計算用_js', '調整金_js', '見積番号', '工事ID',
    'コミッション_手入力', '面積', '交通費', 'お値引き_その他_js', '紹介料', '調整金_C_js', '顧客ID',
    '御見積金額_税込', 'お値引き_その他_C_js', '連絡帳レコード番号',
    '数量_見積_inT_js', '単価_BtoB_hid', '単価_BtoC_hid', '項目_見積_inT_js', '単価_見積_inT_js', '値引き値_見積_inT_js',
    '数量_inT_js_0', '原価_inT_js_0',
    '原価_inT_js_2', '数量_inT_js_2',
    '単価_販売_inT_js', '項目_販売_inT_js', '値引き値_販売_inT', '数量_販売_inT_js',
    '原価_inT_js', '数量_inT_js',
    '数量_inT_js_5', '原価_inT_js_5',
    '原価_inT_js_3', '数量_inT_js_3',
    '数量_inT_js_1', '原価_inT_js_1',
    '原価_inT_js_4', '数量_inT_js_4'
  ];
  var writing = false;

  function sanitize(value, finalValue) {
    var raw = String(value == null ? '' : value);
    var negative = /^\s*-/.test(raw);
    var text = raw.replace(/[^\d.]/g, '');
    var dot = text.indexOf('.');
    if (dot !== -1) text = text.slice(0, dot + 1) + text.slice(dot + 1).replace(/\./g, '');
    if (finalValue) {
      if (text === '.') text = '';
      if (text.charAt(text.length - 1) === '.') text = text.slice(0, -1);
    }
    if (!text) return negative && !finalValue ? '-' : '';
    return negative ? '-' + text : text;
  }

  function inRecord(node) {
    return !!(node && node.closest && node.closest('#record-gaia'));
  }

  function controlOf(node) {
    return node && node.closest ? node.closest('.control-gaia') : null;
  }

  function isCalc(node) {
    var control = controlOf(node);
    return !!(inRecord(node) && node.tagName === 'INPUT' && control && control.classList.contains('control-calc-field-gaia'));
  }

  function isNumber(node) {
    var control = controlOf(node);
    return !!(
      inRecord(node) &&
      node.tagName === 'INPUT' &&
      !node.disabled &&
      !node.readOnly &&
      control &&
      control.classList.contains('control-decimal-field-gaia')
    );
  }

  function writeValue(input, value, cursor) {
    if (input.value === value) return;
    writing = true;
    input.value = value;
    if (typeof cursor === 'number') {
      try { input.setSelectionRange(cursor, cursor); } catch (e) {}
    }
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    writing = false;
  }

  function nextValue(input, insert) {
    var start = input.selectionStart == null ? input.value.length : input.selectionStart;
    var end = input.selectionEnd == null ? input.value.length : input.selectionEnd;
    return {
      value: input.value.slice(0, start) + insert + input.value.slice(end),
      cursor: start + sanitize(insert, false).length
    };
  }

  function allowMinus(input) {
    var start = input.selectionStart || 0;
    var end = input.selectionEnd || 0;
    if (start !== 0) return false;
    var rest = input.value.slice(end);
    return rest.indexOf('-') === -1;
  }

  document.addEventListener('focusin', function (event) {
    if (!isNumber(event.target)) return;
    event.target.setAttribute('inputmode', 'decimal');
    event.target.setAttribute('lang', 'en');
    event.target.setAttribute('autocomplete', 'off');
  }, true);

  document.addEventListener('keydown', function (event) {
    if (isCalc(event.target)) {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (!event.key || event.key.length !== 1) return;
      event.preventDefault();
      return;
    }
    if (!isNumber(event.target)) return;
    if (event.isComposing || event.keyCode === 229) {
      event.preventDefault();
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (!event.key || event.key.length !== 1) return;
    if (event.key >= '0' && event.key <= '9') return;
    if (event.key === '.' && event.target.value.indexOf('.') === -1) return;
    if (event.key === '-' && allowMinus(event.target)) return;
    event.preventDefault();
  }, true);

  document.addEventListener('beforeinput', function (event) {
    if (isCalc(event.target)) {
      event.preventDefault();
      return;
    }
    if (writing || !isNumber(event.target)) return;
    var type = event.inputType || '';
    if (type.indexOf('delete') === 0 || type === 'historyUndo' || type === 'historyRedo') return;
    var insert = event.data == null ? '' : String(event.data);
    var next = nextValue(event.target, insert);
    var clean = sanitize(next.value, false);
    if (clean === next.value) return;
    event.preventDefault();
    writeValue(event.target, clean, Math.min(clean.length, next.cursor));
  }, true);

  document.addEventListener('paste', function (event) {
    if (isCalc(event.target)) {
      event.preventDefault();
      return;
    }
    if (!isNumber(event.target)) return;
    var text = '';
    try { text = event.clipboardData.getData('text'); } catch (e) { return; }
    event.preventDefault();
    var next = nextValue(event.target, text);
    var clean = sanitize(next.value, false);
    writeValue(event.target, clean, Math.min(clean.length, next.cursor));
  }, true);

  document.addEventListener('input', function (event) {
    if (writing || !isNumber(event.target)) return;
    var clean = sanitize(event.target.value, false);
    if (clean === event.target.value) return;
    writeValue(event.target, clean, clean.length);
  }, true);

  document.addEventListener('compositionend', function (event) {
    if (!isNumber(event.target)) return;
    var clean = sanitize(event.target.value, false);
    if (clean !== event.target.value) writeValue(event.target, clean, clean.length);
  }, true);

  function cleanField(field, finalValue) {
    if (!field || field.value == null) return;
    var clean = sanitize(field.value, finalValue);
    if (clean !== String(field.value)) field.value = clean;
  }

  function onChange(event) {
    var code = event.type.split('.').pop();
    var row = event.changes && event.changes.row && event.changes.row.value;
    if (row && row[code]) cleanField(row[code], false);
    else if (event.record && event.record[code]) cleanField(event.record[code], false);
    return event;
  }

  var changeEvents = [];
  NUMBER_CODES.forEach(function (code) {
    changeEvents.push('app.record.create.change.' + code);
    changeEvents.push('app.record.edit.change.' + code);
  });
  kintone.events.on(changeEvents, onChange);

  kintone.events.on(['app.record.create.submit', 'app.record.edit.submit'], function (event) {
    var record = event.record;
    Object.keys(record).forEach(function (code) {
      var field = record[code];
      if (!field) return;
      if (field.type === 'SUBTABLE') {
        (field.value || []).forEach(function (row) {
          if (!row.value) return;
          Object.keys(row.value).forEach(function (inner) {
            if (NUMBER_CODES.indexOf(inner) !== -1) cleanField(row.value[inner], true);
          });
        });
        return;
      }
      if (NUMBER_CODES.indexOf(code) !== -1) cleanField(field, true);
    });
    return event;
  });
})();
