(function () {
  'use strict';

  var CONVERT_BUTTONS = [
    {
      spaceId: 'furigana_convert',
      buttonId: 'furigana-convert-button',
      nameField: '連絡者氏名',
      furiganaField: '連絡者ふりがな',
      emptyNameMessage: '連絡者氏名を入力してください。',
      btoCOnly: true
    },
    {
      spaceId: 'furigana_convert_site',
      buttonId: 'furigana-convert-site-button',
      nameField: '現場名',
      furiganaField: '現場ふりがな',
      emptyNameMessage: '現場名を入力してください。',
      btoCOnly: false
    }
  ];
  var TYPE_FIELD = '取引区分';
  var DICT_PATH = 'embedded-kuromoji-dict';
  var SHOW_EVENTS = ['app.record.create.show', 'app.record.edit.show'];
  var DETAIL_SHOW_EVENT = 'app.record.detail.show';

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
    if (!dict) {
      throw new Error('Kuromoji 辞書が読み込まれていません');
    }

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
    if (!kuroshiroInstance) {
      return Promise.resolve(toHalfWidthKatakana(part));
    }
    return kuroshiroInstance.convert(part, { to: 'katakana', mode: 'normal' }).then(function (reading) {
      return toHalfWidthKatakana(reading || part);
    });
  }

  function generateFurigana(name) {
    var parts = splitNameParts(name);
    if (!parts.length) return Promise.resolve('');

    return ensureKuroshiro().then(function () {
      var tasks = parts.map(function (part) {
        return convertPart(part);
      });
      return Promise.all(tasks);
    }).then(function (readings) {
      return readings.filter(Boolean).join(' ');
    });
  }

  function applyFurigana(furiganaField, value) {
    var recWrap = kintone.app.record.get();
    if (!recWrap || !recWrap.record || !recWrap.record[furiganaField]) return;
    recWrap.record[furiganaField].value = value;
    kintone.app.record.set(recWrap);
  }

  function isBtoC(record) {
    return fieldValue(record, TYPE_FIELD) === 'BtoC';
  }

  function getConvertSpace(spaceId) {
    try {
      return kintone.app.record.getSpaceElement(spaceId);
    } catch (error) {
      return null;
    }
  }

  function convertPair(config) {
    var recWrap = kintone.app.record.get();
    if (!recWrap || !recWrap.record) {
      return Promise.reject(new Error('レコードを取得できませんでした。'));
    }
    var name = normalizeName(fieldValue(recWrap.record, config.nameField));
    if (!name) {
      return Promise.reject(new Error(config.emptyNameMessage));
    }
    return generateFurigana(name).then(function (generated) {
      if (!generated) {
        throw new Error('フリガナを生成できませんでした。');
      }
      applyFurigana(config.furiganaField, generated);
    });
  }

  function createConvertButton(config) {
    if (document.getElementById(config.buttonId)) return;
    var space = getConvertSpace(config.spaceId);
    if (!space) return;

    var button = document.createElement('button');
    button.id = config.buttonId;
    button.type = 'button';
    button.className = 'js-auto-copy-btn js-furigana-convert-btn';
    button.title = config.nameField + 'からフリガナを入力します';
    button.innerHTML =
      '<span class="js-furigana-convert-label">フリガナ変換</span>' +
      '<span class="js-furigana-convert-arrow">→</span>';
    button.addEventListener('click', function () {
      button.disabled = true;
      convertPair(config).catch(function (error) {
        console.warn('[furigana] 変換エラー', error);
        alert((error && error.message) || 'フリガナ変換に失敗しました。');
      }).then(function () {
        button.disabled = false;
      });
    });
    space.appendChild(button);
  }

  function setConvertButtonVisible(config, shown) {
    var button = document.getElementById(config.buttonId);
    if (button) button.style.display = shown ? '' : 'none';
    var space = getConvertSpace(config.spaceId);
    if (!space) return;
    var control = space.closest('.control-spacer-field-gaia') || space;
    control.style.display = shown ? '' : 'none';
  }

  function mountConvertButtons(record, forceHide) {
    CONVERT_BUTTONS.forEach(function (config) {
      createConvertButton(config);
      var shown = !forceHide && (!config.btoCOnly || isBtoC(record));
      setConvertButtonVisible(config, shown);
    });
  }

  kintone.events.on(SHOW_EVENTS, function (event) {
    ensureKuroshiro().catch(function (err) {
      console.warn('[furigana] Kuroshiro 初期化に失敗しました', err);
    });
    setTimeout(function () {
      mountConvertButtons(event.record, false);
    }, 0);
    setTimeout(function () {
      mountConvertButtons(event.record, false);
    }, 300);
    return event;
  });

  kintone.events.on([
    'app.record.create.change.' + TYPE_FIELD,
    'app.record.edit.change.' + TYPE_FIELD
  ], function (event) {
    mountConvertButtons(event.record, false);
    return event;
  });

  kintone.events.on(DETAIL_SHOW_EVENT, function (event) {
    mountConvertButtons(event.record, true);
    return event;
  });
})();
