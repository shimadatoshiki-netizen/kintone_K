(function () {
  'use strict';

  var TARGET_FIELD = '見積り名';
  var TYPE_FIELD = 'BtoB_BtoC';
  var BUILDER_FIELD = '顧客名_御中';
  var CUSTOMER_FIELD = '顧客名_様';
  var SITE_FIELD = '現場名';
  var FIXED = '御見積書';
  var BOX_ID = 'estimate-name-box';
  var BUTTON_ID = 'estimate-name-apply';

  var work = '';
  var manual = false;

  function text(record, code) {
    if (!record || !record[code] || record[code].value == null) return '';
    return String(record[code].value).trim();
  }

  function isBtoB(record) {
    return text(record, TYPE_FIELD) === 'NET';
  }

  function withHonorific(name, suffix) {
    if (!name) return '';
    if (name.slice(-suffix.length) === suffix) return name;
    return name + suffix;
  }

  function headOf(record) {
    var customer = isBtoB(record) ? text(record, SITE_FIELD) : text(record, CUSTOMER_FIELD);
    var names = isBtoB(record)
      ? [withHonorific(text(record, BUILDER_FIELD), '御中'), withHonorific(customer, '様')]
      : [withHonorific(customer, '様')];
    return names.filter(function (name) { return name !== ''; }).join('_');
  }

  function build(record, workText) {
    var head = headOf(record);
    var middle = head ? head + '_' + (workText || '') : (workText || '');
    if (!middle) return FIXED;
    return middle + '_' + FIXED;
  }

  function parseWork(record, full) {
    var suffix = '_' + FIXED;
    if (full === FIXED) return '';
    if (!full || full.slice(-suffix.length) !== suffix) return null;
    var remainder = full.slice(0, -suffix.length);
    var head = headOf(record);
    if (!head) return remainder;
    if (remainder === head) return '';
    var mark = head + '_';
    if (remainder.indexOf(mark) === 0) return remainder.slice(mark.length);
    return null;
  }

  function paint(value) {
    var input = document.getElementById(BOX_ID);
    if (!input || document.activeElement === input) return;
    if (input.value !== value) input.value = value;
  }

  function previewFrom(record, current) {
    var parsed = parseWork(record, current);
    if (parsed != null) {
      work = parsed;
      manual = false;
      return build(record, work);
    }
    if (!current || current.slice(-FIXED.length) !== FIXED) {
      work = '';
      manual = false;
      return build(record, work);
    }
    manual = true;
    return current;
  }

  function valueToApply(record, raw) {
    var value = String(raw || '').trim();
    if (!value) return FIXED;
    return value;
  }

  function applyToField() {
    var input = document.getElementById(BOX_ID);
    var got = kintone.app.record.get();
    var record = got && got.record;
    if (!input || !record || !record[TARGET_FIELD]) return;
    var next = valueToApply(record, input.value);
    input.value = next;
    if (record[TARGET_FIELD].value === next) return;
    record[TARGET_FIELD].value = next;
    kintone.app.record.set(got);
  }

  function mount(value) {
    var save = document.querySelector('.gaia-argoui-app-edit-buttons .gaia-ui-actionmenu-save');
    if (!save || !save.parentNode) return false;
    var existing = document.getElementById(BOX_ID);
    var existingButton = document.getElementById(BUTTON_ID);
    if (existing && existing.isConnected && existingButton && existingButton.isConnected) {
      paint(value);
      return true;
    }
    if (existing) existing.remove();
    if (existingButton) existingButton.remove();

    var input = document.createElement('input');
    input.id = BOX_ID;
    input.type = 'text';
    input.autocomplete = 'off';
    input.placeholder = '見積り名';
    input.value = value || '';
    input.style.cssText = [
      'margin-left:12px',
      'height:40px',
      'width:min(640px, 46vw)',
      'min-width:280px',
      'padding:0 10px',
      'vertical-align:middle',
      'box-sizing:border-box',
      'font-size:14px'
    ].join(';');
    input.addEventListener('keydown', function (event) {
      if (event.key !== 'Enter' && event.keyCode !== 13) return;
      event.preventDefault();
      event.stopPropagation();
      applyToField();
    });
    input.addEventListener('input', function () {
      var got = kintone.app.record.get();
      var record = got && got.record;
      if (!record) return;
      var parsed = parseWork(record, input.value);
      if (parsed == null) {
        manual = true;
        return;
      }
      manual = false;
      work = parsed;
    });
    input.addEventListener('blur', function () {
      var got = kintone.app.record.get();
      var record = got && got.record;
      if (!record) return;
      input.value = valueToApply(record, input.value);
    });

    var button = document.createElement('button');
    button.id = BUTTON_ID;
    button.type = 'button';
    button.textContent = '見積り名に反映';
    button.style.cssText = [
      'margin-left:8px',
      'height:40px',
      'padding:0 14px',
      'vertical-align:middle',
      'box-sizing:border-box',
      'font-size:14px',
      'cursor:pointer'
    ].join(';');
    button.addEventListener('click', applyToField);

    save.parentNode.appendChild(input);
    save.parentNode.appendChild(button);
    return true;
  }

  function mountLater(value) {
    var tries = 0;
    function attempt() {
      if (mount(value) || tries >= 10) return;
      tries += 1;
      setTimeout(attempt, 150);
    }
    attempt();
  }

  var showEvents = ['app.record.create.show', 'app.record.edit.show'];
  var sourceFields = [TYPE_FIELD, BUILDER_FIELD, CUSTOMER_FIELD, SITE_FIELD];
  var sourceEvents = [];
  sourceFields.forEach(function (code) {
    sourceEvents.push('app.record.create.change.' + code);
    sourceEvents.push('app.record.edit.change.' + code);
  });

  kintone.events.on(showEvents, function (event) {
    if (!event.record || !event.record[TARGET_FIELD]) return event;
    mountLater(previewFrom(event.record, text(event.record, TARGET_FIELD)));
    return event;
  });

  kintone.events.on(sourceEvents, function (event) {
    if (!event.record) return event;
    manual = false;
    paint(build(event.record, work));
    return event;
  });

  // Chrome の「PDFに保存」は、window.print() を呼んだ瞬間の document.title をファイル名にする。
  // kintone の Print は呼ぶ直前にタイトルを「印刷用画面」へ変えるので、そのクリックを止めてから印刷する。
  var activePrintTitle = '';
  var nativePrint = window.print.bind(window);

  function isAppleTouch() {
    var ua = navigator.userAgent || '';
    if (/iPad|iPhone|iPod/.test(ua)) return true;
    return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  }

  function printTitleOf(record) {
    var name = text(record, TARGET_FIELD);
    if (!name) name = build(record, text(record, '現場名'));
    return name
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
      .replace(/[. ]+$/g, '')
      .trim();
  }

  function applyPrintTitle() {
    if (!activePrintTitle) return;
    var titleEl = document.querySelector('head > title') || document.querySelector('title');
    if (titleEl) titleEl.textContent = activePrintTitle;
    document.title = activePrintTitle;
  }

  window.addEventListener('click', function (event) {
    if (isAppleTouch()) return;
    if (!activePrintTitle) return;
    var node = event.target;
    if (!node || typeof node.closest !== 'function') return;
    if (!node.closest('#print-button-gaia')) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    applyPrintTitle();
    nativePrint();
  }, true);

  kintone.events.on('app.record.print.show', function (event) {
    activePrintTitle = printTitleOf(event.record);
    applyPrintTitle();
    return event;
  });
})();
