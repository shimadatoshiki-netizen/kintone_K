(function () {
  'use strict';

  var NAME_FIELD = '連絡者氏名';
  var FURIGANA_FIELD = '連絡者ふりがな';
  var TYPE_FIELD = '取引区分';
  var BUTTON_ID = 'furigana-convert-button';
  var DICT_PATH = 'embedded-kuromoji-dict';

  var ZEN_TO_HAN = {
    '。': '｡', '「': '｢', '」': '｣', '、': '､', '・': '･',
    'ー': 'ｰ', 'ｰ': 'ｰ', '゛': 'ﾞ', '゜': 'ﾟ',
    'ァ': 'ｧ', 'ア': 'ｱ', 'ィ': 'ｨ', 'イ': 'ｲ', 'ゥ': 'ｩ', 'ウ': 'ｳ',
    'ェ': 'ｪ', 'エ': 'ｴ', 'ォ': 'ｫ', 'オ': 'ｵ',
    'カ': 'ｶ', 'ガ': 'ｶﾞ', 'キ': 'ｷ', 'ギ': 'ｷﾞ', 'ク': 'ｸ', 'グ': 'ｸﾞ',
    'ケ': 'ｹ', 'ゲ': 'ｹﾞ', 'コ': 'ｺ', 'ゴ': 'ｺﾞ',
    'サ': 'ｻ', 'ザ': 'ｻﾞ', 'シ': 'ｼ', 'ジ': 'ｼﾞ', 'ス': 'ｽ', 'ズ': 'ｽﾞ',
    'セ': 'ｾ', 'ゼ': 'ｾﾞ', 'ソ': 'ｿ', 'ゾ': 'ｿﾞ',
    'タ': 'ﾀ', 'ダ': 'ﾀﾞ', 'チ': 'ﾁ', 'ヂ': 'ﾁﾞ', 'ッ': 'ｯ', 'ツ': 'ﾂ', 'ヅ': 'ﾂﾞ',
    'テ': 'ﾃ', 'デ': 'ﾃﾞ', 'ト': 'ﾄ', 'ド': 'ﾄﾞ',
    'ナ': 'ﾅ', 'ニ': 'ﾆ', 'ヌ': 'ﾇ', 'ネ': 'ﾈ', 'ノ': 'ﾉ',
    'ハ': 'ﾊ', 'バ': 'ﾊﾞ', 'パ': 'ﾊﾟ', 'ヒ': 'ﾋ', 'ビ': 'ﾋﾞ', 'ピ': 'ﾋﾟ',
    'フ': 'ﾌ', 'ブ': 'ﾌﾞ', 'プ': 'ﾌﾟ', 'ヘ': 'ﾍ', 'ベ': 'ﾍﾞ', 'ペ': 'ﾍﾟ',
    'ホ': 'ﾎ', 'ボ': 'ﾎﾞ', 'ポ': 'ﾎﾟ',
    'マ': 'ﾏ', 'ミ': 'ﾐ', 'ム': 'ﾑ', 'メ': 'ﾒ', 'モ': 'ﾓ',
    'ャ': 'ｬ', 'ヤ': 'ﾔ', 'ュ': 'ｭ', 'ユ': 'ﾕ', 'ョ': 'ｮ', 'ヨ': 'ﾖ',
    'ラ': 'ﾗ', 'リ': 'ﾘ', 'ル': 'ﾙ', 'ロ': 'ﾛ',
    'ヮ': 'ﾜ', 'ワ': 'ﾜ', 'ヰ': 'ｲ', 'ヱ': 'ｴ', 'ヲ': 'ｦ', 'ン': 'ﾝ',
    'ヴ': 'ｳﾞ', 'ヵ': 'ｶ', 'ヶ': 'ｹ',
    '　': ' ', ' ': ' '
  };

  var kuroshiroReady = null;
  var kuroshiroInstance = null;

  function fieldValue(record, code) {
    var field = record && record[code];
    if (!field || field.value == null) return '';
    return String(field.value);
  }

  function normalizeName(value) {
    return String(value || '').replace(/[\s\u3000]+/g, ' ').trim();
  }

  function resolveCtor(value) {
    if (!value) return null;
    if (typeof value === 'function') return value;
    if (typeof value.default === 'function') return value.default;
    return null;
  }

  function toKatakana(str) {
    return String(str || '').replace(/[\u3041-\u3096]/g, function (ch) {
      return String.fromCharCode(ch.charCodeAt(0) + 0x60);
    });
  }

  function toHalfWidthKatakana(str) {
    var src = toKatakana(str);
    var out = '';
    for (var i = 0; i < src.length; i++) {
      var ch = src.charAt(i);
      out += Object.prototype.hasOwnProperty.call(ZEN_TO_HAN, ch) ? ZEN_TO_HAN[ch] : ch;
    }
    return out.replace(/[\s\u3000]+/g, ' ').trim();
  }

  function splitNameParts(name) {
    return normalizeName(name).split(' ').filter(Boolean);
  }

  function base64ToBytes(b64) {
    var bin = atob(b64);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  function installDictHook() {
    if (window.__kuromojiDictHookInstalled) return;
    var dict = window.__KUROMOJI_DICT__;
    if (!dict) throw new Error('Kuromoji 辞書が読み込まれていません');
    var blobUrls = {};
    Object.keys(dict).forEach(function (name) {
      var bytes = base64ToBytes(dict[name]);
      blobUrls[name] = URL.createObjectURL(new Blob([bytes], { type: 'application/gzip' }));
      dict[name] = '';
    });
    var origOpen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function (method, url) {
      var mapped = url;
      if (typeof url === 'string') {
        var file = url.split('?')[0].split('/').pop();
        if (blobUrls[file]) mapped = blobUrls[file];
      }
      return origOpen.call(this, method, mapped);
    };
    window.__kuromojiDictHookInstalled = true;
  }

  function ensureKuroshiro() {
    if (kuroshiroReady) return kuroshiroReady;
    kuroshiroReady = new Promise(function (resolve, reject) {
      try {
        installDictHook();
      } catch (err) {
        reject(err);
        return;
      }
      var KuroshiroCtor = resolveCtor(window.Kuroshiro);
      var AnalyzerCtor = resolveCtor(window.KuromojiAnalyzer);
      if (!KuroshiroCtor || !AnalyzerCtor) {
        reject(new Error('Kuroshiro または KuromojiAnalyzer が読み込まれていません'));
        return;
      }
      var instance = new KuroshiroCtor();
      instance.init(new AnalyzerCtor({ dictPath: DICT_PATH })).then(function () {
        kuroshiroInstance = instance;
        resolve(instance);
      }).catch(reject);
    }).catch(function (err) {
      kuroshiroReady = null;
      throw err;
    });
    return kuroshiroReady;
  }

  function convertPart(part) {
    if (!kuroshiroInstance) return Promise.resolve(toHalfWidthKatakana(part));
    return kuroshiroInstance.convert(part, { to: 'katakana', mode: 'normal' }).then(function (reading) {
      return toHalfWidthKatakana(reading || part);
    });
  }

  function generateFurigana(name) {
    var parts = splitNameParts(name);
    if (!parts.length) return Promise.resolve('');
    return ensureKuroshiro().then(function () {
      return Promise.all(parts.map(convertPart));
    }).then(function (readings) {
      return readings.filter(Boolean).join(' ');
    });
  }

  function normalizedLabel(el) {
    return (el && el.textContent ? el.textContent : '').replace(/[\s*＊]/g, '');
  }

  function controlByLabel(label) {
    var labels = document.querySelectorAll('#record-gaia .control-label-text-gaia, #record-gaia .control-label-gaia');
    var i, control;
    for (i = 0; i < labels.length; i++) {
      if (normalizedLabel(labels[i]) !== label) continue;
      control = labels[i].closest('.control-single_line_text-field-gaia') || labels[i].closest('.control-gaia');
      if (!control || control.classList.contains('control-group-gaia') || control.classList.contains('control-group-field-gaia')) continue;
      if (control.querySelector && control.querySelector('#survey-root')) continue;
      return control;
    }
    return null;
  }

  function fieldControl(code, label) {
    var el = null;
    try { el = kintone.app.record.getFieldElement(code); } catch (e) {}
    if (el) {
      var via = el.classList && el.classList.contains('control-gaia') ? el : el.closest('.control-gaia');
      if (via) return via;
    }
    return controlByLabel(label);
  }

  function fieldInput(control) {
    return control && control.querySelector('input.input-text-cybozu, textarea, input');
  }

  function furiganaControl() {
    return fieldControl(FURIGANA_FIELD, 'フリガナ') || fieldControl(FURIGANA_FIELD, '連絡者ふりがな');
  }

  function isBtoC(record) {
    var type = fieldValue(record, TYPE_FIELD);
    if (type === 'BtoC') return true;
    if (type === 'BtoB') return false;
    var radio = fieldControl(TYPE_FIELD, '取引区分');
    var checked = radio && radio.querySelector('input[type="radio"]:checked');
    return !!(checked && String(checked.value).indexOf('BtoC') !== -1);
  }

  function readName() {
    var input = fieldInput(fieldControl(NAME_FIELD, '連絡者氏名'));
    if (input) return normalizeName(input.value);
    var recWrap = kintone.app.record.get();
    return normalizeName(fieldValue(recWrap && recWrap.record, NAME_FIELD));
  }

  function writeFurigana(value) {
    var recWrap = kintone.app.record.get();
    if (!recWrap || !recWrap.record || !recWrap.record[FURIGANA_FIELD]) return;
    recWrap.record[FURIGANA_FIELD].value = value;
    kintone.app.record.set(recWrap);
    setTimeout(function () {
      var input = fieldInput(furiganaControl());
      if (input) input.value = value;
      mount(recWrap.record, true);
    }, 0);
  }

  function convertName() {
    var name = readName();
    if (!name) return Promise.reject(new Error('連絡者氏名を入力してください。'));
    return generateFurigana(name).then(function (generated) {
      if (!generated) throw new Error('フリガナを生成できませんでした。');
      writeFurigana(generated);
    });
  }

  function createButton() {
    var button = document.getElementById(BUTTON_ID);
    if (button) return button;
    button = document.createElement('button');
    button.id = BUTTON_ID;
    button.type = 'button';
    button.className = 'js-auto-copy-btn js-furigana-convert-btn survey-furigana-btn';
    button.title = '連絡者氏名からフリガナを入力します';
    button.innerHTML = '<span class="js-furigana-convert-label">フリガナ変換</span><span class="js-furigana-convert-arrow">→</span>';
    button.addEventListener('click', function (event) {
      event.preventDefault();
      button.disabled = true;
      convertName().catch(function (error) {
        console.warn('[furigana] 変換エラー', error);
        alert((error && error.message) || 'フリガナ変換に失敗しました。');
      }).then(function () {
        button.disabled = false;
      });
    });
    return button;
  }

  function mount(record, editable) {
    var button = document.getElementById(BUTTON_ID);
    var shown = !!editable && isBtoC(record);
    var name = controlByLabel('連絡者氏名');
    var furi = controlByLabel('フリガナ') || controlByLabel('連絡者ふりがな');
    if (!shown || !name || !furi) {
      if (button) button.style.display = 'none';
      if (furi) furi.style.marginLeft = '';
      return;
    }
    if (name === furi || name.contains(furi) || furi.contains(name)) return;
    var row = name.closest('.row-gaia');
    if (!row || !row.contains(furi)) return;
    button = createButton();
    button.style.display = '';
    if (name.nextElementSibling !== button) row.insertBefore(button, name.nextElementSibling);
    var nameInput = fieldInput(name) || name;
    var nameRect = nameInput.getBoundingClientRect();
    var rowRect = row.getBoundingClientRect();
    if (nameRect.width < 1 || rowRect.width < 1) return;
    var gap = 8;
    var buttonWidth = 116;
    furi.style.marginLeft = (buttonWidth + gap) + 'px';
    row.style.position = 'relative';
    button.style.position = 'absolute';
    button.style.left = Math.round(nameRect.right - rowRect.left + gap) + 'px';
    button.style.top = Math.round(nameRect.top - rowRect.top) + 'px';
    button.style.float = 'none';
    button.style.margin = '0';
    var oldRow = document.querySelector('.survey-furigana-row');
    if (oldRow && oldRow.parentNode && !oldRow.contains(button)) oldRow.parentNode.removeChild(oldRow);
  }

  function scheduleMount(record, editable) {
    [0, 300, 800].forEach(function (ms) {
      setTimeout(function () { mount(record, editable); }, ms);
    });
  }

  kintone.events.on(['app.record.create.show', 'app.record.edit.show'], function (event) {
    ensureKuroshiro().catch(function (err) {
      console.warn('[furigana] Kuroshiro 初期化に失敗しました', err);
    });
    scheduleMount(event.record, true);
    return event;
  });

  kintone.events.on(['app.record.create.change.取引区分', 'app.record.edit.change.取引区分'], function (event) {
    scheduleMount(event.record, true);
    return event;
  });

  kintone.events.on('app.record.detail.show', function (event) {
    mount(event.record, false);
    return event;
  });
})();
