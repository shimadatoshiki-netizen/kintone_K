(function () {
  'use strict';

  var TOTAL_FIELD = '合計';
  var TAX_FIELD = '消費税';
  var ROUNDING_FIELD = '丸め区分_見積用';
  var TABLE_FIELD = '見積項目_T';
  var LINE_AMOUNT = '小計_見積_inT';
  var LINE_QTY = '数量_見積_inT_js';
  var LINE_PRICE = '単価_見積_inT_js';
  var LINE_DISCOUNT = '値引き値_見積_inT_js';
  var OTHER_DISCOUNT = 'お値引き_その他_js';
  var ADJUSTMENT = '調整金_js';
  var TAX_RATE = 0.1;
  var WATCH_FIELDS = [TABLE_FIELD, OTHER_DISCOUNT, ADJUSTMENT];

  var generation = 0;

  function toNumber(value) {
    if (value === null || value === undefined || value === '') return 0;
    var n = Number(String(value).replace(/,/g, ''));
    return Number.isFinite(n) ? n : 0;
  }

  function applyRounding(value, roundingType) {
    if (roundingType === '切り上げ') return Math.ceil(value);
    if (roundingType === '切り捨て') return Math.floor(value);
    return Math.round(value);
  }

  function formatTax(tax) {
    var sign = tax < 0 ? '-' : '';
    return sign + String(Math.abs(tax)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  // 明細の値引きは record.set だけでは合計が再計算されない。画面の入力値から税抜合計を作る。
  function discountsByRow() {
    var map = {};
    var inputs = document.querySelectorAll('#record-gaia input.ug-num');
    Array.prototype.forEach.call(inputs, function (inp) {
      var tr = inp.closest('tr');
      var tbody = tr && tr.parentNode;
      if (!tr || !tbody || !tbody.rows) return;
      var index = Array.prototype.indexOf.call(tbody.rows, tr);
      if (index < 0) return;
      var raw = String(inp.value || '').replace(/,/g, '').trim();
      var num = Number(raw);
      if (raw !== '' && Number.isFinite(num) && num > 0) map[index] = -Math.abs(num);
      else map[index] = 0;
    });
    return map;
  }

  // 金額は計算フィールドで、画面が先に変わりレコードの小計は遅れる。
  function amountsByRow() {
    var map = {};
    var boxes = document.querySelectorAll('#record-gaia .ug-amount-original');
    Array.prototype.forEach.call(boxes, function (box) {
      var tr = box.closest('tr');
      var tbody = tr && tr.parentNode;
      if (!tr || !tbody || !tbody.rows) return;
      var index = Array.prototype.indexOf.call(tbody.rows, tr);
      if (index < 0) return;
      var input = box.querySelector('input');
      if (!input) return;
      var raw = String(input.value || '').replace(/,/g, '').trim();
      if (raw === '') return;
      var num = Number(raw);
      if (!Number.isFinite(num)) return;
      map[index] = num;
    });
    return map;
  }

  function lineAmount(value, domAmount) {
    var stored = toNumber(value[LINE_AMOUNT] && value[LINE_AMOUNT].value);
    var computed = Math.round(
      toNumber(value[LINE_QTY] && value[LINE_QTY].value) *
      toNumber(value[LINE_PRICE] && value[LINE_PRICE].value)
    );
    if (domAmount != null && domAmount !== stored) return domAmount;
    if (computed !== stored) return computed;
    return stored;
  }

  function baseAmount(record) {
    var discounts = discountsByRow();
    var amounts = amountsByRow();
    var rows = (record[TABLE_FIELD] && record[TABLE_FIELD].value) || [];
    var sum = 0;
    rows.forEach(function (row, i) {
      var value = (row && row.value) || {};
      var domAmount = Object.prototype.hasOwnProperty.call(amounts, i) ? amounts[i] : null;
      sum += lineAmount(value, domAmount);
      if (Object.prototype.hasOwnProperty.call(discounts, i)) sum += discounts[i];
      else sum += toNumber(value[LINE_DISCOUNT] && value[LINE_DISCOUNT].value);
    });
    sum -= toNumber(record[OTHER_DISCOUNT] && record[OTHER_DISCOUNT].value);
    sum -= toNumber(record[ADJUSTMENT] && record[ADJUSTMENT].value);
    return sum;
  }

  function calcTax(record) {
    var rounding = (record[ROUNDING_FIELD] && record[ROUNDING_FIELD].value) || '四捨五入';
    var base = record[TABLE_FIELD]
      ? baseAmount(record)
      : toNumber(record[TOTAL_FIELD] && record[TOTAL_FIELD].value);
    return applyRounding(base * TAX_RATE, rounding);
  }

  function paintTax(tax) {
    var rows = document.querySelectorAll('#record-gaia .row-gaia');
    for (var i = 0; i < rows.length; i++) {
      if ((rows[i].textContent || '').indexOf('消費税') === -1) continue;
      var input = rows[i].querySelector('input');
      if (!input) continue;
      input.value = formatTax(tax);
      return;
    }
  }

  function writeTax() {
    var app = kintone.app.record.get();
    if (!app || !app.record || !app.record[TAX_FIELD]) return;
    var tax = calcTax(app.record);
    paintTax(tax);
    app.record[TAX_FIELD].disabled = true;
    if (app.record[TAX_FIELD].value !== '' && app.record[TAX_FIELD].value != null && toNumber(app.record[TAX_FIELD].value) === tax) {
      return;
    }
    app.record[TAX_FIELD].value = String(tax);
    kintone.app.record.set(app);
    paintTax(tax);
  }

  function followTotal(token) {
    var delays = [0, 80, 200, 500, 1000];
    function step(index) {
      if (token !== generation) return;
      writeTax();
      if (index + 1 < delays.length) {
        setTimeout(function () {
          step(index + 1);
        }, delays[index + 1] - delays[index]);
      }
    }
    setTimeout(function () {
      step(0);
    }, 0);
  }

  function schedule() {
    var token = ++generation;
    followTotal(token);
  }

  var freshEvents = [
    'app.record.create.change.' + TOTAL_FIELD,
    'app.record.edit.change.' + TOTAL_FIELD,
    'app.record.create.change.' + ROUNDING_FIELD,
    'app.record.edit.change.' + ROUNDING_FIELD
  ];

  kintone.events.on(freshEvents, function (event) {
    if (event.record && event.record[TAX_FIELD]) {
      event.record[TAX_FIELD].value = String(calcTax(event.record));
      event.record[TAX_FIELD].disabled = true;
    }
    schedule();
    return event;
  });

  var watchEvents = [];
  WATCH_FIELDS.forEach(function (code) {
    watchEvents.push('app.record.create.change.' + code);
    watchEvents.push('app.record.edit.change.' + code);
  });

  kintone.events.on(watchEvents, function (event) {
    schedule();
    return event;
  });

  function onDiscount(event) {
    var node = event.target;
    if (!node || !node.classList || !node.classList.contains('ug-num')) return;
    schedule();
  }

  window.addEventListener('input', onDiscount);
  window.addEventListener('change', onDiscount);
  window.addEventListener('focusout', onDiscount);

  // 金額の計算欄は入力できず、値の描画も change より遅れる。表示が変わったら消費税を追う。
  var lastAmountSignature = null;
  setInterval(function () {
    if (!document.querySelector('#record-gaia .ug-amount-original')) return;
    var signature = JSON.stringify(amountsByRow());
    if (lastAmountSignature === null) {
      lastAmountSignature = signature;
      return;
    }
    if (signature === lastAmountSignature) return;
    lastAmountSignature = signature;
    schedule();
  }, 250);
})();
