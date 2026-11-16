(function () {
  'use strict';

  var BODY_FIELD = '状況_被害程度';
  var KIND_FIELD = 'レコード種別';
  var TITLE_FIELD = '文例タイトル';
  var PHOTO_BODY_FIELD = '対策_ご提案';
  var STAFF_FIELD = '特記事項';
  var PHOTO_TABLE = '写真テーブル';
  var PLAIN_FLOOR_FIELD = '間取図_プレーン';
  var MARK_FIELD = '間取図_記号';
  var PAPER_SPACE = 'report_paper';
  var COMPANY_DEFAULT = '国方防虫化学株式会社';
  var PHOTO_TITLE_PREFIX = '【写真】';

  var SALES_COMMENT =
    'この度は弊社に施工を任して頂き誠に有り難うございました。今後も床下や虫に関する不安がありましたら何なりとご相談ください。今後ともどうぞ宜しくお願い致します。';

  var HIDE_CODES = [
    '調査日', '顧客名', '電話番号', '顧客住所',
    '被害有無', '種類', '状況_被害程度',
    '面積', '床高', '築年数', '建物種別', '建物構造',
    '消毒歴', '他社_年前', '井戸', '床下', '池',
    '動物', '動物種類', 'はつり', 'はつり箇所', 'ねがらみ',
    '害虫', '害虫内容', '換気', 'カビ', '土壌の湿気', '水漏れ',
    '会社名', '担当者名', '調査担当',
    'レコード種別', '文例タイトル', '工事ルックアップ', '工事ID', '顧客ID', '工事名',
    '建物の構造', '対策_ご提案', '特記事項', '写真テーブル',
    '現場詳細記載', '間取図_プレーン', '間取図_記号'
  ];

  var BUILTIN = [
    {
      title: '生息なし（予防推奨）',
      body:
        '現在　シロアリの生息はありませんが、今の状態を維持する為に予防をおススメ致します。\n\n' +
        'シロアリの被害が出ますと大切な家財道具を傷めたり建物の強度（耐震性）が低下してしまいますので、事前の予防をご検討ください。'
    },
    {
      title: 'ヤマト駆除',
      body:
        '現在ヤマトシロアリが生息しています。\n\n' +
        '部分的な駆除では被害が他へ移り余計に被害が広がる可能性がありますので全面的な駆除、予防をおすすめいたします。'
    },
    {
      title: '湿気対策',
      body: '未登録'
    },
    {
      title: '既設予防',
      body: '未登録'
    },
    {
      title: '再施工',
      body: '未登録'
    },
    {
      title: 'イエシロアリ駆除',
      body:
        '現在イエシロアリが生息しています。\n\n' +
        '部分的な駆除では被害が他へ移り余計に被害が広がる可能性がありますので全面的な駆除、予防をおすすめいたします。'
    }
  ];

  var createDefaultBody = '';
  var phraseDraft = {};
  var shownRecordKey = null;
  var settingRecord = false;
  var saveSnapshot = null;

  // 床下状況写真の締め文。2件目が帳票の予備行（行29以降）に置いてあった文例。
  var PHOTO_BUILTIN = [
    {
      title: '被害確認（駆除推奨）',
      body:
        'この度は点検依頼ありがとうございました。\n' +
        'シロアリの生息、被害を確認しました。\n' +
        '被害の進行を止めるよう駆除工事をオススメいたします。\n' +
        'よろしくお願いいたします。'
    },
    {
      title: '生息なし（予防推奨）',
      body:
        '現在シロアリの進行中の被害や生息はありませんでした。\n' +
        'この状態を維持するために予防をオススメ致します。'
    }
  ];

  var minSlots = 4;
  var photoSlots = null;
  var currentEditable = false;
  var blobCache = {};
  var floorDraft = { plain: null, marked: null };
  var floorMarks = [];
  var selectedMarkIds = [];
  var floorMarkDraft = null;
  var floorMarkDrag = null;
  var floorMarkRange = false;
  var floorMarkHistory = [];
  var floorMarkBefore = null;
  var screenRecord = null;
  var floorRecordKey = '';

  function esc(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function rec() {
    var r = kintone.app.record.get();
    return r && r.record ? r.record : {};
  }

  var choiceState = {};
  var INITIAL_CHOICE_CODES = ['被害有無', '消毒歴', '井戸', '床下', '池', '動物', 'はつり', 'ねがらみ', '害虫', '換気', 'カビ', '土壌の湿気', '水漏れ'];

  function beginChoiceState(record, isCreate) {
    choiceState = { 種類: [], 動物種類: [] };
    INITIAL_CHOICE_CODES.forEach(function (code) {
      if (isCreate) {
        choiceState[code] = null;
        return;
      }
      var field = record && record[code];
      choiceState[code] = field && field.value ? field.value : null;
    });
    if (!isCreate && record && record['種類'] && Array.isArray(record['種類'].value)) {
      choiceState['種類'] = record['種類'].value.slice();
    }
    if (!isCreate && record && record['動物種類'] && Array.isArray(record['動物種類'].value)) {
      choiceState['動物種類'] = record['動物種類'].value.slice();
    }
  }

  function val(code) {
    if (currentEditable && Object.prototype.hasOwnProperty.call(choiceState, code)) {
      var chosen = choiceState[code];
      return chosen == null ? '' : chosen;
    }
    var f = rec()[code];
    return f ? f.value : '';
  }

  function formatJpDate(iso) {
    var m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return '';
    return Number(m[1]) + '年' + Number(m[2]) + '月' + Number(m[3]) + '日';
  }

  function floorFieldCode() {
    var r = rec();
    if (r['写真']) return '写真';
    if (r['間取り図']) return '間取り図';
    return '写真';
  }

  function rootEl() {
    return document.getElementById('survey-root');
  }

  function paintMirrors(code, value, source) {
    var root = rootEl();
    if (!root) return;
    root.querySelectorAll('[data-field="' + code + '"]').forEach(function (el) {
      if (el === source) return;
      if (el.value !== value) el.value = value || '';
    });
  }

  function paintDates() {
    var root = rootEl();
    if (!root) return;
    var text = formatJpDate(val('調査日')) || '　　年　　月　　日';
    root.querySelectorAll('.js-date-jp').forEach(function (el) {
      el.textContent = text;
    });
  }

  function paintCompany() {
    var root = rootEl();
    if (!root) return;
    var name = val('会社名') || COMPANY_DEFAULT;
    root.querySelectorAll('.js-company').forEach(function (el) {
      el.textContent = name;
    });
  }

  function paintBuilder(record) {
    var root = rootEl();
    if (!root) return;
    var r = record || rec();
    var users = r['調査担当'] && r['調査担当'].value;
    var text = '';
    if (Array.isArray(users)) {
      text = users.map(function (u) { return u.name || u.code || ''; }).filter(Boolean).join('、');
    }
    root.querySelectorAll('.js-builder').forEach(function (el) {
      el.textContent = text;
    });
  }

  function drafted(code) {
    if (Object.prototype.hasOwnProperty.call(phraseDraft, code)) return phraseDraft[code];
    var current = val(code);
    return current == null ? '' : current;
  }

  function setField(code, value, source) {
    if (code === BODY_FIELD || code === PHOTO_BODY_FIELD) {
      phraseDraft[code] = value || '';
      if (source) source.value = value || '';
      paintPhrase(code);
      return;
    }
    var app = kintone.app.record.get();
    if (!app || !app.record[code]) return;
    if (typeof value === 'string' || value == null) paintMirrors(code, value || '', source || null);
    if (app.record[code].value !== value) {
      app.record[code].value = value;
      settingRecord = true;
      try {
        kintone.app.record.set(app);
      } catch (err) {
        console.error(err);
      }
      setTimeout(function () { settingRecord = false; }, 500);
      if (code === '調査日') paintDates();
      if (code === '会社名') paintCompany();
      setTimeout(moveFloorPlan, 50);
    }
    if (source && (typeof value === 'string' || value == null)) source.value = value || '';
  }

  function paintPhrase(code) {
    if (!Object.prototype.hasOwnProperty.call(phraseDraft, code)) return;
    writeTextarea(code, phraseDraft[code]);
  }

  function writeTextarea(code, text) {
    var root = document.getElementById('survey-root');
    if (!root) return;
    var proto = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value');
    root.querySelectorAll('textarea[data-field="' + code + '"]').forEach(function (el) {
      if (proto && proto.set) proto.set.call(el, text);
      else el.value = text;
      el.defaultValue = text;
    });
  }

  function writeNativeText(code, text) {
    var wrap = null;
    try { wrap = kintone.app.record.getFieldElement(code); } catch (err) { return; }
    if (!wrap) return;
    var native = wrap.querySelector('textarea');
    if (!native) return;
    var proto = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value');
    if (proto && proto.set) proto.set.call(native, text);
    else native.value = text;
  }

  function rememberBody(code, text) {
    phraseDraft[code] = text;
    writeTextarea(code, text);
    writeNativeText(code, text);
    var ticks = 0;
    var timer = setInterval(function () {
      if (phraseDraft[code] !== text) {
        clearInterval(timer);
        return;
      }
      writeTextarea(code, text);
      if (++ticks >= 20) clearInterval(timer);
    }, 100);
  }

  function textareaAfter(ui) {
    var el = ui.nextElementSibling;
    while (el) {
      if (el.tagName === 'TEXTAREA') return el;
      el = el.nextElementSibling;
    }
    return ui.parentElement ? ui.parentElement.querySelector('textarea[data-field]') : null;
  }

  function phraseSelect(ui) {
    if (!ui) return null;
    var select = ui.querySelector('select');
    if (select) return select;
    var mid = ui.closest ? ui.closest('.survey-paper-mid') : null;
    return mid ? mid.querySelector('select.survey-phrase-select') : null;
  }

  function phraseBodyFromUi(ui) {
    var select = phraseSelect(ui);
    if (!select) return null;
    var opt = select.selectedIndex >= 0 ? select.options[select.selectedIndex] : null;
    if (!opt) return null;
    var title = String(opt.text || opt.textContent || '').trim();
    if (!title || title === 'テンプレートを選択' || select.value === '__register') return null;
    var encoded = opt.getAttribute('data-body');
    if (encoded) {
      try { return decodeURIComponent(encoded); } catch (err) {}
    }
    var area = textareaAfter(ui);
    var fieldCode = area ? area.getAttribute('data-field') : '';
    var lists = fieldCode === PHOTO_BODY_FIELD ? [PHOTO_BUILTIN, BUILTIN] : [BUILTIN, PHOTO_BUILTIN];
    var i;
    var j;
    for (i = 0; i < lists.length; i++) {
      for (j = 0; j < lists[i].length; j++) {
        if (lists[i][j].title === title) return lists[i][j].body;
      }
    }
    if (select._phrases) {
      var raw = opt.getAttribute('data-i');
      if (raw == null || raw === '') raw = opt.value;
      var idx = Number(raw);
      if (raw !== '' && select._phrases[idx]) return select._phrases[idx].body || '';
    }
    return null;
  }

  function phrasePreview(ui) {
    var mid = ui && ui.closest ? ui.closest('.survey-paper-mid') : null;
    if (!mid) return null;
    return {
      mid: mid,
      body: mid.querySelector('.survey-phrase-preview-body'),
      title: mid.querySelector('.survey-phrase-title')
    };
  }

  function paintPhrasePreview(ui) {
    var box = phrasePreview(ui);
    if (!box || !box.body) return;
    var body = phraseBodyFromUi(ui);
    if (!body) {
      clearPhrasePreview(ui);
      return;
    }
    var select = phraseSelect(ui);
    var opt = select && select.selectedIndex >= 0 ? select.options[select.selectedIndex] : null;
    var title = opt ? String(opt.text || opt.textContent || '').trim() : '';
    if (title === 'テンプレートを選択') title = '';
    box.body.value = body;
    if (box.title) box.title.value = title;
    box.mid.setAttribute('data-phrase-id', opt && opt.getAttribute('data-id') ? opt.getAttribute('data-id') : '');
    box.mid.classList.add('has-phrase-preview');
  }

  function clearPhrasePreview(ui) {
    var box = phrasePreview(ui);
    if (!box) return;
    if (box.body) box.body.value = '';
    if (box.title) box.title.value = '';
    box.mid.removeAttribute('data-phrase-id');
    box.mid.classList.remove('has-phrase-preview');
  }

  function openPhraseEditor(ui, fallbackBody) {
    var box = phrasePreview(ui);
    if (!box || !box.body) return;
    if (!box.mid.classList.contains('has-phrase-preview')) {
      var selected = phraseBodyFromUi(ui);
      box.body.value = selected != null ? selected : (fallbackBody || '');
      var select = phraseSelect(ui);
      var opt = select && select.selectedIndex > 0 ? select.options[select.selectedIndex] : null;
      if (box.title && opt && !box.title.value) box.title.value = String(opt.text || opt.textContent || '').trim();
      box.mid.setAttribute('data-phrase-id', opt && opt.getAttribute('data-id') ? opt.getAttribute('data-id') : '');
    }
    box.mid.classList.add('has-phrase-preview');
    if (box.title) box.title.focus();
  }

  function openNewPhrase(ui, fallbackBody) {
    var box = phrasePreview(ui);
    if (!box || !box.body) return;
    box.body.value = fallbackBody || '';
    if (box.title) box.title.value = '';
    box.mid.removeAttribute('data-phrase-id');
    box.mid.classList.add('has-phrase-preview');
    if (box.title) box.title.focus();
  }

  function applyPhraseUi(ui, mode) {
    var box = phrasePreview(ui);
    var edited = box && box.mid.classList.contains('has-phrase-preview') ? box.body.value : null;
    var body = edited != null ? edited : phraseBodyFromUi(ui);
    if (body == null) return;
    var area = textareaAfter(ui);
    if (!area) return;
    var code = area.getAttribute('data-field');
    if (!code) return;
    var next = body;
    if (mode === 'append' || mode === 'append-keep') {
      var cur = String(area.value || '').replace(/\s+$/, '');
      next = cur ? cur + '\n\n' + body : body;
    }
    rememberBody(code, next);
    if (mode !== 'keep' && mode !== 'append-keep') clearPhrasePreview(ui);
  }

  function phraseUiFrom(target) {
    if (!target || !target.closest) return null;
    var ui = target.closest('.survey-phrase-ui');
    if (!ui || !ui.closest('#survey-root')) return null;
    return ui;
  }

  if (!window.__surveyPhraseApply) {
    window.__surveyPhraseApply = true;
    function eventNode(e) {
      var node = e.target;
      if (node && node.nodeType !== 1) node = node.parentElement;
      return node;
    }
    document.addEventListener('click', function (e) {
      var node = eventNode(e);
      var btn = node && node.closest ? node.closest('.survey-phrase-insert, .survey-phrase-append') : null;
      if (!btn) return;
      var ui = phraseUiFrom(btn);
      if (!ui) return;
      e.preventDefault();
      applyPhraseUi(ui, btn.classList.contains('survey-phrase-append') ? 'append' : 'replace');
    }, true);
  }

  function radioHtml(name, options, current) {
    return options.map(function (o) {
      var checked = current === o ? ' checked' : '';
      return '<label class="opt"><input type="radio" name="' + name + '" value="' + esc(o) + '"' + checked + '> ' + esc(o) + '</label>';
    }).join('<span>・</span>');
  }

  function choiceHtml(name, options, current) {
    return options.map(function (o) {
      var on = current === o;
      return '<label class="opt' + (on ? ' is-on' : '') + '"><input type="radio" data-choice="' + esc(name) + '" name="choice-' + esc(name) + '" value="' + esc(o) + '"' + (on ? ' checked' : '') + '> ' + esc(o) + '</label>';
    }).join('<span>・</span>');
  }

  function detailChoiceClass(editable, value) {
    if (editable) return '';
    if (value === '無' || value === '未') return ' is-detail-hidden';
    return '';
  }

  function checkHtml(name, options, current) {
    var arr = Array.isArray(current) ? current : [];
    return options.map(function (o) {
      var checked = arr.indexOf(o) >= 0 ? ' checked' : '';
      return '<label class="opt"><input type="checkbox" data-check="' + name + '" value="' + esc(o) + '"' + checked + '> ' + esc(o) + '</label>';
    }).join('<span>・</span>');
  }

  function selectHtml(name, options, current) {
    return '<select data-field="' + name + '">' +
      '<option value=""></option>' +
      options.map(function (o) {
        return '<option value="' + esc(o) + '"' + (current === o ? ' selected' : '') + '>' + esc(o) + '</option>';
      }).join('') +
      '</select>';
  }

  function phraseBarHtml(className, phrases, titlePlaceholder, currentBody, withTitle) {
    var selectedIndex = -1;
    phrases.forEach(function (p, i) {
      if (selectedIndex < 0 && currentBody && p.body === currentBody) selectedIndex = i;
    });
    return (
      '<div class="survey-phrase-ui survey-no-print">' +
        '<select class="' + className + '">' +
          '<option value="">テンプレートを選択</option>' +
          phrases.map(function (p, i) {
            return '<option value="' + i + '" data-i="' + i + '"' + (p.id ? ' data-id="' + esc(p.id) + '"' : '') + ' data-body="' + encodeURIComponent(p.body || '') + '"' + (i === selectedIndex ? ' selected' : '') + '>' + esc(p.title) + '</option>';
          }).join('') +
          (className === 'survey-phrase-select' ? '<option value="__register" class="survey-phrase-register-option">+ テンプレート登録</option>' : '') +
        '</select>' +
        '<button type="button" class="survey-phrase-insert">反映</button>' +
        '<button type="button" class="survey-phrase-append">追記</button>' +
        (withTitle === false ? '' : '<input type="text" class="survey-phrase-title" placeholder="' + esc(titlePlaceholder) + '">') +
        '<button type="button" class="survey-phrase-save">テンプレート登録</button>' +
      '</div>'
    );
  }

  function paperHtml(editable, phrases) {
    var d = val('調査日') || '';
    var kindOpts = ['ヤマト', 'イエシロ'];
    var animalOpts = ['犬', '猫', '鳥', '魚'];
    var typeOpts = ['持家', '貸家', '店舗', '公共建物', '神社仏閣', 'その他'];
    var structOpts = ['木造', '鉄筋', '軽量鉄骨', 'その他'];
    var situationBody = drafted(BODY_FIELD) || createDefaultBody || '';
    var phraseBar = editable ? phraseBarHtml('survey-phrase-select', phrases, 'テンプレートタイトル', situationBody, false) : '';

    return (
      '<div class="survey-paper-wrap' + (editable ? '' : ' readonly') + '">' +
        '<div class="survey-paper-title">現地調査報告書</div>' +
        '<div class="survey-paper-date">' +
          '調査日　<input type="date" data-field="調査日" class="paper-date-picker survey-no-print" value="' + esc(d) + '">' +
          '<span class="js-date-jp"></span>' +
        '</div>' +
        '<div class="survey-paper-customer">' +
          '<div class="survey-paper-line">' +
            '<span class="lbl">氏名</span>' +
            '<input type="text" data-field="顧客名" value="' + esc(val('顧客名')) + '">' +
            '<span class="survey-paper-honor">様</span>' +
            '<span class="lbl" style="flex-basis:2.4em;letter-spacing:0;">TEL</span>' +
            '<span>（</span><input type="text" data-field="電話番号" value="' + esc(val('電話番号')) + '" style="flex:0.8"><span>）</span>' +
          '</div>' +
          '<div class="survey-paper-line">' +
            '<span class="lbl">住所</span>' +
            '<textarea data-field="顧客住所" rows="2">' + esc(val('顧客住所')) + '</textarea>' +
          '</div>' +
        '</div>' +
        '<div class="survey-paper-mid">' +
          '<div class="survey-paper-floor" id="paper-floorplan">' +
            '<div class="survey-paper-floor-label insert-chip survey-no-print">' +
              '<span class="insert-chip-label">＋ 間取図を挿入</span>' +
              '<span class="insert-chip-hint">クリックまたはタップ</span>' +
            '</div>' +
            '<img id="paper-floor-img" class="js-floor-img paper-floor-fill" alt="間取図">' +
            '<div class="floor-mark-layer" hidden><svg class="floor-mark-svg" viewBox="0 0 1000 1000" preserveAspectRatio="none"></svg></div>' +
            (editable
              ? '<div class="floor-mark-tools survey-no-print"><span class="floor-mark-hint">タップで番号、ドラッグで矢印</span><span class="floor-mark-actions"><button type="button" class="floor-mark-range">範囲選択</button><button type="button" class="floor-mark-undo" disabled>戻る</button><button type="button" class="floor-mark-delete" hidden>削除</button></span></div>'
              : '') +
            (editable
              ? '<label class="floor-marked-hit survey-no-print"><input type="file" accept="image/*" data-floor-role="marked"></label>' +
                '<div class="floor-side-actions survey-no-print">' +
                  '<label class="floor-file-btn" id="paper-floor-plain"><span class="floor-plain-label">元図を登録</span><input type="file" accept="image/*" data-floor-role="plain"></label>' +
                  '<label class="floor-file-btn" id="paper-floor-replace">差し替え<input type="file" accept="image/*" data-floor-role="marked"></label>' +
                '</div>'
              : '') +
          '</div>' +
          '<div class="survey-paper-right">' +
            '<div class="survey-paper-box">' +
              '<h3>白蟻被害</h3>' +
              '<div class="survey-paper-row"><span class="k">被害</span><span class="survey-paper-choices">' +
                choiceHtml('被害有無', ['有', '無'], val('被害有無')) +
              '</span></div>' +
              '<div class="survey-paper-row"><span class="k">種類</span><span class="survey-paper-choices">' +
                checkHtml('種類', kindOpts, val('種類')) +
              '</span></div>' +
            '</div>' +
            '<div class="survey-paper-box survey-paper-situation">' +
              '<h3>状況（被害程度）' + (editable ? '<button type="button" class="survey-phrase-toggle survey-no-print" aria-expanded="false">テンプレート</button>' : '') + '</h3>' +
              phraseBar +
              '<textarea data-field="状況_被害程度">' + esc(situationBody) + '</textarea>' +
            '</div>' +
          '</div>' +
          (editable
            ? '<aside class="survey-phrase-preview survey-no-print"><div class="survey-phrase-preview-title">反映する文章</div><textarea class="survey-phrase-preview-body"></textarea><input type="text" class="survey-phrase-title" placeholder="テンプレートタイトル"><div class="survey-phrase-preview-actions"><button type="button" class="survey-phrase-preview-apply">反映</button><button type="button" class="survey-phrase-preview-append">追記</button><button type="button" class="survey-phrase-preview-register">登録</button><button type="button" class="survey-phrase-preview-delete">削除</button></div></aside>'
            : '') +
        '</div>' +
        '<div class="survey-paper-row survey-no-print">' +
          '<span class="k" style="width:auto">現場詳細</span>' +
          '<span class="survey-paper-choices">' + radioHtml('現場詳細記載', ['記載する', '記載しない'], val('現場詳細記載') || '記載する') + '</span>' +
        '</div>' +
        '<div class="survey-paper-grid' + ((val('現場詳細記載') || '記載する') === '記載しない' ? ' is-hidden' : '') + '">' +
          '<div class="left-col">' +
            '<div class="survey-paper-item"><span class="k">面積</span>' +
              '<input type="number" data-field="面積" value="' + esc(val('面積')) + '">　㎡</div>' +
            '<div class="survey-paper-item"><span class="k">床高</span>' +
              '<input type="text" data-field="床高" value="' + esc(val('床高') || '約　４０') + '">　cm</div>' +
            '<div class="survey-paper-item"><span class="k">築年</span>' +
              '<input type="text" data-field="築年数" value="' + esc(val('築年数')) + '">　年</div>' +
            '<div class="survey-paper-item"><span class="k">建物種別</span>' +
              selectHtml('建物種別', typeOpts, val('建物種別')) + '</div>' +
            '<div class="survey-paper-item"><span class="k">建物構造</span>' +
              selectHtml('建物構造', structOpts, val('建物構造')) + '</div>' +
          '</div>' +
          '<div>' +
            '<div class="survey-paper-item' + detailChoiceClass(editable, val('消毒歴')) + '"><span class="k">消毒歴</span>' +
              '<span class="survey-paper-choices">' + choiceHtml('消毒歴', ['有', '無', '未'], val('消毒歴')) +
              '</span>　他社（<input type="text" data-field="他社_年前" value="' + esc(val('他社_年前')) + '" style="width:3em">）年前</div>' +
            '<div class="survey-paper-item' + detailChoiceClass(editable, val('井戸')) + '"><span class="k">井戸</span>' +
              '<span class="survey-paper-choices">' + choiceHtml('井戸', ['有', '無', '未'], val('井戸')) + '</span></div>' +
            '<div class="survey-paper-item' + detailChoiceClass(editable, val('床下')) + '"><span class="k">床下</span>' +
              '<span class="survey-paper-choices">' + choiceHtml('床下', ['コンクリート', '土', '未'], val('床下')) + '</span></div>' +
            '<div class="survey-paper-item' + detailChoiceClass(editable, val('池')) + '"><span class="k">池</span>' +
              '<span class="survey-paper-choices">' + choiceHtml('池', ['有', '無', '未'], val('池')) + '</span></div>' +
            '<div class="survey-paper-item' + detailChoiceClass(editable, val('動物')) + '"><span class="k">動物</span>' +
              '<span class="survey-paper-choices">' + choiceHtml('動物', ['有', '無', '未'], val('動物')) +
              '　' + checkHtml('動物種類', animalOpts, val('動物種類')) + '</span></div>' +
            '<div class="survey-paper-item' + detailChoiceClass(editable, val('はつり')) + '"><span class="k">はつり</span>' +
              '<span class="survey-paper-choices">' + choiceHtml('はつり', ['有', '無', '未'], val('はつり')) +
              '</span>　（<input type="text" data-field="はつり箇所" value="' + esc(val('はつり箇所')) + '" style="width:3em">）箇所</div>' +
            '<div class="survey-paper-item' + detailChoiceClass(editable, val('ねがらみ')) + '"><span class="k">ねがらみ</span>' +
              '<span class="survey-paper-choices">' + choiceHtml('ねがらみ', ['有', '無', '未'], val('ねがらみ')) + '</span></div>' +
            '<div class="survey-paper-item' + detailChoiceClass(editable, val('害虫')) + '"><span class="k">害虫</span>' +
              '<span class="survey-paper-choices">' + choiceHtml('害虫', ['有', '無', '未'], val('害虫')) +
              '</span>　<input type="text" data-field="害虫内容" value="' + esc(val('害虫内容')) + '" placeholder="有のとき入力"></div>' +
            '<div class="survey-paper-item' + detailChoiceClass(editable, val('換気')) + '"><span class="k">換気</span>' +
              '<span class="survey-paper-choices">' + choiceHtml('換気', ['良', '普', '悪', '未'], val('換気')) + '</span></div>' +
            '<div class="survey-paper-item' + detailChoiceClass(editable, val('カビ')) + '"><span class="k">カビ</span>' +
              '<span class="survey-paper-choices">' + choiceHtml('カビ', ['多', '中', '少', '未'], val('カビ')) + '</span></div>' +
            '<div class="survey-paper-item' + detailChoiceClass(editable, val('土壌の湿気')) + '"><span class="k">土壌の湿気</span>' +
              '<span class="survey-paper-choices">' + choiceHtml('土壌の湿気', ['多', '中', '少', '未'], val('土壌の湿気')) + '</span></div>' +
            '<div class="survey-paper-item' + detailChoiceClass(editable, val('水漏れ')) + '"><span class="k">水漏れ</span>' +
              '<span class="survey-paper-choices">' + choiceHtml('水漏れ', ['有', '無', '未'], val('水漏れ')) + '</span></div>' +
          '</div>' +
        '</div>' +
        '<div class="survey-paper-foot">' +
          '<div class="survey-paper-company js-company">' + esc(val('会社名') || COMPANY_DEFAULT) + '</div>' +
          '<div class="survey-paper-staff">担当　<input type="text" data-field="担当者名" value="' + esc(val('担当者名')) + '"></div>' +
        '</div>' +
      '</div>'
    );
  }

  function photoSheetHtml(editable, phrases) {
    var phraseBar = editable ? phraseBarHtml('photo-phrase-select', phrases, 'テンプレートタイトル', drafted(PHOTO_BODY_FIELD)) : '';
    return (
      '<div class="survey-a4 photo-sheet">' +
        '<div class="photo-title">現地状況写真</div>' +
        '<table class="photo-meta">' +
          '<tr><th>点検日時</th><td class="photo-date">' +
            '<input type="date" data-field="調査日" class="photo-date-picker survey-no-print" value="' + esc(val('調査日')) + '">' +
            '<span class="js-date-jp"></span>' +
          '</td></tr>' +
          '<tr><th>お名前</th><td class="photo-name">' +
            '<input type="text" data-field="顧客名" value="' + esc(val('顧客名')) + '">' +
            '<span>様邸</span>' +
          '</td></tr>' +
          '<tr><th>住所</th><td>' +
            '<textarea data-field="顧客住所" rows="2">' + esc(val('顧客住所')) + '</textarea>' +
          '</td></tr>' +
        '</table>' +
        '<div class="photo-grid" id="photo-grid"></div>' +
        (editable ? '<button type="button" id="photo-add" class="photo-add survey-no-print">写真枠を追加</button>' : '') +
        '<datalist id="photo-cap-presets">' +
          '<option value="蟻道（シロアリの通り道）">' +
          '<option value="蟻道">' +
        '</datalist>' +
        '<div class="photo-foot">' +
          phraseBar +
          '<textarea class="photo-comment" data-field="' + PHOTO_BODY_FIELD + '">' + esc(drafted(PHOTO_BODY_FIELD)) + '</textarea>' +
          '<div class="photo-company js-company">' + esc(val('会社名') || COMPANY_DEFAULT) + '</div>' +
        '</div>' +
      '</div>'
    );
  }

  function workSheetHtml() {
    return (
      '<div class="survey-a4 work-sheet">' +
        '<div class="work-title">施工報告書</div>' +
        '<div class="work-date">' +
          '<input type="date" data-field="調査日" class="survey-no-print" value="' + esc(val('調査日')) + '">' +
          '<span class="js-date-jp"></span>' +
        '</div>' +
        '<div class="work-name">' +
          '<span class="work-name-label">氏名：</span>' +
          '<input type="text" data-field="顧客名" value="' + esc(val('顧客名')) + '">' +
          '<span>様</span>' +
        '</div>' +
        '<div class="work-floor">' +
          '<div class="work-floor-head">【見 取 図】</div>' +
          '<div class="work-floor-body">' +
            '<div class="work-floor-empty" id="work-floor-empty">見取図</div>' +
            '<img id="work-floor-img" class="js-floor-img" alt="見取図">' +
          '</div>' +
        '</div>' +
        '<div class="work-comments">' +
          '<div class="work-comment">' +
            '<div class="work-comment-label">工事スタッフのコメント</div>' +
            '<textarea data-field="' + STAFF_FIELD + '">' + esc(val(STAFF_FIELD)) + '</textarea>' +
          '</div>' +
          '<div class="work-comment">' +
            '<div class="work-comment-label">担当営業のコメント</div>' +
            '<div class="work-sales">' + esc(SALES_COMMENT) + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="work-sign">' +
          '<div class="work-sign-company">' +
            '<div class="work-sign-name js-company">' + esc(val('会社名') || COMPANY_DEFAULT) + '</div>' +
            '<div>代表取締役　國方　浩二</div>' +
            '<div>本社　香川県高松市下田井町246-5</div>' +
          '</div>' +
          '<div class="work-sign-staff">' +
            '<div><span class="work-sign-k">工事担当</span><span class="js-builder"></span></div>' +
            '<div><span class="work-sign-k">担当営業</span><input type="text" data-field="担当者名" value="' + esc(val('担当者名')) + '"></div>' +
          '</div>' +
        '</div>' +
      '</div>'
    );
  }

  function shellHtml(editable, pack) {
    return (
      '<div id="survey-root" class="survey-root' + (editable ? '' : ' readonly') + '">' +
        '<div class="survey-sheet-nav survey-no-print">' +
          '<button type="button" data-sheet="survey" class="is-active">現地調査報告書</button>' +
          '<button type="button" data-sheet="photo">現地状況写真</button>' +
          '<button type="button" data-sheet="work">施工報告書</button>' +
          (editable ? '' : '<button type="button" class="survey-print">A4で印刷</button>') +
        '</div>' +
        '<div class="survey-sheet is-active" data-sheet="survey">' + paperHtml(editable, pack.situation) + '</div>' +
        '<div class="survey-sheet" data-sheet="photo">' + photoSheetHtml(editable, pack.photo) + '</div>' +
        '<div class="survey-sheet" data-sheet="work">' + workSheetHtml() + '</div>' +
      '</div>'
    );
  }

  function bindFields(scope) {
    if (!scope) return;
    scope.querySelectorAll('[data-field]').forEach(function (el) {
      var save = function () {
        setField(el.getAttribute('data-field'), el.value, el);
      };
      el.addEventListener('input', function () {
        var code = el.getAttribute('data-field');
        if (code === BODY_FIELD || code === PHOTO_BODY_FIELD) {
          phraseDraft[code] = el.value;
          writeNativeText(code, el.value);
        }
      });
      if ((el.getAttribute('data-field') === BODY_FIELD || el.getAttribute('data-field') === PHOTO_BODY_FIELD) &&
          !Object.prototype.hasOwnProperty.call(phraseDraft, el.getAttribute('data-field'))) {
        phraseDraft[el.getAttribute('data-field')] = el.value;
      }
      el.addEventListener('change', function () {
        var code = el.getAttribute('data-field');
        if (code === BODY_FIELD || code === PHOTO_BODY_FIELD) return;
        save();
      });
      el.addEventListener('blur', function (e) {
        var code = el.getAttribute('data-field');
        if (code === BODY_FIELD || code === PHOTO_BODY_FIELD) return;
        var next = e.relatedTarget;
        if (next && next.closest && next.closest('.survey-phrase-ui')) return;
        save();
      });
    });
  }

  function bindPhraseUi(scope, phrases, bodyCode, titlePrefix) {
    if (!scope) return;
    var select = scope.querySelector('.survey-phrase-ui select');
    var bodyEl = scope.querySelector('[data-field="' + bodyCode + '"]');
    if (!select || !bodyEl) return;

    select._phrases = phrases;
    if (bodyCode === BODY_FIELD) {
      var phraseUi = select.closest('.survey-phrase-ui');
      var preview = phraseUi && phraseUi.closest('.survey-paper-mid');
      var previewBox = preview && preview.querySelector('.survey-phrase-preview');
      if (previewBox) previewBox.insertBefore(select, previewBox.firstChild);
      var toggle = preview && preview.querySelector('.survey-phrase-toggle');
      if (toggle) {
        toggle.addEventListener('click', function () {
          var open = !preview.classList.contains('is-phrase-open');
          preview.classList.toggle('is-phrase-open', open);
          toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
          toggle.textContent = open ? '閉じる' : 'テンプレート';
        });
      }
      select.addEventListener('change', function () {
        if (select.value === '__register') {
          openNewPhrase(phraseUi, bodyEl.value);
          return;
        }
        paintPhrasePreview(phraseUi);
      });
      var applyBtn = preview && preview.querySelector('.survey-phrase-preview-apply');
      var appendBtn = preview && preview.querySelector('.survey-phrase-preview-append');
      var registerBtn = preview && preview.querySelector('.survey-phrase-preview-register');
      if (applyBtn) {
        applyBtn.addEventListener('click', function () {
          applyPhraseUi(phraseUi, 'keep');
        });
      }
      if (appendBtn) {
        appendBtn.addEventListener('click', function () {
          applyPhraseUi(phraseUi, 'append-keep');
        });
      }
      if (registerBtn) {
        registerBtn.addEventListener('click', function () {
          registerPhraseFromPreview(phraseUi, bodyCode, titlePrefix);
        });
      }
      var deleteBtn = preview && preview.querySelector('.survey-phrase-preview-delete');
      if (deleteBtn) {
        deleteBtn.addEventListener('click', function () {
          deletePhrasePreview(phraseUi);
        });
      }
    }

    var saveBtn = scope.querySelector('.survey-phrase-save');
    if (!saveBtn) return;
    saveBtn.onclick = function () {
      if (bodyCode === BODY_FIELD) {
        openPhraseEditor(select.closest('.survey-phrase-ui'), bodyEl.value);
        return;
      }
      var title = (scope.querySelector('.survey-phrase-title').value || '').trim();
      var body = (bodyEl.value || '').trim();
      if (!body) {
        alert('文章が空です。');
        return;
      }
      if (!title) title = body.slice(0, 20);
      postPhraseRecord(bodyCode, titlePrefix, title, body);
    };
  }

  function deletePhrasePreview(ui) {
    var box = phrasePreview(ui);
    if (!box) return;
    var id = box.mid.getAttribute('data-phrase-id');
    var title = box.title ? (box.title.value || '').trim() : '';
    if (!id) {
      alert('最初から入っているテンプレートは削除できません。');
      return;
    }
    if (!confirm((title ? '「' + title + '」' : 'このテンプレート') + 'を削除しますか？')) return;
    kintone.api(kintone.api.url('/k/v1/records', true), 'DELETE', {
      app: kintone.app.getId(),
      ids: [Number(id)]
    }).then(function () {
      var select = phraseSelect(ui);
      var opt = select && select.querySelector('option[data-id="' + id + '"]');
      if (opt) opt.remove();
      if (select) select.value = '';
      clearPhrasePreview(ui);
    }).catch(function (err) {
      alert('テンプレートの削除に失敗しました。');
      console.error(err);
    });
  }

  function registerPhraseFromPreview(ui, bodyCode, titlePrefix) {
    var box = phrasePreview(ui);
    if (!box) return;
    var title = box.title ? (box.title.value || '').trim() : '';
    var body = box.body ? (box.body.value || '').trim() : '';
    if (!body) {
      alert('文章が空です。');
      return;
    }
    if (!title) title = body.slice(0, 20);
    postPhraseRecord(bodyCode, titlePrefix, title, body);
  }

  function postPhraseRecord(bodyCode, titlePrefix, title, body) {
    var record = {};
    record[KIND_FIELD] = { value: '文例' };
    record[TITLE_FIELD] = { value: (titlePrefix || '') + title };
    record[bodyCode] = { value: body };
    kintone.api(kintone.api.url('/k/v1/record', true), 'POST', {
      app: kintone.app.getId(),
      record: record
    }).then(function () {
      alert('テンプレートを登録しました。再読み込み後に選択できます。');
    }).catch(function (err) {
      alert('テンプレートの登録に失敗しました。');
      console.error(err);
    });
  }

  function animalChoice(scope) {
    var chosen = '';
    scope.querySelectorAll('input[data-choice="動物"]').forEach(function (el) {
      if (el.checked) chosen = el.value;
    });
    return chosen;
  }

  function rememberChoice(code, value) {
    choiceState[code] = value;
  }

  function markChoiceGroup(scope, name) {
    if (!scope) return;
    scope.querySelectorAll('input[data-choice="' + name + '"]').forEach(function (el) {
      if (el.parentElement) el.parentElement.classList.toggle('is-on', el.checked);
    });
  }

  function choiceRow(input) {
    if (!input || !input.closest) return null;
    return input.closest('.survey-paper-item') || input.closest('.survey-paper-row');
  }

  function markRequiredGaps(codes) {
    var root = document.getElementById('survey-root');
    if (!root) return;
    root.querySelectorAll('.is-required-missing').forEach(function (el) {
      el.classList.remove('is-required-missing');
    });
    (codes || []).forEach(function (code) {
      if (code === '動物種類') {
        root.querySelectorAll('input[data-check="動物種類"]').forEach(function (el) {
          if (el.parentElement) el.parentElement.classList.add('is-required-missing');
        });
        return;
      }
      var row = choiceRow(root.querySelector('input[data-choice="' + code + '"]'));
      if (row) row.classList.add('is-required-missing');
    });
  }

  function syncAnimalTypes(scope, clearStored) {
    if (!scope) return;
    var allow = animalChoice(scope) === '有';
    scope.querySelectorAll('input[data-check="動物種類"]').forEach(function (el) {
      el.disabled = !allow;
      if (!allow) el.checked = false;
    });
    if (!allow && clearStored) rememberChoice('動物種類', []);
  }

  function bindPaper(scope, phrases, editable) {
    if (!editable || !scope) return;
    bindFields(scope);

    scope.querySelectorAll('input[type="radio"]').forEach(function (el) {
      el.addEventListener('change', function () {
        var choiceName = el.getAttribute('data-choice');
        if (choiceName) {
          rememberChoice(choiceName, el.value);
          markChoiceGroup(scope, choiceName);
          var pickedRow = choiceRow(el);
          if (pickedRow) pickedRow.classList.remove('is-required-missing');
          if (choiceName === '動物') {
            syncAnimalTypes(scope, true);
            if (el.value !== '有') {
              scope.querySelectorAll('input[data-check="動物種類"]').forEach(function (box) {
                if (box.parentElement) box.parentElement.classList.remove('is-required-missing');
              });
            }
          }
          return;
        }
        setField(el.name, el.value);
        if (el.name === '現場詳細記載') applyDetailVisibility();
      });
    });

    scope.querySelectorAll('input[type="checkbox"][data-check]').forEach(function (el) {
      el.addEventListener('change', function () {
        if (el.getAttribute('data-check') === '動物種類' && animalChoice(scope) !== '有') {
          el.checked = false;
          return;
        }
        var name = el.getAttribute('data-check');
        var selected = [];
        scope.querySelectorAll('input[data-check="' + name + '"]:checked').forEach(function (c) {
          selected.push(c.value);
        });
        rememberChoice(name, selected);
        if (name === '動物種類' && selected.length) {
          scope.querySelectorAll('input[data-check="動物種類"]').forEach(function (box) {
            if (box.parentElement) box.parentElement.classList.remove('is-required-missing');
          });
        }
      });
    });
    syncAnimalTypes(scope, false);

    bindPhraseUi(scope, phrases, BODY_FIELD, '');
  }

  function photoTableRows() {
    var table = rec()[PHOTO_TABLE];
    return (table && table.value) || [];
  }

  function emptyPhotoSlot() {
    return { fileKey: '', url: '', caption: '' };
  }

  function readPhotoRow(row) {
    var cap = row && row.value && row.value['箇所名'] ? row.value['箇所名'].value : '';
    var files = row && row.value && row.value['写真_行'] ? row.value['写真_行'].value : [];
    var fileKey = files && files[0] && files[0].fileKey ? files[0].fileKey : '';
    return {
      fileKey: fileKey,
      url: fileKey && blobCache[fileKey] ? blobCache[fileKey] : '',
      caption: cap || ''
    };
  }

  function rowFileKey(row) {
    var files = row && row.value && row.value['写真_行'] ? row.value['写真_行'].value : [];
    return files && files[0] && files[0].fileKey ? files[0].fileKey : '';
  }

  function seedPhotoSlots(record) {
    if (photoSlots) return photoSlots;
    var rows = record && record[PHOTO_TABLE] && Array.isArray(record[PHOTO_TABLE].value) ? record[PHOTO_TABLE].value : [];
    if (!rows.some(rowFileKey)) {
      try {
        var live = rec()[PHOTO_TABLE];
        var liveRows = live && Array.isArray(live.value) ? live.value : [];
        if (liveRows.some(rowFileKey)) rows = liveRows;
      } catch (e) {}
    }
    var n = Math.max(4, minSlots, rows.length);
    photoSlots = [];
    var i;
    for (i = 0; i < n; i++) photoSlots.push(readPhotoRow(rows[i]));
    return photoSlots;
  }

  function ensurePhotoSlots() {
    return seedPhotoSlots(screenRecord);
  }

  function paintPhotoSlot(index) {
    var slot = photoSlots && photoSlots[index];
    var img = document.querySelector('#photo-grid img[data-photo="' + index + '"]');
    if (!img || !slot) return;
    if (slot.fileKey) img.setAttribute('data-file-key', slot.fileKey);
    else img.removeAttribute('data-file-key');
    if (slot.url) {
      var parent = img.parentElement;
      var empty = parent && parent.querySelector('.photo-empty');
      if (parent) parent.classList.add('has-image');
      if (empty) empty.style.display = 'none';
      img.style.display = 'block';
      img.src = slot.url;
      return;
    }
    showSlotImage(img, slot.fileKey);
  }

  function uploadFile(file) {
    return new Promise(function (resolve, reject) {
      var form = new FormData();
      form.append('__REQUEST_TOKEN__', kintone.getRequestToken());
      form.append('file', file, file.name);
      var xhr = new XMLHttpRequest();
      xhr.open('POST', kintone.api.url('/k/v1/file', true));
      xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest');
      xhr.onload = function () {
        if (xhr.status < 200 || xhr.status >= 300) {
          reject(new Error('upload ' + xhr.status));
          return;
        }
        try {
          resolve(JSON.parse(xhr.responseText).fileKey);
        } catch (e) {
          reject(e);
        }
      };
      xhr.onerror = function () { reject(new Error('upload')); };
      xhr.send(form);
    });
  }

  function downloadFile(fileKey) {
    return new Promise(function (resolve, reject) {
      var xhr = new XMLHttpRequest();
      xhr.open('GET', kintone.api.url('/k/v1/file', true) + '?fileKey=' + encodeURIComponent(fileKey));
      xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest');
      xhr.responseType = 'blob';
      xhr.withCredentials = true;
      xhr.onload = function () {
        if (xhr.status < 200 || xhr.status >= 300 || !xhr.response) {
          reject(new Error('download ' + xhr.status));
          return;
        }
        resolve(xhr.response);
      };
      xhr.onerror = function () { reject(new Error('download')); };
      xhr.send();
    });
  }

  function loadImage(fileKey, img, done) {
    if (!fileKey || !img) return;
    if (blobCache[fileKey]) {
      img.src = blobCache[fileKey];
      img.style.display = 'block';
      if (done) done(blobCache[fileKey]);
      return;
    }
    var direct = kintone.api.url('/k/v1/file', true) + '?fileKey=' + encodeURIComponent(fileKey);
    img.onload = function () {
      img.style.display = 'block';
      if (done && !blobCache[fileKey]) done(img.src);
    };
    img.onerror = function () {
      img.onerror = null;
      var xhr = new XMLHttpRequest();
      xhr.open('GET', direct);
      xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest');
      xhr.responseType = 'blob';
      xhr.withCredentials = true;
      xhr.onload = function () {
        if (xhr.status !== 200) return;
        var url = URL.createObjectURL(xhr.response);
        blobCache[fileKey] = url;
        img.src = url;
        img.style.display = 'block';
        if (done) done(url);
      };
      xhr.send();
    };
    img.src = direct;
  }

  function showSlotImage(img, fileKey) {
    if (!img) return;
    var slot = img.parentElement;
    var empty = slot && slot.querySelector('.photo-empty');
    if (slot) slot.classList.toggle('has-image', !!fileKey);
    if (!fileKey) {
      img.removeAttribute('src');
      img.style.display = 'none';
      if (empty) empty.style.display = '';
      return;
    }
    if (empty) empty.style.display = 'none';
    img.style.display = 'block';
    loadImage(fileKey, img);
  }

  function renderPhotoGrid(editable) {
    var host = document.getElementById('photo-grid');
    if (!host) return;
    var slots = ensurePhotoSlots();
    var n = Math.max(4, minSlots, slots.length);
    var html = '';
    var i;
    for (i = 0; i < n; i++) {
      var slot = slots[i] || emptyPhotoSlot();
      if (!slots[i]) slots[i] = slot;
      var cap = slot.caption || '';
      var fileKey = slot.fileKey || '';
      html +=
        '<div class="photo-cell">' +
          '<div class="photo-cap">' +
            '<input type="text" data-cap="' + i + '" list="photo-cap-presets" value="' + esc(cap) + '" placeholder="箇所（例: 蟻道）">' +
          '</div>' +
          '<div class="photo-slot' + (fileKey ? ' has-image' : '') + '" data-pick="' + i + '">' +
            '<img alt="" data-photo="' + i + '"' + (fileKey ? ' data-file-key="' + esc(fileKey) + '"' : '') + '>' +
            '<div class="photo-empty insert-chip survey-no-print">' +
              '<span class="insert-chip-label">＋ 写真を挿入</span>' +
              '<span class="insert-chip-hint">クリックまたはタップ</span>' +
            '</div>' +
            (editable
              ? '<div class="photo-actions survey-no-print">' +
                  '<button type="button" class="photo-replace" data-replace="' + i + '">差し替え</button>' +
                  '<button type="button" class="photo-clear" data-clear="' + i + '">クリア</button>' +
                '</div>' +
                '<input type="file" accept="image/*" data-file="' + i + '" class="photo-file survey-no-print">'
              : '') +
          '</div>' +
        '</div>';
    }
    host.innerHTML = html;

    for (i = 0; i < n; i++) paintPhotoSlot(i);

    if (!editable) return;

    host.querySelectorAll('[data-cap]').forEach(function (input) {
      var save = function () {
        var index = Number(input.getAttribute('data-cap'));
        var slots = ensurePhotoSlots();
        while (slots.length <= index) slots.push(emptyPhotoSlot());
        slots[index].caption = input.value;
      };
      input.addEventListener('change', save);
      input.addEventListener('blur', save);
    });

    host.querySelectorAll('.photo-slot').forEach(function (slot) {
      slot.addEventListener('dragover', function (e) { e.preventDefault(); });
      slot.addEventListener('drop', function (e) {
        e.preventDefault();
        var file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (file) uploadToSlot(Number(slot.getAttribute('data-pick')), file);
      });
    });

    host.querySelectorAll('[data-file]').forEach(function (input) {
      input.addEventListener('change', function () {
        var file = input.files && input.files[0];
        input.value = '';
        if (file) uploadToSlot(Number(input.getAttribute('data-file')), file);
      });
    });

    host.querySelectorAll('[data-replace]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        var slot = btn.closest('.photo-slot');
        var input = slot && slot.querySelector('input[data-file]');
        if (input) input.click();
      });
    });

    host.querySelectorAll('[data-clear]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        var index = Number(btn.getAttribute('data-clear'));
        var slots = ensurePhotoSlots();
        while (slots.length <= index) slots.push(emptyPhotoSlot());
        slots[index].fileKey = '';
        slots[index].url = '';
        var fileInput = btn.parentElement && btn.parentElement.parentElement
          ? btn.parentElement.parentElement.querySelector('input[data-file]')
          : null;
        if (fileInput) fileInput.value = '';
        paintPhotoSlot(index);
      });
    });
  }

  function applyPhotoSlots(record, includeFiles) {
    if (!photoSlots) return '';
    var table = record[PHOTO_TABLE];
    if (!table) {
      table = { type: 'SUBTABLE', value: [] };
      record[PHOTO_TABLE] = table;
    }
    var host = document.getElementById('photo-grid');
    if (host) {
      host.querySelectorAll('[data-cap]').forEach(function (input) {
        var index = Number(input.getAttribute('data-cap'));
        while (photoSlots.length <= index) photoSlots.push(emptyPhotoSlot());
        photoSlots[index].caption = input.value;
      });
    }
    var pending = false;
    photoSlots.forEach(function (slot) {
      if (slot && slot.url && !slot.fileKey) pending = true;
    });
    if (pending) return '写真のアップロードが終わってから保存してください。';
    var existing = Array.isArray(table.value) ? table.value : [];
    table.value = photoRowsForSave(existing, 'blank');
    try { kintone.app.record.setFieldShown(PHOTO_TABLE, true); } catch (e) {}
    return '';
  }

  function photoRowsForSave(existing, mode) {
    var last = -1;
    var i;
    var slots = photoSlots || [];
    var forApi = mode === 'api';
    for (i = 0; i < slots.length; i++) {
      var slot = slots[i] || emptyPhotoSlot();
      var prev = existing && existing[i];
      var comment = prev && prev.value && prev.value['写真コメント'] ? prev.value['写真コメント'].value : '';
      if (slot.fileKey || String(slot.caption || '').trim() || String(comment || '').trim()) last = i;
    }
    var rows = [];
    for (i = 0; i <= last; i++) {
      var kept = slots[i] || emptyPhotoSlot();
      var previous = existing && existing[i];
      var note = previous && previous.value && previous.value['写真コメント'] ? previous.value['写真コメント'].value : '';
      var files = forApi && kept.fileKey ? [{ fileKey: kept.fileKey }] : [];
      var row = {
        value: {
          箇所名: forApi ? { value: kept.caption || '' } : { type: 'SINGLE_LINE_TEXT', value: kept.caption || '' },
          写真コメント: forApi ? { value: note || '' } : { type: 'SINGLE_LINE_TEXT', value: note || '' },
          写真_行: forApi ? { value: files } : { type: 'FILE', value: files }
        }
      };
      if (previous && previous.id) row.id = previous.id;
      rows.push(row);
    }
    return rows;
  }

  function refreshStoredPhotoKeys(event) {
    var existing = event.record[PHOTO_TABLE] && Array.isArray(event.record[PHOTO_TABLE].value) ? event.record[PHOTO_TABLE].value : [];
    var jobs = [];
    (photoSlots || []).forEach(function (slot, index) {
      if (!slot || !slot.fileKey || rowFileKey(existing[index]) !== slot.fileKey) return;
      var prev = existing[index].value['写真_行'].value[0] || {};
      var name = prev.name || ('photo-' + (index + 1) + '.png');
      var type = prev.contentType || 'image/png';
      jobs.push(downloadFile(slot.fileKey).then(function (blob) {
        var file = new File([blob], name, { type: blob.type || type });
        return uploadFile(file).then(function (fileKey) {
          if (slot.url) blobCache[fileKey] = slot.url;
          else if (blobCache[slot.fileKey]) blobCache[fileKey] = blobCache[slot.fileKey];
          slot.fileKey = fileKey;
        });
      }));
    });
    return Promise.all(jobs);
  }

  function floorFiles(record, code) {
    var r = record || rec();
    var field = r[code];
    return field && Array.isArray(field.value) ? field.value : [];
  }

  function displayFloorFile(record) {
    var marked = firstImageFile(floorFiles(record, floorFieldCode()));
    if (marked && marked.fileKey) return marked;
    return firstImageFile(floorFiles(record, PLAIN_FLOOR_FIELD));
  }

  function isImageFile(file) {
    if (!file) return false;
    var type = file.type || '';
    if (!type || type.indexOf('image/') === 0) return true;
    return /\.(png|jpe?g|gif|webp|bmp|heic|heif)$/i.test(file.name || '');
  }

  function floorRoleCode(role) {
    return role === 'plain' ? PLAIN_FLOOR_FIELD : floorFieldCode();
  }

  function nativeFileInput(code) {
    var el = null;
    try { el = kintone.app.record.getFieldElement(code); } catch (e) { return null; }
    if (!el) return null;
    var inputs = el.querySelectorAll('input[type="file"]');
    var i;
    for (i = 0; i < inputs.length; i++) {
      if (inputs[i].getAttribute('data-floor-role')) continue;
      if (inputs[i].closest && inputs[i].closest('#survey-root')) continue;
      return inputs[i];
    }
    return null;
  }

  function uploadFloorImage(file, role) {
    if (!isImageFile(file)) {
      alert('画像ファイルを選んでください。');
      return;
    }
    var preview = URL.createObjectURL(file);
    var roleKey = role === 'plain' ? 'plain' : 'marked';
    var code = floorRoleCode(role);
    floorDraft[roleKey] = { fileKey: '', url: preview, file: file, code: code };
    paintFloorPreview(currentFloorPreview());
    uploadFile(file).then(function (fileKey) {
      blobCache[fileKey] = preview;
      if (!floorDraft[roleKey] || floorDraft[roleKey].url !== preview) return;
      floorDraft[roleKey].fileKey = fileKey;
      paintFloorPreview(currentFloorPreview());
    }).catch(function (err) {
      console.error(err);
      alert((role === 'plain' ? '元図' : '記入済み') + 'のアップロードに失敗しました。');
    });
  }

  if (!window.__surveyFloorFile) {
    window.__surveyFloorFile = true;
    document.addEventListener('change', function (e) {
      var input = e.target;
      if (!input || !input.getAttribute || !input.getAttribute('data-floor-role')) return;
      if (!input.closest || !input.closest('#survey-root')) return;
      var file = input.files && input.files[0];
      var role = input.getAttribute('data-floor-role');
      input.value = '';
      if (file) uploadFloorImage(file, role);
    }, true);
  }

  function uploadToSlot(index, file) {
    if (!file || (file.type && file.type.indexOf('image/') !== 0)) {
      alert('画像ファイルを選んでください。');
      return;
    }
    var slots = ensurePhotoSlots();
    while (slots.length <= index) slots.push(emptyPhotoSlot());
    var preview = URL.createObjectURL(file);
    slots[index].url = preview;
    slots[index].fileKey = '';
    paintPhotoSlot(index);
    uploadFile(file).then(function (fileKey) {
      if (!photoSlots[index] || photoSlots[index].url !== preview) return;
      blobCache[fileKey] = preview;
      photoSlots[index].fileKey = fileKey;
      paintPhotoSlot(index);
    }).catch(function (err) {
      console.error(err);
      if (photoSlots[index] && photoSlots[index].url === preview) {
        photoSlots[index].url = '';
        paintPhotoSlot(index);
      }
      alert('写真のアップロードに失敗しました。');
    });
  }

  function firstImageFile(files) {
    var i;
    var fallback = null;
    for (i = 0; i < (files || []).length; i++) {
      var f = files[i];
      if (!f || !f.fileKey) continue;
      if (!fallback) fallback = f;
      var type = f.contentType || '';
      var name = f.name || '';
      if (!type || type.indexOf('image/') === 0 || /\.(png|jpe?g|gif|webp|bmp)$/i.test(name)) return f;
    }
    return fallback;
  }

  function currentFloorPreview() {
    if (floorDraft.marked && floorDraft.marked.url) return floorDraft.marked.url;
    if (floorDraft.plain && floorDraft.plain.url) return floorDraft.plain.url;
    return '';
  }

  function plainFloorReady() {
    if (floorDraft.plain && (floorDraft.plain.url || floorDraft.plain.fileKey)) return true;
    return !!firstImageFile(floorFiles(null, PLAIN_FLOOR_FIELD));
  }

  function refreshFloorChrome() {
    var box = document.getElementById('paper-floorplan');
    if (!box) return;
    var ready = plainFloorReady();
    box.classList.toggle('has-plain', ready);
    var label = box.querySelector('.floor-plain-label');
    if (label) label.textContent = ready ? '元図あり' : '元図を登録';
  }

  function paintFloorPreview(url) {
    var img = document.getElementById('paper-floor-img');
    var box = document.getElementById('paper-floorplan');
    if (box) {
      box.classList.toggle('has-image', !!url);
      box.style.backgroundImage = url ? 'url("' + String(url).replace(/"/g, '') + '")' : '';
      box.style.backgroundRepeat = 'no-repeat';
      box.style.backgroundPosition = 'center';
      box.style.backgroundSize = 'contain';
    }
    if (img) {
      if (!url) {
        img.removeAttribute('src');
        img.style.setProperty('display', 'none', 'important');
      } else {
        img.src = url;
        img.style.setProperty('display', 'block', 'important');
      }
    }
    refreshFloorChrome();
    placeFloorMarks();
  }

  function clamp01(value) {
    var n = Number(value);
    if (!isFinite(n)) return 0;
    if (n < 0) return 0;
    if (n > 1) return 1;
    return n;
  }

  function readFloorMarks(record) {
    var raw = record && record[MARK_FIELD] && record[MARK_FIELD].value;
    if (!raw) return [];
    var data;
    try { data = JSON.parse(raw); } catch (e) { return []; }
    var list = data && Array.isArray(data.marks) ? data.marks : [];
    return list.map(function (mark) {
      if (!mark || !mark.id) return null;
      if (mark.kind === 'number' && isFinite(mark.x) && isFinite(mark.y)) {
        return { id: String(mark.id), kind: 'number', x: clamp01(mark.x), y: clamp01(mark.y), n: Math.max(1, Number(mark.n) || 1) };
      }
      if (mark.kind === 'arrow' && isFinite(mark.x1) && isFinite(mark.y1) && isFinite(mark.x2) && isFinite(mark.y2)) {
        return { id: String(mark.id), kind: 'arrow', x1: clamp01(mark.x1), y1: clamp01(mark.y1), x2: clamp01(mark.x2), y2: clamp01(mark.y2) };
      }
      return null;
    }).filter(Boolean);
  }

  function nextMarkNumber() {
    var n = 0;
    floorMarks.forEach(function (mark) {
      if (mark.kind === 'number' && mark.n > n) n = mark.n;
    });
    return n + 1;
  }

  function markId() {
    return 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function floorMarkBox() {
    return document.getElementById('paper-floorplan');
  }

  function placeFloorMarks() {
    var box = floorMarkBox();
    var img = document.getElementById('paper-floor-img');
    var layer = box && box.querySelector('.floor-mark-layer');
    if (!box || !img || !layer) return;
    if (!box.classList.contains('has-image') || !img.naturalWidth || !img.naturalHeight) {
      layer.hidden = true;
      return;
    }
    var boxRect = box.getBoundingClientRect();
    var imgRect = img.getBoundingClientRect();
    var scale = Math.min(imgRect.width / img.naturalWidth, imgRect.height / img.naturalHeight);
    var width = img.naturalWidth * scale;
    var height = img.naturalHeight * scale;
    if (width < 2 || height < 2) {
      layer.hidden = true;
      return;
    }
    layer.hidden = false;
    layer.style.left = ((imgRect.left - boxRect.left) + (imgRect.width - width) / 2) + 'px';
    layer.style.top = ((imgRect.top - boxRect.top) + (imgRect.height - height) / 2) + 'px';
    layer.style.width = width + 'px';
    layer.style.height = height + 'px';
    paintFloorMarks();
  }

  function svgNode(tag, attrs) {
    var node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.keys(attrs || {}).forEach(function (key) {
      if (key === 'text') node.textContent = attrs[key];
      else node.setAttribute(key, attrs[key]);
    });
    return node;
  }

  function arrowGeometry(x1, y1, x2, y2) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    var ux = dx / len;
    var uy = dy / len;
    var head = Math.min(46, Math.max(24, len * 0.28));
    var wing = head * 0.48;
    var bx = x2 - ux * head;
    var by = y2 - uy * head;
    return {
      x1: x1, y1: y1, x2: bx, y2: by,
      head: x2 + ',' + y2 + ' ' + (bx - uy * wing) + ',' + (by + ux * wing) + ' ' + (bx + uy * wing) + ',' + (by - ux * wing)
    };
  }

  function markSelected(id) {
    return selectedMarkIds.indexOf(id) >= 0;
  }

  function snapshotMarks() {
    return { marks: JSON.parse(JSON.stringify(floorMarks)), selected: selectedMarkIds.slice() };
  }

  function rememberMarkChange(before) {
    if (!before) return;
    var sameMarks = JSON.stringify(before.marks) === JSON.stringify(floorMarks);
    var sameSelected = before.selected.length === selectedMarkIds.length && before.selected.every(function (id, i) { return id === selectedMarkIds[i]; });
    if (sameMarks && sameSelected) return;
    floorMarkHistory.push(before);
    if (floorMarkHistory.length > 40) floorMarkHistory.shift();
  }

  function undoFloorMarks() {
    var prev = floorMarkHistory.pop();
    if (!prev) return;
    floorMarks = prev.marks;
    selectedMarkIds = prev.selected.slice();
    floorMarkDraft = null;
    floorMarkDrag = null;
    paintFloorMarks();
  }

  function deleteSelectedMarks() {
    if (!selectedMarkIds.length) return;
    var before = snapshotMarks();
    var drop = {};
    selectedMarkIds.forEach(function (id) { drop[id] = true; });
    floorMarks = floorMarks.filter(function (mark) { return !drop[mark.id]; });
    selectedMarkIds = [];
    rememberMarkChange(before);
    paintFloorMarks();
  }

  function shiftMark(mark, origin, dx, dy) {
    if (mark.kind === 'number') {
      mark.x = clamp01(origin.x + dx);
      mark.y = clamp01(origin.y + dy);
      return;
    }
    mark.x1 = clamp01(origin.x1 + dx);
    mark.y1 = clamp01(origin.y1 + dy);
    mark.x2 = clamp01(origin.x2 + dx);
    mark.y2 = clamp01(origin.y2 + dy);
  }

  function pointInRect(x, y, left, top, right, bottom) {
    return x >= left && x <= right && y >= top && y <= bottom;
  }

  function segmentsCross(ax, ay, bx, by, cx, cy, dx, dy) {
    function cross(px, py, qx, qy, rx, ry) {
      return (qx - px) * (ry - py) - (qy - py) * (rx - px);
    }
    var d1 = cross(ax, ay, bx, by, cx, cy);
    var d2 = cross(ax, ay, bx, by, dx, dy);
    var d3 = cross(cx, cy, dx, dy, ax, ay);
    var d4 = cross(cx, cy, dx, dy, bx, by);
    return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
  }

  function marksInRect(x1, y1, x2, y2) {
    var left = Math.min(x1, x2);
    var right = Math.max(x1, x2);
    var top = Math.min(y1, y2);
    var bottom = Math.max(y1, y2);
    return floorMarks.filter(function (mark) {
      if (mark.kind === 'number') return pointInRect(mark.x, mark.y, left, top, right, bottom);
      if (pointInRect(mark.x1, mark.y1, left, top, right, bottom) || pointInRect(mark.x2, mark.y2, left, top, right, bottom)) return true;
      return segmentsCross(mark.x1, mark.y1, mark.x2, mark.y2, left, top, right, top) ||
        segmentsCross(mark.x1, mark.y1, mark.x2, mark.y2, right, top, right, bottom) ||
        segmentsCross(mark.x1, mark.y1, mark.x2, mark.y2, right, bottom, left, bottom) ||
        segmentsCross(mark.x1, mark.y1, mark.x2, mark.y2, left, bottom, left, top);
    });
  }

  function paintFloorMarks() {
    var box = floorMarkBox();
    var svg = box && box.querySelector('.floor-mark-svg');
    var del = box && box.querySelector('.floor-mark-delete');
    var undo = box && box.querySelector('.floor-mark-undo');
    var range = box && box.querySelector('.floor-mark-range');
    var hint = box && box.querySelector('.floor-mark-hint');
    if (!svg) return;
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    function drawArrow(x1, y1, x2, y2, color) {
      var parts = arrowGeometry(x1 * 1000, y1 * 1000, x2 * 1000, y2 * 1000);
      svg.appendChild(svgNode('line', {
        x1: parts.x1, y1: parts.y1, x2: parts.x2, y2: parts.y2,
        stroke: color, 'stroke-width': '16', 'stroke-linecap': 'round'
      }));
      svg.appendChild(svgNode('polygon', { points: parts.head, fill: color, stroke: color, 'stroke-width': '4' }));
    }
    var singleId = selectedMarkIds.length === 1 ? selectedMarkIds[0] : '';
    floorMarks.forEach(function (mark) {
      var on = markSelected(mark.id);
      var color = on ? '#c0392b' : '#1a1a1a';
      if (mark.kind === 'number') {
        svg.appendChild(svgNode('circle', {
          cx: mark.x * 1000, cy: mark.y * 1000, r: mark.n >= 10 ? 34 : 28,
          fill: '#fff', stroke: color, 'stroke-width': on ? '8' : '5'
        }));
        svg.appendChild(svgNode('text', {
          x: mark.x * 1000, y: mark.y * 1000, 'text-anchor': 'middle', 'dominant-baseline': 'central',
          'font-size': mark.n >= 10 ? 28 : 32, 'font-family': 'sans-serif', fill: color, text: String(mark.n)
        }));
      } else if (mark.kind === 'arrow') {
        drawArrow(mark.x1, mark.y1, mark.x2, mark.y2, color);
        if (on && mark.id === singleId) {
          svg.appendChild(svgNode('circle', { cx: mark.x1 * 1000, cy: mark.y1 * 1000, r: 12, fill: '#fff', stroke: color, 'stroke-width': '4' }));
          svg.appendChild(svgNode('circle', { cx: mark.x2 * 1000, cy: mark.y2 * 1000, r: 12, fill: '#fff', stroke: color, 'stroke-width': '4' }));
        }
      }
    });
    if (floorMarkDraft && floorMarkDraft.kind === 'range') {
      var rx = Math.min(floorMarkDraft.x1, floorMarkDraft.x2) * 1000;
      var ry = Math.min(floorMarkDraft.y1, floorMarkDraft.y2) * 1000;
      var rw = Math.abs(floorMarkDraft.x2 - floorMarkDraft.x1) * 1000;
      var rh = Math.abs(floorMarkDraft.y2 - floorMarkDraft.y1) * 1000;
      svg.appendChild(svgNode('rect', {
        x: rx, y: ry, width: rw, height: rh,
        fill: 'rgba(36,113,163,0.16)', stroke: '#2471a3', 'stroke-width': '4'
      }));
    } else if (floorMarkDraft) {
      drawArrow(floorMarkDraft.x1, floorMarkDraft.y1, floorMarkDraft.x2, floorMarkDraft.y2, '#2471a3');
    }
    if (del) del.hidden = !selectedMarkIds.length;
    if (undo) undo.disabled = !floorMarkHistory.length;
    if (range) range.classList.toggle('is-on', floorMarkRange);
    if (hint) hint.textContent = floorMarkRange ? 'ドラッグで囲むと複数選択' : 'タップで番号、ドラッグで矢印';
  }

  function markPoint(event, layer) {
    var rect = layer.getBoundingClientRect();
    return {
      x: clamp01((event.clientX - rect.left) / (rect.width || 1)),
      y: clamp01((event.clientY - rect.top) / (rect.height || 1))
    };
  }

  function pointDistance(ax, ay, bx, by, layer) {
    var rect = layer.getBoundingClientRect();
    var dx = (ax - bx) * rect.width;
    var dy = (ay - by) * rect.height;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function segmentDistance(px, py, x1, y1, x2, y2, layer) {
    var rect = layer.getBoundingClientRect();
    var ax = x1 * rect.width;
    var ay = y1 * rect.height;
    var bx = x2 * rect.width;
    var by = y2 * rect.height;
    var qx = px * rect.width;
    var qy = py * rect.height;
    var dx = bx - ax;
    var dy = by - ay;
    var len2 = dx * dx + dy * dy || 1;
    var t = ((qx - ax) * dx + (qy - ay) * dy) / len2;
    if (t < 0) t = 0;
    if (t > 1) t = 1;
    return Math.sqrt(Math.pow(ax + dx * t - qx, 2) + Math.pow(ay + dy * t - qy, 2));
  }

  function hitFloorMark(point, layer) {
    var i;
    var mark;
    for (i = floorMarks.length - 1; i >= 0; i--) {
      mark = floorMarks[i];
      if (mark.kind !== 'arrow') continue;
      if (pointDistance(point.x, point.y, mark.x1, mark.y1, layer) <= 14) return { mark: mark, part: 'start' };
      if (pointDistance(point.x, point.y, mark.x2, mark.y2, layer) <= 14) return { mark: mark, part: 'end' };
    }
    for (i = floorMarks.length - 1; i >= 0; i--) {
      mark = floorMarks[i];
      if (mark.kind === 'number' && pointDistance(point.x, point.y, mark.x, mark.y, layer) <= 18) return { mark: mark, part: 'body' };
      if (mark.kind === 'arrow' && segmentDistance(point.x, point.y, mark.x1, mark.y1, mark.x2, mark.y2, layer) <= 10) return { mark: mark, part: 'body' };
    }
    return null;
  }

  function copyMark(mark) {
    return JSON.parse(JSON.stringify(mark));
  }

  function bindFloorMarks(editable) {
    var box = floorMarkBox();
    var layer = box && box.querySelector('.floor-mark-layer');
    if (!box || !layer) return;
    if (layer.getAttribute('data-bound') !== '1') {
      layer.setAttribute('data-bound', '1');
      var img = document.getElementById('paper-floor-img');
      if (img) img.addEventListener('load', placeFloorMarks);
      if (window.ResizeObserver) new ResizeObserver(placeFloorMarks).observe(box);
      else window.addEventListener('resize', placeFloorMarks);
      if (editable) {
        var del = box.querySelector('.floor-mark-delete');
        var undo = box.querySelector('.floor-mark-undo');
        var rangeBtn = box.querySelector('.floor-mark-range');
        if (del) {
          del.addEventListener('click', function (event) {
            event.preventDefault();
            event.stopPropagation();
            deleteSelectedMarks();
          });
        }
        if (undo) {
          undo.addEventListener('click', function (event) {
            event.preventDefault();
            event.stopPropagation();
            undoFloorMarks();
          });
        }
        if (rangeBtn) {
          rangeBtn.addEventListener('click', function (event) {
            event.preventDefault();
            event.stopPropagation();
            floorMarkRange = !floorMarkRange;
            paintFloorMarks();
          });
        }
        layer.addEventListener('pointerdown', function (event) {
          if (event.button != null && event.button !== 0) return;
          var point = markPoint(event, layer);
          var hit = hitFloorMark(point, layer);
          floorMarkBefore = snapshotMarks();
          floorMarkDraft = null;
          if (hit && hit.part !== 'body') {
            selectedMarkIds = [hit.mark.id];
            floorMarkDrag = { part: hit.part, sx: point.x, sy: point.y, origin: copyMark(hit.mark), id: hit.mark.id };
          } else if (hit) {
            if (!markSelected(hit.mark.id)) selectedMarkIds = [hit.mark.id];
            floorMarkDrag = {
              part: 'move',
              sx: point.x,
              sy: point.y,
              origins: floorMarks.filter(function (mark) { return markSelected(mark.id); }).map(copyMark)
            };
          } else if (floorMarkRange) {
            floorMarkDrag = { part: 'range', sx: point.x, sy: point.y };
            floorMarkDraft = { kind: 'range', x1: point.x, y1: point.y, x2: point.x, y2: point.y };
          } else {
            selectedMarkIds = [];
            floorMarkDrag = { part: 'create', sx: point.x, sy: point.y };
            floorMarkDraft = { kind: 'arrow', x1: point.x, y1: point.y, x2: point.x, y2: point.y };
          }
          try { layer.setPointerCapture(event.pointerId); } catch (e) {}
          paintFloorMarks();
          event.preventDefault();
        });
        layer.addEventListener('pointermove', function (event) {
          if (!floorMarkDrag) return;
          var point = markPoint(event, layer);
          if (floorMarkDrag.part === 'create' || floorMarkDrag.part === 'range') {
            floorMarkDraft = {
              kind: floorMarkDrag.part === 'range' ? 'range' : 'arrow',
              x1: floorMarkDrag.sx,
              y1: floorMarkDrag.sy,
              x2: point.x,
              y2: point.y
            };
            paintFloorMarks();
            return;
          }
          var dx = point.x - floorMarkDrag.sx;
          var dy = point.y - floorMarkDrag.sy;
          if (floorMarkDrag.part === 'move') {
            floorMarkDrag.origins.forEach(function (origin) {
              var mark = null;
              floorMarks.forEach(function (item) { if (item.id === origin.id) mark = item; });
              if (mark) shiftMark(mark, origin, dx, dy);
            });
            paintFloorMarks();
            return;
          }
          var mark = null;
          floorMarks.forEach(function (item) { if (item.id === floorMarkDrag.id) mark = item; });
          if (!mark) return;
          if (floorMarkDrag.part === 'start') {
            mark.x1 = point.x;
            mark.y1 = point.y;
          } else if (floorMarkDrag.part === 'end') {
            mark.x2 = point.x;
            mark.y2 = point.y;
          }
          paintFloorMarks();
        });
        function finishMark(event) {
          if (!floorMarkDrag) return;
          var point = markPoint(event, layer);
          if (floorMarkDrag.part === 'create') {
            var moved = pointDistance(floorMarkDrag.sx, floorMarkDrag.sy, point.x, point.y, layer);
            var made = moved < 8
              ? { id: markId(), kind: 'number', x: floorMarkDrag.sx, y: floorMarkDrag.sy, n: nextMarkNumber() }
              : { id: markId(), kind: 'arrow', x1: floorMarkDrag.sx, y1: floorMarkDrag.sy, x2: point.x, y2: point.y };
            floorMarks.push(made);
            selectedMarkIds = [made.id];
          } else if (floorMarkDrag.part === 'range') {
            var span = pointDistance(floorMarkDrag.sx, floorMarkDrag.sy, point.x, point.y, layer);
            selectedMarkIds = span < 6 ? [] : marksInRect(floorMarkDrag.sx, floorMarkDrag.sy, point.x, point.y).map(function (mark) { return mark.id; });
          }
          rememberMarkChange(floorMarkBefore);
          floorMarkBefore = null;
          floorMarkDraft = null;
          floorMarkDrag = null;
          paintFloorMarks();
        }
        layer.addEventListener('pointerup', finishMark);
        layer.addEventListener('pointercancel', function () {
          if (floorMarkBefore) {
            floorMarks = floorMarkBefore.marks;
            selectedMarkIds = floorMarkBefore.selected.slice();
          }
          floorMarkBefore = null;
          floorMarkDraft = null;
          floorMarkDrag = null;
          paintFloorMarks();
        });
        if (!window.__floorMarkKeys) {
          window.__floorMarkKeys = true;
          document.addEventListener('keydown', function (event) {
            if (event.key !== 'Delete' && event.key !== 'Backspace') return;
            var tag = event.target && event.target.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || (event.target && event.target.isContentEditable)) return;
            var root = document.getElementById('survey-root');
            if (!selectedMarkIds.length || !root || root.classList.contains('readonly')) return;
            deleteSelectedMarks();
            event.preventDefault();
          });
        }
      }
    }
    placeFloorMarks();
  }

  function savedMarkedFile(record) {
    if (!record) return null;
    var file = firstImageFile(floorFiles(record, '写真')) || firstImageFile(floorFiles(record, '間取り図'));
    if (!file || !file.fileKey) return null;
    return { file: file, code: record['写真'] ? '写真' : '間取り図' };
  }

  function rememberSavedFloor(record) {
    if (!record) return;
    var marked = savedMarkedFile(record);
    if (marked) {
      var current = floorDraft.marked;
      if (!current || (!current.url && !current.file)) {
        floorDraft.marked = {
          fileKey: marked.file.fileKey,
          url: blobCache[marked.file.fileKey] || '',
          file: null,
          code: marked.code
        };
      }
    }
    var plain = firstImageFile(floorFiles(record, PLAIN_FLOOR_FIELD));
    if (plain && plain.fileKey) {
      var plainCurrent = floorDraft.plain;
      if (!plainCurrent || (!plainCurrent.url && !plainCurrent.file)) {
        floorDraft.plain = {
          fileKey: plain.fileKey,
          url: blobCache[plain.fileKey] || '',
          file: null,
          code: PLAIN_FLOOR_FIELD
        };
      }
    }
  }

  function showFloorImage(record) {
    rememberSavedFloor(record);
    rememberSavedFloor(screenRecord);
    var url = currentFloorPreview();
    if (!url) {
      try { rememberSavedFloor(rec()); } catch (e) { /* 編集中は get が空でも保存済み下書きを使う */ }
    }
    url = currentFloorPreview();
    if (url) {
      paintFloorPreview(url);
      var filled = document.getElementById('work-floor-empty');
      if (filled) filled.style.display = 'none';
      return;
    }
    var draft = floorDraft.marked && floorDraft.marked.fileKey ? floorDraft.marked
      : (floorDraft.plain && floorDraft.plain.fileKey ? floorDraft.plain : null);
    var empty = document.getElementById('work-floor-empty');
    if (!draft) {
      paintFloorPreview('');
      if (empty) empty.style.display = '';
      return;
    }
    if (empty) empty.style.display = 'none';
    if (blobCache[draft.fileKey]) {
      draft.url = blobCache[draft.fileKey];
      paintFloorPreview(draft.url);
      return;
    }
    var box = document.getElementById('paper-floorplan');
    if (box) box.classList.add('has-image');
    document.querySelectorAll('.js-floor-img').forEach(function (img) {
      img.style.setProperty('display', 'block', 'important');
      loadImage(draft.fileKey, img, function (ready) {
        draft.url = ready;
        paintFloorPreview(ready);
      });
    });
    refreshFloorChrome();
  }

  function hideOffscreen(el) {
    if (!el) return;
    el.style.setProperty('position', 'absolute', 'important');
    el.style.setProperty('left', '-10000px', 'important');
    el.style.setProperty('top', '0', 'important');
    el.style.setProperty('width', '1px', 'important');
    el.style.setProperty('height', '1px', 'important');
    el.style.setProperty('overflow', 'hidden', 'important');
    el.style.setProperty('margin', '0', 'important');
    el.style.setProperty('padding', '0', 'important');
  }

  function fieldShell(code) {
    var el = null;
    try { el = kintone.app.record.getFieldElement(code); } catch (e) { return null; }
    if (!el) return null;
    return el.closest('.subtable-row-gaia') || el.closest('.row-gaia') || el.closest('.control-gaia') || el;
  }

  function hideFieldRow(code) {
    var shell = fieldShell(code);
    if (!shell) return;
    if (shell.querySelector('#user-js-report_paper, #survey-root')) return;
    hideOffscreen(shell);
  }

  function parkNativeAttachments() {
    var layout = document.querySelector('#record-gaia .layout-gaia');
    if (!layout) return;
    var fileShell = fieldShell(PLAIN_FLOOR_FIELD) || fieldShell('写真') || fieldShell('間取り図');
    var tableShell = fieldShell(PHOTO_TABLE);
    if (tableShell && layout.contains(tableShell)) {
      if (fileShell && layout.contains(fileShell)) layout.insertBefore(tableShell, fileShell.nextSibling);
      else layout.appendChild(tableShell);
    }
    ['写真', '間取り図', PLAIN_FLOOR_FIELD, PHOTO_TABLE].forEach(hideFieldRow);
    layout.querySelectorAll(':scope > .subtable-row-gaia').forEach(hideOffscreen);
  }

  function hideNative() {
    HIDE_CODES.forEach(function (code) {
      if (code === BODY_FIELD || code === PHOTO_BODY_FIELD) return;
      if (code === PHOTO_TABLE || code === PLAIN_FLOOR_FIELD || code === MARK_FIELD) return;
      try { kintone.app.record.setFieldShown(code, false); } catch (e) {}
    });
    ['写真', '間取り図', PLAIN_FLOOR_FIELD, PHOTO_TABLE].forEach(function (code) {
      try { kintone.app.record.setFieldShown(code, true); } catch (e) {}
    });
    parkNativeAttachments();
    [BODY_FIELD, PHOTO_BODY_FIELD, MARK_FIELD].forEach(function (code) {
      try { kintone.app.record.setFieldShown(code, true); } catch (e) {}
      hideFieldRow(code);
    });
  }

  function moveFloorPlan() {
    try { kintone.app.record.setFieldShown(floorFieldCode(), true); } catch (e) {}
    hideFieldRow(floorFieldCode());
  }

  function placeFieldsBelowPaper() {
    var layout = document.querySelector('#record-gaia .layout-gaia');
    var root = document.getElementById('survey-root');
    if (!layout || !root || !root.parentNode) return;
    if (root.getAttribute('data-rows-placed') === '1') return;
    var rows = Array.prototype.filter.call(layout.children, function (el) {
      return el.classList && el.classList.contains('row-gaia');
    });
    if (rows.length < 3) return;
    var chunk = rows.slice(2, 18);
    var anchor = root;
    chunk.forEach(function (row) {
      if (!row || row.contains(root)) return;
      anchor.parentNode.insertBefore(row, anchor.nextSibling);
      anchor = row;
    });
    root.setAttribute('data-rows-placed', '1');
    parkNativeAttachments();
  }

  function loosenSpace(space) {
    var el = space;
    var i;
    for (i = 0; i < 3 && el && el !== document.body; i++) {
      el.style.setProperty('height', 'auto', 'important');
      el.style.setProperty('max-height', 'none', 'important');
      el.style.setProperty('overflow', 'visible', 'important');
      el = el.parentElement;
    }
  }

  function fetchPhrases() {
    var query = KIND_FIELD + ' in ("文例") order by レコード番号 desc limit 100';
    return kintone.api(kintone.api.url('/k/v1/records', true), 'GET', {
      app: kintone.app.getId(),
      query: query,
      fields: ['$id', TITLE_FIELD, BODY_FIELD, PHOTO_BODY_FIELD]
    }).then(function (res) {
      var situation = [];
      var photo = [];
      (res.records || []).forEach(function (r) {
        var title = (r[TITLE_FIELD] && r[TITLE_FIELD].value) || ('テンプレート #' + r.$id.value);
        var situationBody = (r[BODY_FIELD] && r[BODY_FIELD].value) || '';
        var photoBody = (r[PHOTO_BODY_FIELD] && r[PHOTO_BODY_FIELD].value) || '';
        if (title.indexOf(PHOTO_TITLE_PREFIX) === 0) {
          var body = photoBody || situationBody;
          if (body) photo.push({ title: title.slice(PHOTO_TITLE_PREFIX.length), body: body });
          return;
        }
        if (situationBody) situation.push({ id: r.$id.value, title: title, body: situationBody });
      });
      return {
        situation: BUILTIN.concat(situation),
        photo: PHOTO_BUILTIN.concat(photo)
      };
    }).catch(function () {
      return { situation: BUILTIN, photo: PHOTO_BUILTIN };
    });
  }

  function paintChoiceChecks(root) {
    if (!root) return;
    root.querySelectorAll('input[data-choice]').forEach(function (el) {
      var chosen = val(el.getAttribute('data-choice'));
      var on = chosen === el.value;
      el.checked = on;
      if (el.parentElement) el.parentElement.classList.toggle('is-on', on);
    });
  }

  function bindShell(root, pack, editable) {
    root.querySelectorAll('.survey-sheet-nav button[data-sheet]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var name = btn.getAttribute('data-sheet');
        root.querySelectorAll('.survey-sheet').forEach(function (sheet) {
          sheet.classList.toggle('is-active', sheet.getAttribute('data-sheet') === name);
        });
        root.querySelectorAll('.survey-sheet-nav button[data-sheet]').forEach(function (b) {
          b.classList.toggle('is-active', b === btn);
        });
        if (name === 'survey') moveFloorPlan();
        if (name === 'work') showFloorImage();
      });
    });
    if (editable) {
      [
        root.querySelector('.photo-date'),
        root.querySelector('.survey-paper-date')
      ].forEach(function (cell) {
        var input = cell && cell.querySelector('input[type="date"]');
        var label = cell && cell.querySelector('.js-date-jp');
        if (!input || !label) return;
        label.addEventListener('click', function () {
          if (typeof input.showPicker === 'function') {
            try {
              input.showPicker();
              return;
            } catch (err) {}
          }
          input.focus();
          input.click();
        });
      });
    }
    var printBtn = root.querySelector('.survey-print');
    if (printBtn) {
      printBtn.addEventListener('click', function () {
        window.print();
      });
    }
    bindPaper(root.querySelector('.survey-sheet[data-sheet="survey"]'), pack.situation, editable);
    bindFloorMarks(editable);
    if (editable) {
      bindFields(root.querySelector('.survey-sheet-nav'));
      bindFields(root.querySelector('.survey-sheet[data-sheet="photo"]'));
      bindFields(root.querySelector('.survey-sheet[data-sheet="work"]'));
      bindPhraseUi(root.querySelector('.survey-sheet[data-sheet="photo"]'), pack.photo, PHOTO_BODY_FIELD, PHOTO_TITLE_PREFIX);
      var addBtn = document.getElementById('photo-add');
      if (addBtn) {
        addBtn.addEventListener('click', function () {
          minSlots += 1;
          renderPhotoGrid(true);
        });
      }
    }
  }

  function pinSheetNav() {
    var root = document.getElementById('survey-root');
    if (!root || root.classList.contains('readonly')) return;
    var nav = root.querySelector('.survey-sheet-nav');
    var bar = document.querySelector('.gaia-argoui-app-edit-buttons-contents');
    if (!nav || !bar) return;
    var bottom = Math.round(bar.getBoundingClientRect().bottom);
    if (bottom < 1) return;
    nav.style.top = bottom + 'px';
  }

  function watchSheetNav() {
    pinSheetNav();
    clearTimeout(watchSheetNav.soon);
    clearTimeout(watchSheetNav.later);
    watchSheetNav.soon = setTimeout(pinSheetNav, 120);
    watchSheetNav.later = setTimeout(pinSheetNav, 360);
  }

  function scrollRecordToTop() {
    window.scrollTo(0, 0);
    [document.scrollingElement, document.documentElement, document.body, document.querySelector('.container-gaia'), document.getElementById('record-gaia')].forEach(function (el) {
      if (el) el.scrollTop = 0;
    });
  }

  function render(editable) {
    currentEditable = editable;
    hideNative();
    var space = kintone.app.record.getSpaceElement(PAPER_SPACE);
    if (!space) return Promise.resolve();
    loosenSpace(space);
    return fetchPhrases().then(function (pack) {
      space.innerHTML = shellHtml(editable, pack);
      bindShell(space, pack, editable);
      renderPhotoGrid(editable);
      paintChoiceChecks(space);
      setTimeout(function () { paintChoiceChecks(space); }, 0);
      setTimeout(function () { paintChoiceChecks(space); }, 300);
      if (!editable) {
        space.querySelectorAll('.survey-sheet input, .survey-sheet textarea, .survey-sheet select').forEach(function (el) {
          el.disabled = true;
        });
      }
      showFloorImage();
      paintDates();
      paintCompany();
      paintBuilder();
      applyDetailVisibility();
      placeFieldsBelowPaper();
      setTimeout(moveFloorPlan, 50);
      setTimeout(moveFloorPlan, 400);
      setTimeout(hideNative, 0);
      setTimeout(hideNative, 300);
      setTimeout(parkNativeAttachments, 800);
      setTimeout(placeFieldsBelowPaper, 0);
      setTimeout(placeFieldsBelowPaper, 300);
      if (editable) {
        if (!watchSheetNav.bound) {
          watchSheetNav.bound = true;
          window.addEventListener('scroll', watchSheetNav, { passive: true });
        }
        watchSheetNav();
        scrollRecordToTop();
        [0, 100, 450].forEach(function (ms) {
          setTimeout(scrollRecordToTop, ms);
          setTimeout(pinSheetNav, ms);
        });
      }
    });
  }

  var printState = null;

  function fitPrintPaper(paper) {
    paper.style.zoom = '';
    paper.style.transform = 'none';
    paper.style.width = '100%';
    paper.style.maxWidth = 'none';
    paper.style.height = '100%';
    paper.classList.add('is-page-fill');
  }

  function fitSituationForPrint(paper) {
    if (!paper) return;
    paper.querySelectorAll('.survey-paper-situation textarea').forEach(function (el) {
      el.style.overflow = 'hidden';
      el.style.resize = 'none';
      var size = 13;
      var guard = 0;
      el.style.fontSize = size + 'px';
      while (el.scrollHeight > el.clientHeight + 1 && size > 7 && guard < 24) {
        size = Math.round((size - 0.5) * 10) / 10;
        el.style.fontSize = size + 'px';
        guard += 1;
      }
    });
  }

  function clearSituationPrintFit(paper) {
    if (!paper) return;
    paper.querySelectorAll('.survey-paper-situation textarea').forEach(function (el) {
      el.style.overflow = '';
      el.style.resize = '';
      el.style.fontSize = '';
    });
  }

  function mountPrint() {
    if (printState) return;
    var sheet = document.querySelector('#survey-root .survey-sheet.is-active');
    var paper = sheet && sheet.firstElementChild;
    if (!paper) return;
    var single = !paper.classList.contains('photo-sheet');
    var mount = document.createElement('div');
    mount.className = 'survey-print-mount' + (single ? ' is-single' : '');
    document.body.appendChild(mount);
    mount.appendChild(paper);
    document.body.classList.add('survey-printing');
    if (single) {
      fitPrintPaper(paper);
    } else {
      paper.style.width = '100%';
      paper.style.maxWidth = 'none';
    }
    placeFloorMarks();
    fitSituationForPrint(paper);
    setTimeout(function () {
      placeFloorMarks();
      fitSituationForPrint(paper);
    }, 0);
    printState = { mount: mount, paper: paper, parent: sheet };
  }

  function restorePrint() {
    document.body.classList.remove('survey-printing');
    if (!printState) return;
    var state = printState;
    state.paper.style.zoom = '';
    state.paper.style.transform = '';
    state.paper.style.width = '';
    state.paper.style.maxWidth = '';
    state.paper.style.height = '';
    state.paper.classList.remove('is-page-fill');
    clearSituationPrintFit(state.paper);
    state.parent.appendChild(state.paper);
    state.mount.remove();
    printState = null;
    placeFloorMarks();
  }

  if (!window.__surveyPrintBound) {
    window.__surveyPrintBound = true;
    window.addEventListener('beforeprint', function () {
      mountPrint();
    });
    window.addEventListener('afterprint', function () {
      restorePrint();
    });
  }

  ['調査日', '顧客名', '電話番号', '顧客住所', '担当者名', '会社名', PHOTO_BODY_FIELD, STAFF_FIELD].forEach(function (code) {
    kintone.events.on([
      'app.record.create.change.' + code,
      'app.record.edit.change.' + code
    ], function (event) {
      var field = event.record[code];
      var value = field ? field.value : '';
      if (typeof value === 'string' || value == null) paintMirrors(code, value || '', null);
      if (code === '調査日') paintDates();
      if (code === '会社名') paintCompany();
      return event;
    });
  });

  kintone.events.on([
    'app.record.create.change.調査担当',
    'app.record.edit.change.調査担当'
  ], function (event) {
    paintBuilder(event.record);
    return event;
  });

  kintone.events.on([
    'app.record.create.change.写真',
    'app.record.edit.change.写真',
    'app.record.create.change.間取図_プレーン',
    'app.record.edit.change.間取図_プレーン'
  ], function (event) {
    showFloorImage(event.record);
    return event;
  });

  function recordKey(event) {
    if (event.recordId) return String(event.recordId);
    if (event.record && event.record.$id && event.record.$id.value) return String(event.record.$id.value);
    return 'new';
  }

  function applyDetailVisibility() {
    var root = document.getElementById('survey-root');
    if (!root) return;
    var grid = root.querySelector('.survey-paper-grid');
    if (!grid) return;
    var checked = root.querySelector('input[name="現場詳細記載"]:checked');
    grid.classList.toggle('is-hidden', !!(checked && checked.value === '記載しない'));
  }

  function fieldText(record, code) {
    if (!record || !record[code] || record[code].value == null) return '';
    return String(record[code].value);
  }

  function apiRecord(method, path, body) {
    return kintone.api(kintone.api.url(path, true), method, body);
  }

  function putAppRecord(appId, id, record) {
    return apiRecord('PUT', '/k/v1/record', { app: appId, id: Number(id), record: record });
  }

  function hasFiles(field) {
    return !!(field && Array.isArray(field.value) && field.value.length);
  }

  function attachCreatedImages(recordId) {
    var marked = floorDraft.marked && floorDraft.marked.fileKey ? floorDraft.marked : null;
    var plain = floorDraft.plain && floorDraft.plain.fileKey ? floorDraft.plain : null;
    var wantPhotos = (photoSlots || []).some(function (slot) { return slot && slot.fileKey; });
    if (!recordId || (!marked && !plain && !wantPhotos)) return Promise.resolve();
    return apiRecord('GET', '/k/v1/record', { app: kintone.app.getId(), id: recordId }).then(function (res) {
      var current = (res && res.record) || {};
      var patch = {};
      var markedCode = (marked && marked.code) || '写真';
      if (marked && !hasFiles(current[markedCode])) patch[markedCode] = { value: [{ fileKey: marked.fileKey }] };
      if (plain && !hasFiles(current[PLAIN_FLOOR_FIELD])) patch[PLAIN_FLOOR_FIELD] = { value: [{ fileKey: plain.fileKey }] };
      if (wantPhotos) {
        var existing = current[PHOTO_TABLE] && Array.isArray(current[PHOTO_TABLE].value) ? current[PHOTO_TABLE].value : [];
        var rows = photoRowsForSave(existing, 'api');
        var slots = photoSlots || [];
        var changed = existing.length !== rows.length;
        rows.forEach(function (row, index) {
          var want = slots[index] && slots[index].fileKey ? slots[index].fileKey : '';
          if (want !== rowFileKey(existing[index])) changed = true;
        });
        if (changed && rows.length) patch[PHOTO_TABLE] = { value: rows };
      }
      if (!Object.keys(patch).length) return null;
      return putAppRecord(kintone.app.getId(), recordId, patch);
    });
  }

  function showEditor(event, isCreate) {
    if (settingRecord) {
      if (event.record[BODY_FIELD] && Object.prototype.hasOwnProperty.call(phraseDraft, BODY_FIELD)) {
        event.record[BODY_FIELD].value = phraseDraft[BODY_FIELD];
      }
      if (event.record[PHOTO_BODY_FIELD] && Object.prototype.hasOwnProperty.call(phraseDraft, PHOTO_BODY_FIELD)) {
        event.record[PHOTO_BODY_FIELD].value = phraseDraft[PHOTO_BODY_FIELD];
      }
      if (document.getElementById('survey-root')) {
        paintPhrase(BODY_FIELD);
        paintPhrase(PHOTO_BODY_FIELD);
        return event;
      }
    }
    var key = recordKey(event);
    if (!settingRecord && key !== shownRecordKey) {
      phraseDraft = {};
      floorDraft = { plain: null, marked: null };
      photoSlots = null;
      minSlots = 4;
      beginChoiceState(event.record, isCreate);
      floorMarks = readFloorMarks(event.record);
      selectedMarkIds = [];
      floorMarkHistory = [];
      floorMarkRange = false;
      shownRecordKey = key;
    } else if (settingRecord) {
      shownRecordKey = key;
    }
    screenRecord = event.record;
    floorRecordKey = key;
    rememberSavedFloor(event.record);
    seedPhotoSlots(event.record);
    createDefaultBody = '';
    if (isCreate && event.record[BODY_FIELD] && !String(event.record[BODY_FIELD].value || '').trim()) {
      event.record[BODY_FIELD].value = BUILTIN[0].body;
      createDefaultBody = BUILTIN[0].body;
      phraseDraft[BODY_FIELD] = BUILTIN[0].body;
    }
    scrollRecordToTop();
    render(true);
    return event;
  }

  kintone.events.on('app.record.create.show', function (event) {
    return showEditor(event, true);
  });

  kintone.events.on('app.record.edit.show', function (event) {
    return showEditor(event, false);
  });

  function textForSubmit(code) {
    if (saveSnapshot && Object.prototype.hasOwnProperty.call(saveSnapshot, code)) return saveSnapshot[code];
    if (Object.prototype.hasOwnProperty.call(phraseDraft, code)) return phraseDraft[code];
    var root = document.getElementById('survey-root');
    var el = root && root.querySelector('textarea[data-field="' + code + '"]');
    return el ? el.value : null;
  }

  function capturePaperText() {
    var root = document.getElementById('survey-root');
    if (!root) return;
    var snap = {};
    [BODY_FIELD, PHOTO_BODY_FIELD].forEach(function (code) {
      var el = root.querySelector('textarea[data-field="' + code + '"]');
      var live = el ? el.value : null;
      var text = null;
      if (Object.prototype.hasOwnProperty.call(phraseDraft, code)) {
        text = phraseDraft[code];
        if (live != null && live !== text) {
          var stored = '';
          try {
            var app = kintone.app.record.get();
            stored = app && app.record[code] ? (app.record[code].value || '') : '';
          } catch (err) {}
          if (live !== stored) text = live;
        }
      } else if (live != null) {
        text = live;
      }
      if (text == null) return;
      snap[code] = text;
      phraseDraft[code] = text;
      writeNativeText(code, text);
    });
    saveSnapshot = snap;
  }

  function onSaveGesture(e) {
    var node = e.target;
    if (node && node.nodeType !== 1) node = node.parentElement;
    if (!node || !node.closest || !node.closest('.gaia-ui-actionmenu-save')) return;
    capturePaperText();
  }

  if (!window.__surveySaveCapture) {
    window.__surveySaveCapture = true;
    document.addEventListener('pointerdown', onSaveGesture, true);
    document.addEventListener('mousedown', onSaveGesture, true);
  }

  kintone.events.on(['app.record.create.submit', 'app.record.edit.submit'], function (event) {
    [BODY_FIELD, PHOTO_BODY_FIELD, STAFF_FIELD].forEach(function (code) {
      if (!event.record[code]) return;
      var text = null;
      if (code === STAFF_FIELD) {
        var root = document.getElementById('survey-root');
        var el = root && root.querySelector('textarea[data-field="' + code + '"]');
        if (el) text = el.value;
      } else {
        text = textForSubmit(code);
      }
      if (text == null) return;
      if (code === BODY_FIELD || code === PHOTO_BODY_FIELD) {
        try { kintone.app.record.setFieldShown(code, true); } catch (e) {}
      }
      event.record[code].value = text;
      writeNativeText(code, text);
      if (code === BODY_FIELD || code === PHOTO_BODY_FIELD) hideFieldRow(code);
    });
    saveSnapshot = null;
    var creating = event.type === 'app.record.create.submit';
    var markedCode = (floorDraft.marked && floorDraft.marked.code) || (event.record['写真'] ? '写真' : '間取り図');
    var floorPending = false;
    [
      { role: 'marked', code: markedCode },
      { role: 'plain', code: PLAIN_FLOOR_FIELD }
    ].forEach(function (item) {
      var draft = floorDraft[item.role];
      if (draft && draft.url && !draft.fileKey) floorPending = true;
      if (!draft || !draft.fileKey || creating) return;
      if (!event.record[item.code]) event.record[item.code] = { type: 'FILE', value: [] };
      try { kintone.app.record.setFieldShown(item.code, true); } catch (e) {}
      event.record[item.code].value = [{ fileKey: draft.fileKey }];
    });
    if (floorPending) {
      event.error = '間取図のアップロードが終わってから保存してください。';
      return event;
    }
    if (event.record[MARK_FIELD]) {
      try { kintone.app.record.setFieldShown(MARK_FIELD, true); } catch (e) {}
      event.record[MARK_FIELD].value = floorMarks.length ? JSON.stringify({ v: 1, marks: floorMarks }) : '';
    }
    if (photoSlots) {
      var photoPending = false;
      photoSlots.forEach(function (slot) {
        if (slot && slot.url && !slot.fileKey) photoPending = true;
      });
      if (photoPending) {
        event.error = '写真のアップロードが終わってから保存してください。';
        return event;
      }
    }
    if (fieldText(event.record, KIND_FIELD) !== '文例') {
      var missing = [];
      var missingCodes = [];
      var choiceRoot = document.getElementById('survey-root');
      [
        ['被害有無', '被害'],
        ['消毒歴', '消毒歴'],
        ['井戸', '井戸'],
        ['床下', '床下'],
        ['池', '池'],
        ['動物', '動物'],
        ['はつり', 'はつり'],
        ['ねがらみ', 'ねがらみ'],
        ['害虫', '害虫'],
        ['換気', '換気'],
        ['カビ', 'カビ'],
        ['土壌の湿気', '土壌の湿気'],
        ['水漏れ', '水漏れ']
      ].forEach(function (pair) {
        var field = event.record[pair[0]];
        if (!field) return;
        var boxes = choiceRoot ? choiceRoot.querySelectorAll('input[data-choice="' + pair[0] + '"]') : [];
        var chosen = '';
        if (boxes.length) {
          boxes.forEach(function (box) {
            if (box.checked) chosen = box.value;
          });
        } else if (Object.prototype.hasOwnProperty.call(choiceState, pair[0])) {
          chosen = choiceState[pair[0]] || '';
        } else {
          chosen = field.value == null ? '' : String(field.value);
        }
        if (chosen) {
          try { kintone.app.record.setFieldShown(pair[0], true); } catch (e) {}
          field.value = chosen;
        } else {
          missing.push(pair[1]);
          missingCodes.push(pair[0]);
        }
      });
      var animalBoxes = choiceRoot ? choiceRoot.querySelectorAll('input[data-choice="動物"]') : [];
      var animal = '';
      if (animalBoxes.length) {
        animalBoxes.forEach(function (box) {
          if (box.checked) animal = box.value;
        });
      } else if (Object.prototype.hasOwnProperty.call(choiceState, '動物')) {
        animal = choiceState['動物'] || '';
      } else if (event.record['動物']) {
        animal = event.record['動物'].value == null ? '' : String(event.record['動物'].value);
      }
      var typeBoxes = choiceRoot ? choiceRoot.querySelectorAll('input[data-check="動物種類"]') : [];
      var types = [];
      if (typeBoxes.length) {
        typeBoxes.forEach(function (box) {
          if (box.checked) types.push(box.value);
        });
      } else if (Array.isArray(choiceState['動物種類'])) {
        types = choiceState['動物種類'].slice();
      } else if (event.record['動物種類'] && Array.isArray(event.record['動物種類'].value)) {
        types = event.record['動物種類'].value;
      }
      if (animal === '有') {
        if (!types.length) {
          missing.push('動物の種類');
          missingCodes.push('動物種類');
        }
        if (event.record['動物種類']) {
          try { kintone.app.record.setFieldShown('動物種類', true); } catch (e) {}
          event.record['動物種類'].value = types;
        }
      } else if (event.record['動物種類']) {
        try { kintone.app.record.setFieldShown('動物種類', true); } catch (e) {}
        event.record['動物種類'].value = [];
      }
      if (event.record['種類']) {
        var kindBoxes = choiceRoot ? choiceRoot.querySelectorAll('input[data-check="種類"]') : [];
        var kinds = null;
        if (kindBoxes.length) {
          kinds = [];
          kindBoxes.forEach(function (box) {
            if (box.checked) kinds.push(box.value);
          });
        } else if (Array.isArray(choiceState['種類'])) {
          kinds = choiceState['種類'].slice();
        }
        if (kinds) {
          try { kintone.app.record.setFieldShown('種類', true); } catch (e) {}
          event.record['種類'].value = kinds;
        }
      }
      markRequiredGaps(missingCodes);
      if (missing.length) {
        event.error = '次の項目を選択してください。\n' + missing.join('、');
        return event;
      }
    }
    return refreshStoredPhotoKeys(event).then(function () {
      var photoError = applyPhotoSlots(event.record);
      if (photoError) {
        event.error = photoError;
        return event;
      }
      return event;
    }).catch(function (err) {
      console.error(err);
      event.error = '写真の保存準備に失敗しました。もう一度保存してください。';
      return event;
    });
  });

  kintone.events.on(['app.record.create.submit.success', 'app.record.edit.submit.success'], function (event) {
    return attachCreatedImages(event.recordId).catch(function (err) {
      console.error(err);
      alert('画像の保存に失敗しました。レコード自体は保存されています。\n\n' + ((err && err.message) || ''));
    }).then(function () {
      return event;
    });
  });

  kintone.events.on(['app.record.detail.show', 'app.record.print.show'], function (event) {
    var key = recordKey(event);
    if (key !== floorRecordKey) {
      floorDraft = { plain: null, marked: null };
      photoSlots = null;
      floorMarks = readFloorMarks(event.record);
      selectedMarkIds = [];
      floorMarkHistory = [];
      floorMarkRange = false;
      floorRecordKey = key;
    }
    screenRecord = event.record;
    rememberSavedFloor(event.record);
    seedPhotoSlots(event.record);
    render(false);
    return event;
  });
})();
