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
    '被害有無', '生息状況', '種類', '状況_被害程度',
    '面積', '床高', '築年数', '建物種別', '建物構造',
    '消毒歴', '他社_年前', '井戸', '床下', '床下種別', '池',
    '動物', '動物種類', '動物その他', 'はつり', 'はつり箇所', 'ねがらみ',
    '害虫', '害虫内容', '換気', 'カビ', '土壌の湿気', '水漏れ',
    '会社名', '担当者名', '調査担当',
    'レコード種別', '文例タイトル', '工事ルックアップ', '工事ID', '顧客ID', '工事名',
    '建物の構造', '対策_ご提案', '特記事項', '写真テーブル',
    '現場詳細記載', '調査ステータス', '連絡帳レコード番号', '見積レコード番号',
    '間取図_プレーン', '間取図_記号'
  ];

  var BUILTIN = [];

  var STATUS_FIELD = '調査ステータス';
  var STATUS_ESTIMATE = '見積りアプリへ';
  var STATUS_DONE = '現地調査終了';
  var CONTACT_APP_ID = 350;
  var CUSTOMER_APP_ID = 351;
  var ESTIMATE_APP_ID = 352;
  var CONTACT_RECORD_FIELD = '連絡帳レコード番号';
  var ESTIMATE_RECORD_FIELD = '見積レコード番号';
  var SURVEY_RECORD_FIELD = '現地調査レコード番号';
  var originalSurveyStatus = '';
  var pendingSurveyAction = null;
  var openEstimateAfterSave = false;
  var estimatePopup = null;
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
  var floorMarkMeta = { v: 1, sourceKey: '', annotatedKey: '', size: 1 };
  var selectedMarkIds = [];
  var floorMarkDraft = null;
  var floorMarkDrag = null;
  var floorMarkRange = false;
  var floorMarkShape = false;
  var floorMarkStamp = '';
  var floorMarkEditing = false;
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
  var INITIAL_CHOICE_CODES = ['被害有無', '生息状況', '消毒歴', '井戸', '池', '動物', 'はつり', 'ねがらみ', '害虫', '換気', 'カビ', '土壌の湿気', '水漏れ'];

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
    var floorPicked = [];
    if (!isCreate && record && record['床下種別'] && Array.isArray(record['床下種別'].value) && record['床下種別'].value.length) {
      floorPicked = record['床下種別'].value.slice();
    } else if (!isCreate && record && record['床下'] && record['床下'].value) {
      floorPicked = [record['床下'].value];
    }
    choiceState['床下'] = floorPicked;
    if (!isCreate && record && record['動物種類'] && Array.isArray(record['動物種類'].value)) {
      choiceState['動物種類'] = record['動物種類'].value.slice();
    }
  }

  function creatorStaffName(record) {
    var current = record && record['担当者名'] && record['担当者名'].value;
    if (current && String(current).trim()) return String(current).trim();
    var creator = record && record['作成者'] && record['作成者'].value;
    if (creator && creator.name) return String(creator.name);
    try {
      var login = kintone.getLoginUser();
      if (login && login.name) return String(login.name);
    } catch (e) {}
    return '';
  }

  function fillCreatorStaff(record) {
    if (!record || !record['担当者名']) return;
    if (String(record['担当者名'].value || '').trim()) return;
    var name = creatorStaffName(record);
    if (name) record['担当者名'].value = name;
  }

  function val(code) {
    if (code === '担当者名') {
      var liveField = rec()['担当者名'];
      var liveText = liveField && liveField.value != null ? String(liveField.value) : '';
      if (liveText.trim()) return liveText;
      var shown = screenRecord && screenRecord['担当者名'] && screenRecord['担当者名'].value;
      if (shown && String(shown).trim()) return String(shown);
      return liveText;
    }
    if (code === '床下') {
      if (currentEditable && Array.isArray(choiceState['床下'])) return choiceState['床下'].slice();
      var stored = rec();
      var many = stored['床下種別'] && Array.isArray(stored['床下種別'].value) ? stored['床下種別'].value : [];
      if (many.length) return many.slice();
      var one = stored['床下'] && stored['床下'].value;
      return one ? [one] : [];
    }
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

  function floorFieldCode(record) {
    var r = record;
    if (!r) {
      try { r = rec(); } catch (e) { r = null; }
    }
    if (r && r['写真']) return '写真';
    if (r && r['間取り図']) return '間取り図';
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

  function halfWidthDigits(value) {
    return String(value == null ? '' : value).replace(/[０-９．]/g, function (ch) {
      return String.fromCharCode(ch.charCodeAt(0) - 0xfee0);
    });
  }

  function measureText(code, value, keepTrailingDot) {
    var text = halfWidthDigits(value);
    if (code === '面積') {
      text = text.replace(/[^\d.]/g, '');
      var dot = text.indexOf('.');
      if (dot >= 0) text = text.slice(0, dot + 1) + text.slice(dot + 1).replace(/\./g, '');
      if (!keepTrailingDot) text = text.replace(/\.$/, '');
      return text;
    }
    if (code === '床高') return text.replace(/[^\d]/g, '');
    return text;
  }

  function applyMeasureInput(el) {
    if (!el) return;
    var code = el.getAttribute('data-field');
    if (code !== '面積' && code !== '床高') return;
    var next = measureText(code, el.value, true);
    if (next === el.value) return;
    var pos = el.selectionStart;
    var kept = pos == null ? null : measureText(code, el.value.slice(0, pos), true).length;
    el.value = next;
    if (kept != null && el.setSelectionRange) {
      try { el.setSelectionRange(kept, kept); } catch (err) {}
    }
  }

  function setField(code, value, source) {
    var shown = value;
    if (code === '面積') {
      value = measureText(code, value, false);
      shown = value;
    } else if (code === '床高') {
      var floorDigits = measureText(code, value, false);
      value = floorDigits ? '約　' + floorDigits : '';
      shown = floorDigits;
    }
    if (code === BODY_FIELD || code === PHOTO_BODY_FIELD) {
      phraseDraft[code] = value || '';
      if (source) source.value = value || '';
      paintPhrase(code);
      return;
    }
    var app = kintone.app.record.get();
    if (!app || !app.record[code]) return;
    if (typeof shown === 'string' || shown == null) paintMirrors(code, shown || '', source || null);
    var addressChanged = code === '顧客住所' && app.record['現場住所'] && app.record['現場住所'].value !== (value || '');
    if (app.record[code].value !== value || addressChanged) {
      app.record[code].value = value;
      if (code === '顧客住所' && app.record['現場住所']) app.record['現場住所'].value = value || '';
      settingRecord = true;
      try {
        kintone.app.record.set(app);
      } catch (err) {
        console.error(err);
      }
      setTimeout(function () {
        settingRecord = false;
        bindSiteDetailMirrors();
      }, 500);
      if (code === '調査日') paintDates();
      if (code === '会社名') paintCompany();
      setTimeout(moveFloorPlan, 50);
    }
    if (source && (typeof shown === 'string' || shown == null)) source.value = shown || '';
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
    var answered = !!(current && current !== '未');
    return options.map(function (o, index) {
      var on = current === o;
      var pending = o === '未' && answered;
      var sep = index ? '<span' + (pending ? ' class="is-pending"' : '') + '>・</span>' : '';
      return sep + '<label class="opt' + (on ? ' is-on' : '') + (pending ? ' is-pending' : '') + '"><input type="radio" data-choice="' + esc(name) + '" name="choice-' + esc(name) + '" value="' + esc(o) + '"' + (on ? ' checked' : '') + '> ' + esc(o) + '</label>';
    }).join('');
  }

  function detailChoiceClass(editable, value) {
    if (editable) return '';
    if (value === '未') return ' is-detail-hidden';
    if (Array.isArray(value) && value.length === 1 && value[0] === '未') return ' is-detail-hidden';
    return '';
  }

  function checkHtml(name, options, current) {
    var arr = Array.isArray(current) ? current : [];
    var answered = arr.some(function (v) { return v && v !== '未'; });
    return options.map(function (o, index) {
      var on = arr.indexOf(o) >= 0;
      var pending = o === '未' && answered;
      var sep = index ? '<span' + (pending ? ' class="is-pending"' : '') + '>・</span>' : '';
      var cls = (on ? 'opt is-on' : 'opt') + (pending ? ' is-pending' : '');
      return sep + '<label class="' + cls + '"><input type="checkbox" data-check="' + name + '" value="' + esc(o) + '"' + (on ? ' checked' : '') + '> ' + esc(o) + '</label>';
    }).join('');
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
              ? '<button type="button" class="floor-mark-pencil survey-no-print" aria-label="記号を編集" aria-pressed="false" title="矢印と番号を編集"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" fill="currentColor"></path></svg></button>' +
                '<button type="button" id="paper-floor-replace" class="survey-no-print" title="間取図を差し替え">差し替え</button>' +
                '<div class="floor-mark-tools survey-no-print"><button type="button" class="floor-mark-help" aria-label="操作説明" aria-expanded="false" title="操作説明">?</button><div class="floor-mark-help-panel" hidden><p>タップで番号、ドラッグで矢印を追加します。</p><p>斜線のボタンを押してドラッグすると、被害箇所の四角形を追加します。選んだあと、上の丸で回転、角で大きさを変えられます。</p><p>スタンプを選んで図をタップすると配置します。ドラッグで移動、上の丸で回転、角で拡大・縮小できます。同じスタンプをもう一度選ぶと解除します。</p><p>大きさは番号と矢印のサイズです。範囲選択はドラッグで複数選べます。戻るで取り消し、削除で消せます。</p></div><span class="floor-mark-actions"><span class="floor-mark-stamp-wrap"><button type="button" class="floor-mark-stamp" aria-label="スタンプ" aria-pressed="false" aria-expanded="false" title="スタンプを配置"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M7 2h10v4H7zm-2 6h14v3H5zm3 5h8v7H8z"/></svg></button><div class="floor-mark-stamp-panel" hidden></div></span><button type="button" class="floor-mark-shape" aria-label="斜線の四角形" aria-pressed="false" title="斜線の四角形を追加"></button><label class="floor-mark-size">大きさ<select class="floor-mark-size-select"><option value="1" selected>1</option><option value="2">2</option><option value="3">3</option><option value="4">4</option><option value="5">5</option></select></label><button type="button" class="floor-mark-range">範囲選択</button><button type="button" class="floor-mark-undo" disabled>戻る</button><button type="button" class="floor-mark-delete" hidden>削除</button></span></div>'
              : '') +
            (editable
              ? '<label class="floor-marked-hit survey-no-print"><input type="file" accept="image/*" data-floor-role="plain"></label>'
              : '') +
          '</div>' +
          '<div class="survey-paper-right">' +
            '<div class="survey-paper-box">' +
              '<h3>白蟻被害</h3>' +
              '<div class="survey-paper-row"><span class="k">被害</span><span class="survey-paper-choices">' +
                choiceHtml('被害有無', ['有', '無'], val('被害有無')) +
              '</span></div>' +
              '<div class="survey-paper-row"><span class="k is-long">生息状況</span><span class="survey-paper-choices">' +
                choiceHtml('生息状況', ['現在生息', '過去の被害'], val('生息状況')) +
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
              '<input type="text" inputmode="decimal" data-field="面積" value="' + esc(measureText('面積', val('面積'), false)) + '">　㎡</div>' +
            '<div class="survey-paper-item"><span class="k">床高</span>約　' +
              '<input type="text" inputmode="numeric" data-field="床高" value="' + esc(measureText('床高', val('床高'), false) || '40') + '">　cm</div>' +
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
              '</span>' + choiceNoteOpen(editable, '消毒歴', val('他社_年前')) + '　他社（<input type="text" data-field="他社_年前" value="' + esc(val('他社_年前')) + '" style="width:3em">）年前</span></div>' +
            '<div class="survey-paper-item' + detailChoiceClass(editable, val('井戸')) + '"><span class="k">井戸</span>' +
              '<span class="survey-paper-choices">' + choiceHtml('井戸', ['有', '無', '未'], val('井戸')) + '</span></div>' +
            '<div class="survey-paper-item' + detailChoiceClass(editable, val('床下')) + '"><span class="k">床下</span>' +
              '<span class="survey-paper-choices">' + checkHtml('床下', ['コンクリート', '土', '未'], val('床下')) + '</span></div>' +
            '<div class="survey-paper-item' + detailChoiceClass(editable, val('池')) + '"><span class="k">池</span>' +
              '<span class="survey-paper-choices">' + choiceHtml('池', ['有', '無', '未'], val('池')) + '</span></div>' +
            '<div class="survey-paper-item' + detailChoiceClass(editable, val('動物')) + '"><span class="k">動物</span>' +
              '<span class="survey-paper-choices">' + choiceHtml('動物', ['有', '無', '未'], val('動物')) +
              '　' + checkHtml('動物種類', ['犬', '猫', '鳥', '魚'], val('動物種類')) +
              '<span class="animal-extra"><span>・</span>' +
              checkHtml('動物種類', ['その他'], val('動物種類')) +
              '<input type="text" data-field="動物その他" class="animal-other" value="' + esc(val('動物その他')) + '"' +
              ((Array.isArray(val('動物種類')) && val('動物種類').indexOf('その他') >= 0) ? '' : ' hidden') +
              '></span></span></div>' +
            '<div class="survey-paper-item' + detailChoiceClass(editable, val('はつり')) + '"><span class="k">はつり</span>' +
              '<span class="survey-paper-choices">' + choiceHtml('はつり', ['有', '無', '未'], val('はつり')) +
              '</span>' + choiceNoteOpen(editable, 'はつり', val('はつり箇所')) + '　（<input type="text" data-field="はつり箇所" value="' + esc(val('はつり箇所')) + '" style="width:3em">）箇所</span></div>' +
            '<div class="survey-paper-item' + detailChoiceClass(editable, val('ねがらみ')) + '"><span class="k">ねがらみ</span>' +
              '<span class="survey-paper-choices">' + choiceHtml('ねがらみ', ['有', '無', '未'], val('ねがらみ')) + '</span></div>' +
            '<div class="survey-paper-item' + detailChoiceClass(editable, val('害虫')) + '"><span class="k">害虫</span>' +
              '<span class="survey-paper-choices">' + choiceHtml('害虫', ['有', '無', '未'], val('害虫')) +
              '</span>' + choiceNoteOpen(editable, '害虫', val('害虫内容')) + '　<input type="text" data-field="害虫内容" value="' + esc(val('害虫内容')) + '" placeholder="有のとき入力"></span></div>' +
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

  function recordLink(appId, id, label) {
    if (!id) return '';
    return '<a class="survey-record-link" href="' + esc(location.origin + '/k/' + appId + '/show#record=' + id) + '" target="_blank" rel="noopener">' + esc(label) + '</a>';
  }

  function linkHtml() {
    return recordLink(ESTIMATE_APP_ID, val(ESTIMATE_RECORD_FIELD), '見積');
  }

  function shellHtml(editable, pack) {
    return (
      '<div id="survey-root" class="survey-root' + (editable ? '' : ' readonly') + '">' +
        '<div class="survey-sheet-nav survey-no-print">' +
          '<button type="button" data-sheet="survey" class="is-active">現地調査報告書</button>' +
          '<button type="button" data-sheet="photo">現地状況写真</button>' +
          '<button type="button" data-sheet="work">施工報告書</button>' +
          (editable ? '' : '<button type="button" class="survey-print">A4で印刷</button><button type="button" class="survey-print-all">一括印刷</button>') +
          (editable ? '' : linkHtml() + '<button type="button" id="js-create-floor-from-past" class="survey-record-link">過去データから新しい現地調査を作成</button>') +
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
      el.addEventListener('beforeinput', function (e) {
        var code = el.getAttribute('data-field');
        if (code !== '面積' && code !== '床高') return;
        if (e.isComposing || e.inputType !== 'insertText' || !e.data || e.data.length !== 1) return;
        var ch = halfWidthDigits(e.data);
        if (code === '床高') {
          if (!/^\d$/.test(ch)) e.preventDefault();
          return;
        }
        if (!/^[\d.]$/.test(ch) || (ch === '.' && String(el.value).indexOf('.') >= 0)) e.preventDefault();
      });
      el.addEventListener('input', function (e) {
        var code = el.getAttribute('data-field');
        if (code === '面積' || code === '床高') {
          if (!e.isComposing) applyMeasureInput(el);
          return;
        }
        if (code === BODY_FIELD || code === PHOTO_BODY_FIELD) {
          phraseDraft[code] = el.value;
          writeNativeText(code, el.value);
        }
      });
      if ((el.getAttribute('data-field') === BODY_FIELD || el.getAttribute('data-field') === PHOTO_BODY_FIELD) &&
          !Object.prototype.hasOwnProperty.call(phraseDraft, el.getAttribute('data-field'))) {
        phraseDraft[el.getAttribute('data-field')] = el.value;
      }
      el.addEventListener('compositionend', function () {
        var code = el.getAttribute('data-field');
        if (code === '面積' || code === '床高') applyMeasureInput(el);
      });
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
      if (code === '動物種類' || code === '床下') {
        root.querySelectorAll('input[data-check="' + code + '"]').forEach(function (el) {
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
    syncAnimalOther(scope, clearStored);
    if (!allow && clearStored) rememberChoice('動物種類', []);
  }

  function choiceNoteOpen(editable, name, text) {
    var show = val(name) === '有' && (editable || text);
    return '<span class="choice-note" data-note="' + name + '"' + (show ? '' : ' hidden') + '>';
  }

  function syncChoiceNotes(scope, name) {
    if (!scope) return;
    scope.querySelectorAll('.choice-note').forEach(function (note) {
      var key = note.getAttribute('data-note');
      if (name && key !== name) return;
      var chosen = '';
      scope.querySelectorAll('input[data-choice="' + key + '"]').forEach(function (el) {
        if (el.checked) chosen = el.value;
      });
      if (chosen === '有') note.removeAttribute('hidden');
      else note.setAttribute('hidden', '');
    });
  }

  function syncAnimalOther(scope, clearStored) {
    if (!scope) return;
    var box = scope.querySelector('input[data-check="動物種類"][value="その他"]');
    var other = scope.querySelector('input[data-field="動物その他"]');
    if (!other) return;
    if (box && box.checked) {
      other.removeAttribute('hidden');
      return;
    }
    other.setAttribute('hidden', '');
    if (clearStored) other.value = '';
  }

  function syncPendingChoice(scope, name) {
    if (!scope || !name) return;
    var inputs = scope.querySelectorAll('input[data-choice="' + name + '"], input[data-check="' + name + '"]');
    if (!inputs.length) return;
    var hasUnset = false;
    var selected = [];
    Array.prototype.forEach.call(inputs, function (el) {
      if (el.value === '未') hasUnset = true;
      if (el.checked && el.value) selected.push(el.value);
    });
    if (!hasUnset) return;
    var answered = selected.some(function (value) { return value !== '未'; });
    var box = inputs[0].closest('.survey-paper-choices');
    if (!box) return;
    Array.prototype.forEach.call(box.children, function (child) {
      var input = child.querySelector && child.querySelector('input');
      if (child.tagName === 'LABEL' && input && input.value === '未') child.classList.toggle('is-pending', answered);
      if (child.tagName === 'SPAN') {
        var next = child.nextElementSibling;
        var nextInput = next && next.querySelector && next.querySelector('input');
        if (nextInput && nextInput.value === '未') child.classList.toggle('is-pending', answered);
      }
    });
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
          syncPendingChoice(scope, choiceName);
          var pickedRow = choiceRow(el);
          if (pickedRow) pickedRow.classList.remove('is-required-missing');
          syncChoiceNotes(scope, choiceName);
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
        if (name === '床下') {
          if (el.value === '未' && el.checked) {
            scope.querySelectorAll('input[data-check="床下"]').forEach(function (box) {
              if (box !== el) box.checked = false;
            });
          } else if (el.checked) {
            scope.querySelectorAll('input[data-check="床下"][value="未"]').forEach(function (box) {
              box.checked = false;
            });
          }
        }
        var selected = [];
        scope.querySelectorAll('input[data-check="' + name + '"]:checked').forEach(function (c) {
          selected.push(c.value);
        });
        rememberChoice(name, selected);
        syncPendingChoice(scope, name);
        if (name === '床下') {
          scope.querySelectorAll('input[data-check="床下"]').forEach(function (box) {
            if (box.parentElement) box.parentElement.classList.toggle('is-on', box.checked);
          });
        }
        if (name === '動物種類') syncAnimalOther(scope, true);
        if ((name === '動物種類' || name === '床下') && selected.length) {
          scope.querySelectorAll('input[data-check="' + name + '"]').forEach(function (box) {
            if (box.parentElement) box.parentElement.classList.remove('is-required-missing');
          });
        }
      });
    });
    syncAnimalTypes(scope, false);
    syncChoiceNotes(scope);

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
                  (i >= 4 ? '<button type="button" class="photo-remove" data-remove="' + i + '">枠を削除</button>' : '') +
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

    host.querySelectorAll('[data-remove]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        removePhotoSlot(Number(btn.getAttribute('data-remove')));
      });
    });
  }

  function removePhotoSlot(index) {
    if (!(index >= 4)) return;
    var slots = ensurePhotoSlots();
    if (index >= slots.length) return;
    var slot = slots[index] || emptyPhotoSlot();
    var filled = !!(slot.fileKey || slot.url || String(slot.caption || '').trim());
    if (filled && !window.confirm('この写真枠を削除しますか？')) return;
    slots.splice(index, 1);
    minSlots = Math.max(4, slots.length);
    renderPhotoGrid(true);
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
    table.value = photoRowsForSave(existing, 'keep');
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
      var storedFiles = previous && previous.value && previous.value['写真_行'] && Array.isArray(previous.value['写真_行'].value) ? previous.value['写真_行'].value : [];
      var files = forApi && kept.fileKey ? [{ fileKey: kept.fileKey }] : (mode === 'keep' ? storedFiles : []);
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
      if (!slot || !slot.fileKey) return;
      var stored = rowFileKey(existing[index]) === slot.fileKey ? existing[index] : null;
      if (!stored) {
        existing.forEach(function (row) {
          if (!stored && rowFileKey(row) === slot.fileKey) stored = row;
        });
      }
      if (!stored) return;
      var prev = stored.value['写真_行'].value[0] || {};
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
    if (roleKey === 'plain') {
      var keepPopup = !!floorPopupHome;
      floorDraft.marked = null;
      floorMarks = [];
      selectedMarkIds = [];
      floorMarkHistory = [];
      floorMarkDraft = null;
      floorMarkRange = false;
      floorMarkShape = false;
      floorMarkStamp = '';
      if (!keepPopup) {
        floorMarkEditing = false;
        closeFloorPopup();
      }
      floorMarkMeta = { v: 1, sourceKey: '', annotatedKey: '', size: 1 };
    }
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
      if (!input.closest || (!input.closest('#survey-root') && !input.closest('#paper-floorplan'))) return;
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

  function legacyFloorMarks() {
    return !floorMarkMeta || floorMarkMeta.v < 2;
  }

  function sourceFloor() {
    if (!legacyFloorMarks() && floorDraft.plain && (floorDraft.plain.url || floorDraft.plain.fileKey)) return floorDraft.plain;
    if (legacyFloorMarks() && floorDraft.marked && (floorDraft.marked.url || floorDraft.marked.fileKey)) return floorDraft.marked;
    if (floorDraft.plain && (floorDraft.plain.url || floorDraft.plain.fileKey)) return floorDraft.plain;
    if (floorDraft.marked && (floorDraft.marked.url || floorDraft.marked.fileKey)) return floorDraft.marked;
    return null;
  }

  function annotatedFloor() {
    var marked = floorDraft.marked;
    if (legacyFloorMarks() || !marked || !marked.fileKey) return null;
    if (floorMarkMeta.annotatedKey && marked.fileKey !== floorMarkMeta.annotatedKey) return null;
    return marked;
  }

  function floorViewDraft() {
    if (!currentEditable && annotatedFloor()) return annotatedFloor();
    return sourceFloor();
  }

  function showingAnnotatedFloor() {
    return !!printFloorSwap || (!currentEditable && !!annotatedFloor());
  }

  function currentFloorPreview() {
    var draft = floorViewDraft();
    if (!draft) return '';
    if (draft.fileKey && blobCache[draft.fileKey]) draft.url = blobCache[draft.fileKey];
    return draft.url || '';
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
      box.classList.toggle('is-annotated', showingAnnotatedFloor());
      box.style.backgroundImage = url ? 'url("' + String(url).replace(/"/g, '') + '")' : '';
      box.style.backgroundRepeat = 'no-repeat';
      box.style.backgroundPosition = 'center';
      box.style.backgroundSize = 'contain';
    }
    if (img) {
      img.alt = showingAnnotatedFloor() ? '追記済み間取図' : '間取図';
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
    floorMarkMeta = { v: 1, sourceKey: '', annotatedKey: '', size: 1 };
    if (!raw) return [];
    var data;
    try { data = JSON.parse(raw); } catch (e) { return []; }
    floorMarkMeta = {
      v: Number(data && data.v) || 1,
      sourceKey: data && data.sourceKey ? String(data.sourceKey) : '',
      annotatedKey: data && data.annotatedKey ? String(data.annotatedKey) : '',
      size: clampMarkSize(data && data.size)
    };
    if (floorMarkMeta.v < 2) floorMarkMeta.annotatedKey = '';
    var list = data && Array.isArray(data.marks) ? data.marks : [];
    return list.map(function (mark) {
      if (!mark || !mark.id) return null;
      if (mark.kind === 'number' && isFinite(mark.x) && isFinite(mark.y)) {
        return { id: String(mark.id), kind: 'number', x: clamp01(mark.x), y: clamp01(mark.y), n: Math.max(1, Number(mark.n) || 1) };
      }
      if (mark.kind === 'arrow' && isFinite(mark.x1) && isFinite(mark.y1) && isFinite(mark.x2) && isFinite(mark.y2)) {
        return { id: String(mark.id), kind: 'arrow', x1: clamp01(mark.x1), y1: clamp01(mark.y1), x2: clamp01(mark.x2), y2: clamp01(mark.y2) };
      }
      if ((mark.kind === 'area' || mark.kind === 'stamp') && isFinite(mark.cx) && isFinite(mark.cy) && isFinite(mark.hw) && isFinite(mark.hh)) {
        var hw = Math.abs(Number(mark.hw));
        var hh = Math.abs(Number(mark.hh));
        if (hw > 1) hw = 1;
        if (hh > 1) hh = 1;
        if (mark.kind === 'stamp' && !floorStampSpec(mark.stamp)) return null;
        var stored = {
          id: String(mark.id),
          kind: mark.kind === 'stamp' ? 'stamp' : 'area',
          cx: clamp01(mark.cx),
          cy: clamp01(mark.cy),
          hw: hw,
          hh: hh,
          rot: Number(mark.rot) || 0
        };
        if (stored.kind === 'stamp') stored.stamp = String(mark.stamp);
        return stored;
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
    if (showingAnnotatedFloor()) {
      box.classList.add('is-annotated');
      layer.hidden = true;
      return;
    }
    box.classList.remove('is-annotated');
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

  function clampMarkSize(value) {
    var n = Math.round(Number(value));
    if (!(n >= 1 && n <= 5)) return 1;
    return n;
  }

  function markSizeLevel() {
    return clampMarkSize(floorMarkMeta && floorMarkMeta.size);
  }

  function markMetrics(layerWidth) {
    var radius = [0, 12, 16, 22, 28, 36][markSizeLevel()];
    var scale = 1;
    if (floorPopupBasis > 2 && layerWidth > 2) scale = layerWidth / floorPopupBasis;
    radius *= scale;
    return {
      radius: radius,
      font: Math.round(radius * 1.05),
      ring: Math.max(1.5 * scale, radius * 0.16),
      stroke: Math.max(2 * scale, radius * 0.42),
      head: radius * 2.1,
      wing: radius * 0.95,
      scale: scale
    };
  }

  function arrowGeometry(x1, y1, x2, y2, headLen, wing) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    var ux = dx / len;
    var uy = dy / len;
    var head = Math.min(headLen || 28, len * 0.72);
    var spread = (wing || head * 0.46) * (head / (headLen || head));
    var bx = x2 - ux * head;
    var by = y2 - uy * head;
    return {
      x1: x1, y1: y1, x2: bx, y2: by,
      tipX: x2, tipY: y2,
      head: x2 + ',' + y2 + ' ' + (bx - uy * spread) + ',' + (by + ux * spread) + ' ' + (bx + uy * spread) + ',' + (by - ux * spread)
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
    if (mark.kind === 'area' || mark.kind === 'stamp') {
      mark.cx = clamp01(origin.cx + dx);
      mark.cy = clamp01(origin.cy + dy);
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
      if (mark.kind === 'area' || mark.kind === 'stamp') {
        if (pointInRect(mark.cx, mark.cy, left, top, right, bottom)) return true;
        var layer = floorMarkBox() && floorMarkBox().querySelector('.floor-mark-layer');
        var width = layer ? layer.clientWidth : 1;
        var height = layer ? layer.clientHeight : 1;
        return [[-1, -1], [1, -1], [1, 1], [-1, 1]].some(function (sign) {
          var corner = areaLocalToWorld(mark, sign[0] * mark.hw * width, sign[1] * mark.hh * height, width, height);
          return pointInRect(corner.x / width, corner.y / height, left, top, right, bottom);
        });
      }
      if (pointInRect(mark.x1, mark.y1, left, top, right, bottom) || pointInRect(mark.x2, mark.y2, left, top, right, bottom)) return true;
      return segmentsCross(mark.x1, mark.y1, mark.x2, mark.y2, left, top, right, top) ||
        segmentsCross(mark.x1, mark.y1, mark.x2, mark.y2, right, top, right, bottom) ||
        segmentsCross(mark.x1, mark.y1, mark.x2, mark.y2, right, bottom, left, bottom) ||
        segmentsCross(mark.x1, mark.y1, mark.x2, mark.y2, left, bottom, left, top);
    });
  }

  function areaFromDrag(x1, y1, x2, y2) {
    return {
      kind: 'area',
      cx: (x1 + x2) / 2,
      cy: (y1 + y2) / 2,
      hw: Math.abs(x2 - x1) / 2,
      hh: Math.abs(y2 - y1) / 2,
      rot: 0
    };
  }

  function areaLocalToWorld(mark, lx, ly, width, height) {
    var rot = mark.rot || 0;
    var cos = Math.cos(rot);
    var sin = Math.sin(rot);
    return {
      x: mark.cx * width + lx * cos - ly * sin,
      y: mark.cy * height + lx * sin + ly * cos
    };
  }

  function areaWorldToLocal(mark, wx, wy, width, height) {
    var rot = mark.rot || 0;
    var cos = Math.cos(rot);
    var sin = Math.sin(rot);
    var dx = wx - mark.cx * width;
    var dy = wy - mark.cy * height;
    return { x: dx * cos + dy * sin, y: -dx * sin + dy * cos };
  }

  function areaRoundPx(hw, hh, scale) {
    var px = 8 * (scale > 0 ? scale : 1);
    return Math.min(px, hw * 0.22, hh * 0.22);
  }

  function clipSegment(x1, y1, x2, y2, left, top, right, bottom) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    var t0 = 0;
    var t1 = 1;
    function clip(p, q) {
      if (Math.abs(p) < 1e-8) return q >= 0;
      var r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
      return true;
    }
    if (!clip(-dx, x1 - left) || !clip(dx, right - x1) || !clip(-dy, y1 - top) || !clip(dy, bottom - y1)) return null;
    if (t1 - t0 < 0.02) return null;
    return [x1 + dx * t0, y1 + dy * t0, x1 + dx * t1, y1 + dy * t1];
  }

  function appendAreaMark(svg, mark, width, height, color, metrics, handles) {
    var hw = Math.abs(mark.hw) * width;
    var hh = Math.abs(mark.hh) * height;
    if (hw < 1 || hh < 1) return;
    var cx = mark.cx * width;
    var cy = mark.cy * height;
    var deg = ((mark.rot || 0) * 180) / Math.PI;
    var round = areaRoundPx(hw, hh, metrics.scale);
    var transform = 'translate(' + cx + ' ' + cy + ') rotate(' + deg + ')';
    var group = svgNode('g', { transform: transform });
    var gap = Math.max(8 * (metrics.scale || 1), metrics.radius * 0.5);
    var thin = Math.max(1.25, metrics.stroke * 0.35);
    var inset = Math.min(round * 0.45, hw * 0.12, hh * 0.12);
    var left = -hw + inset;
    var right = hw - inset;
    var top = -hh + inset;
    var bottom = hh - inset;
    var span = (hw + hh) * 2;
    var offset;
    for (offset = -span; offset <= span; offset += gap) {
      var seg = clipSegment(-hw, -hh + offset, hw, -hh + offset + hw * 2, left, top, right, bottom);
      if (!seg) continue;
      group.appendChild(svgNode('line', {
        x1: seg[0], y1: seg[1], x2: seg[2], y2: seg[3],
        stroke: color, 'stroke-width': String(thin), 'stroke-linecap': 'butt'
      }));
    }
    group.appendChild(svgNode('rect', {
      x: -hw, y: -hh, width: hw * 2, height: hh * 2, rx: round, ry: round,
      fill: 'none', stroke: color, 'stroke-width': String(Math.max(1.6, metrics.stroke * 0.55))
    }));
    if (handles) {
      var knob = Math.max(6 * (metrics.scale || 1), metrics.radius * 0.45);
      var stem = 18 * (metrics.scale || 1);
      group.appendChild(svgNode('line', {
        x1: 0, y1: -hh, x2: 0, y2: -(hh + stem - 2 * (metrics.scale || 1)),
        stroke: color, 'stroke-width': String(1.5 * (metrics.scale || 1))
      }));
      group.appendChild(svgNode('circle', {
        cx: 0, cy: -(hh + stem), r: knob,
        fill: '#fff', stroke: color, 'stroke-width': '2'
      }));
      [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].forEach(function (corner) {
        group.appendChild(svgNode('rect', {
          x: corner[0] - knob * 0.7, y: corner[1] - knob * 0.7,
          width: knob * 1.4, height: knob * 1.4,
          fill: '#fff', stroke: color, 'stroke-width': '2'
        }));
      });
    }
    svg.appendChild(group);
  }

  function floorStampSpec(id) {
    var list = window.surveyFloorStamps || [];
    var i;
    for (i = 0; i < list.length; i++) {
      if (list[i].id === id) return list[i];
    }
    return null;
  }

  function svgStampPainter(root) {
    var stack = [{ node: root, transform: '' }];
    function cur() { return stack[stack.length - 1]; }
    function applyTransform() {
      if (cur().transform) cur().node.setAttribute('transform', cur().transform);
      else cur().node.removeAttribute('transform');
    }
    return {
      save: function () {
        var node = svgNode('g', {});
        cur().node.appendChild(node);
        stack.push({ node: node, transform: '' });
      },
      restore: function () {
        if (stack.length > 1) stack.pop();
      },
      translate: function (x, y) {
        cur().transform += ' translate(' + x + ' ' + y + ')';
        applyTransform();
      },
      rotate: function (deg) {
        cur().transform += ' rotate(' + deg + ')';
        applyTransform();
      },
      clipRect: function (x, y, w, h) {
        var id = 'sc' + Math.random().toString(36).slice(2, 9);
        var clip = svgNode('clipPath', { id: id });
        clip.appendChild(svgNode('rect', { x: x, y: y, width: w, height: h }));
        var parent = cur().node.parentNode || cur().node;
        parent.appendChild(clip);
        cur().node.setAttribute('clip-path', 'url(#' + id + ')');
      },
      fillRoundRect: function (x, y, w, h, rx, fill) {
        cur().node.appendChild(svgNode('rect', { x: x, y: y, width: w, height: h, rx: rx || 0, ry: rx || 0, fill: fill }));
      },
      strokeRoundRect: function (x, y, w, h, rx, color, sw) {
        cur().node.appendChild(svgNode('rect', {
          x: x, y: y, width: w, height: h, rx: rx || 0, ry: rx || 0,
          fill: 'none', stroke: color, 'stroke-width': sw
        }));
      },
      fillCircle: function (cx, cy, r, fill) {
        cur().node.appendChild(svgNode('circle', { cx: cx, cy: cy, r: r, fill: fill }));
      },
      strokeCircle: function (cx, cy, r, color, sw) {
        cur().node.appendChild(svgNode('circle', { cx: cx, cy: cy, r: r, fill: 'none', stroke: color, 'stroke-width': sw }));
      },
      fillEllipse: function (cx, cy, rx, ry, fill) {
        cur().node.appendChild(svgNode('ellipse', { cx: cx, cy: cy, rx: rx, ry: ry, fill: fill }));
      },
      line: function (x1, y1, x2, y2, color, sw) {
        cur().node.appendChild(svgNode('line', {
          x1: x1, y1: y1, x2: x2, y2: y2,
          stroke: color, 'stroke-width': sw, 'stroke-linecap': 'round'
        }));
      },
      fillPoly: function (pts, fill) {
        cur().node.appendChild(svgNode('polygon', {
          points: pts.map(function (pt) { return pt[0] + ',' + pt[1]; }).join(' '),
          fill: fill
        }));
      },
      caption: function (text, x, y, size, fill, halo) {
        var attrs = {
          x: x, y: y, 'text-anchor': 'middle', 'dominant-baseline': 'central',
          'font-size': size, 'font-weight': '700', 'font-family': '"Yu Gothic", Meiryo, sans-serif',
          text: text
        };
        if (halo !== false) {
          cur().node.appendChild(svgNode('text', {
            x: x, y: y, 'text-anchor': 'middle', 'dominant-baseline': 'central',
            'font-size': size, 'font-weight': '700', 'font-family': '"Yu Gothic", Meiryo, sans-serif',
            fill: '#fff', stroke: '#fff', 'stroke-width': size * 0.28, 'stroke-linejoin': 'round',
            text: text
          }));
        }
        attrs.fill = fill;
        cur().node.appendChild(svgNode('text', attrs));
      }
    };
  }

  function canvasStampPainter(ctx) {
    return {
      save: function () { ctx.save(); },
      restore: function () { ctx.restore(); },
      translate: function (x, y) { ctx.translate(x, y); },
      rotate: function (deg) { ctx.rotate(deg * Math.PI / 180); },
      clipRect: function (x, y, w, h) {
        ctx.beginPath();
        ctx.rect(x, y, w, h);
        ctx.clip();
      },
      fillRoundRect: function (x, y, w, h, rx, fill) {
        traceRoundRect(ctx, x, y, w, h, rx || 0);
        ctx.fillStyle = fill;
        ctx.fill();
      },
      strokeRoundRect: function (x, y, w, h, rx, color, sw) {
        traceRoundRect(ctx, x, y, w, h, rx || 0);
        ctx.lineWidth = sw;
        ctx.strokeStyle = color;
        ctx.stroke();
      },
      fillCircle: function (cx, cy, r, fill) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = fill;
        ctx.fill();
      },
      strokeCircle: function (cx, cy, r, color, sw) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.lineWidth = sw;
        ctx.strokeStyle = color;
        ctx.stroke();
      },
      fillEllipse: function (cx, cy, rx, ry, fill) {
        ctx.beginPath();
        ctx.ellipse(cx, cy, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, Math.PI * 2);
        ctx.fillStyle = fill;
        ctx.fill();
      },
      line: function (x1, y1, x2, y2, color, sw) {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.lineWidth = sw;
        ctx.lineCap = 'round';
        ctx.strokeStyle = color;
        ctx.stroke();
      },
      fillPoly: function (pts, fill) {
        if (!pts || !pts.length) return;
        ctx.beginPath();
        pts.forEach(function (pt, index) {
          if (index === 0) ctx.moveTo(pt[0], pt[1]);
          else ctx.lineTo(pt[0], pt[1]);
        });
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
      },
      caption: function (text, x, y, size, fill, halo) {
        ctx.save();
        ctx.font = '700 ' + size + 'px "Yu Gothic", Meiryo, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        if (halo !== false) {
          ctx.lineWidth = size * 0.22;
          ctx.strokeStyle = '#fff';
          ctx.strokeText(text, x, y);
        }
        ctx.fillStyle = fill;
        ctx.fillText(text, x, y);
        ctx.restore();
      }
    };
  }

  function appendStampHandles(group, hw, hh, color, metrics) {
    var knob = Math.max(6 * (metrics.scale || 1), metrics.radius * 0.45);
    var stem = 18 * (metrics.scale || 1);
    var dash = (4 * (metrics.scale || 1)) + ' ' + (3 * (metrics.scale || 1));
    group.appendChild(svgNode('rect', {
      x: -hw, y: -hh, width: hw * 2, height: hh * 2,
      fill: 'none', stroke: color, 'stroke-width': String(1.25 * (metrics.scale || 1)),
      'stroke-dasharray': dash
    }));
    group.appendChild(svgNode('line', {
      x1: 0, y1: -hh, x2: 0, y2: -(hh + stem - 2 * (metrics.scale || 1)),
      stroke: color, 'stroke-width': String(1.5 * (metrics.scale || 1))
    }));
    group.appendChild(svgNode('circle', {
      cx: 0, cy: -(hh + stem), r: knob,
      fill: '#fff', stroke: color, 'stroke-width': '2'
    }));
    [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].forEach(function (corner) {
      group.appendChild(svgNode('rect', {
        x: corner[0] - knob * 0.7, y: corner[1] - knob * 0.7,
        width: knob * 1.4, height: knob * 1.4,
        fill: '#fff', stroke: color, 'stroke-width': '2'
      }));
    });
  }

  function appendStampMark(svg, mark, width, height, metrics, handles) {
    var spec = floorStampSpec(mark.stamp);
    if (!spec || typeof surveyPaintFloorStamp !== 'function') return;
    var hw = Math.abs(mark.hw) * width;
    var hh = Math.abs(mark.hh) * height;
    if (hw < 1 || hh < 1) return;
    var cx = mark.cx * width;
    var cy = mark.cy * height;
    var deg = ((mark.rot || 0) * 180) / Math.PI;
    var group = svgNode('g', { transform: 'translate(' + cx + ' ' + cy + ') rotate(' + deg + ')' });
    var scaled = svgNode('g', { transform: 'scale(' + ((hw * 2) / spec.w) + ' ' + ((hh * 2) / spec.h) + ')' });
    surveyPaintFloorStamp(svgStampPainter(scaled), spec.id, spec.w, spec.h);
    group.appendChild(scaled);
    if (handles) appendStampHandles(group, hw, hh, '#c0392b', metrics);
    svg.appendChild(group);
  }

  function makeStamp(id, cx, cy, layer) {
    var spec = floorStampSpec(id);
    if (!spec) return null;
    var rect = layer.getBoundingClientRect();
    var pw = Math.max(88, rect.width * 0.22);
    var ph = pw * spec.h / spec.w;
    if (ph > rect.height * 0.55) {
      ph = Math.max(36, rect.height * 0.55);
      pw = ph * spec.w / spec.h;
    }
    return {
      id: markId(),
      kind: 'stamp',
      stamp: spec.id,
      cx: clamp01(cx),
      cy: clamp01(cy),
      hw: Math.min(0.95, (pw / 2) / Math.max(1, rect.width)),
      hh: Math.min(0.95, (ph / 2) / Math.max(1, rect.height)),
      rot: 0
    };
  }

  function pointInArea(point, mark, layer) {
    var rect = layer.getBoundingClientRect();
    var local = areaWorldToLocal(mark, point.x * rect.width, point.y * rect.height, rect.width, rect.height);
    return Math.abs(local.x) <= Math.abs(mark.hw) * rect.width + 3 && Math.abs(local.y) <= Math.abs(mark.hh) * rect.height + 3;
  }

  function resizeArea(mark, drag, point, layer) {
    var origin = drag.origin;
    var rect = layer.getBoundingClientRect();
    var width = rect.width;
    var height = rect.height;
    var rot = origin.rot || 0;
    var cos = Math.cos(rot);
    var sin = Math.sin(rot);
    var hw = Math.abs(origin.hw) * width;
    var hh = Math.abs(origin.hh) * height;
    var oppLx = -drag.signX * hw;
    var oppLy = -drag.signY * hh;
    var oppWx = origin.cx * width + oppLx * cos - oppLy * sin;
    var oppWy = origin.cy * height + oppLx * sin + oppLy * cos;
    var dx = point.x * width - oppWx;
    var dy = point.y * height - oppWy;
    var lx = dx * cos + dy * sin;
    var ly = -dx * sin + dy * cos;
    var newHw = Math.max(14, Math.abs(lx)) / 2;
    var newHh = Math.max(14, Math.abs(ly)) / 2;
    var midLx = (lx < 0 ? -1 : 1) * newHw;
    var midLy = (ly < 0 ? -1 : 1) * newHh;
    mark.cx = (oppWx + midLx * cos - midLy * sin) / width;
    mark.cy = (oppWy + midLx * sin + midLy * cos) / height;
    mark.hw = newHw / width;
    mark.hh = newHh / height;
    mark.rot = rot;
  }

  function paintFloorMarks() {
    var box = floorMarkBox();
    var svg = box && box.querySelector('.floor-mark-svg');
    var del = box && box.querySelector('.floor-mark-delete');
    var undo = box && box.querySelector('.floor-mark-undo');
    var range = box && box.querySelector('.floor-mark-range');
    var shapeBtn = box && box.querySelector('.floor-mark-shape');
    if (!svg) return;
    var sizeSel = box.querySelector('.floor-mark-size-select');
    if (sizeSel && String(sizeSel.value) !== String(markSizeLevel())) sizeSel.value = String(markSizeLevel());
    if (del) del.hidden = !selectedMarkIds.length;
    if (undo) undo.disabled = !floorMarkHistory.length;
    if (range) range.classList.toggle('is-on', floorMarkRange);
    if (shapeBtn) {
      shapeBtn.classList.toggle('is-on', floorMarkShape);
      shapeBtn.setAttribute('aria-pressed', floorMarkShape ? 'true' : 'false');
    }
    var stampBtn = box.querySelector('.floor-mark-stamp');
    if (stampBtn) {
      stampBtn.classList.toggle('is-on', !!floorMarkStamp);
      stampBtn.setAttribute('aria-pressed', floorMarkStamp ? 'true' : 'false');
    }
    box.querySelectorAll('.floor-mark-stamp-choice').forEach(function (choice) {
      choice.classList.toggle('is-on', choice.getAttribute('data-stamp') === floorMarkStamp);
    });
    var layer = box.querySelector('.floor-mark-layer');
    var lw = layer ? layer.clientWidth : 0;
    var lh = layer ? layer.clientHeight : 0;
    if (lw < 2 || lh < 2) return;
    svg.setAttribute('viewBox', '0 0 ' + lw + ' ' + lh);
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    var metrics = markMetrics(lw);
    function drawArrow(x1, y1, x2, y2, color) {
      var parts = arrowGeometry(x1 * lw, y1 * lh, x2 * lw, y2 * lh, metrics.head, metrics.wing);
      svg.appendChild(svgNode('line', {
        x1: parts.x1, y1: parts.y1, x2: parts.x2, y2: parts.y2,
        stroke: color, 'stroke-width': String(metrics.stroke), 'stroke-linecap': 'round'
      }));
      svg.appendChild(svgNode('polygon', { points: parts.head, fill: color, stroke: color, 'stroke-width': '1' }));
    }
    var root = document.getElementById('survey-root');
    var marksLive = floorMarkEditing && !!(root && !root.classList.contains('readonly'));
    if (box) box.classList.toggle('is-marking', floorMarkEditing);
    var pencil = box && box.querySelector('.floor-mark-pencil');
    if (pencil) {
      pencil.classList.toggle('is-on', floorMarkEditing);
      pencil.setAttribute('aria-pressed', floorMarkEditing ? 'true' : 'false');
    }
    var singleId = marksLive && selectedMarkIds.length === 1 ? selectedMarkIds[0] : '';
    var handle = Math.max(6 * (metrics.scale || 1), metrics.radius * 0.45);
    floorMarks.forEach(function (mark) {
      var on = marksLive && markSelected(mark.id);
      var color = on ? '#c0392b' : '#1a1a1a';
      if (mark.kind === 'number') {
        svg.appendChild(svgNode('circle', {
          cx: mark.x * lw, cy: mark.y * lh, r: metrics.radius,
          fill: '#fff', stroke: color, 'stroke-width': String(on ? metrics.ring + 1 : metrics.ring)
        }));
        svg.appendChild(svgNode('text', {
          x: mark.x * lw, y: mark.y * lh, 'text-anchor': 'middle', 'dominant-baseline': 'central',
          'font-size': mark.n >= 10 ? Math.round(metrics.font * 0.82) : metrics.font,
          'font-family': 'sans-serif', fill: color, text: String(mark.n)
        }));
      } else if (mark.kind === 'arrow') {
        drawArrow(mark.x1, mark.y1, mark.x2, mark.y2, color);
        if (on && mark.id === singleId) {
          svg.appendChild(svgNode('circle', { cx: mark.x1 * lw, cy: mark.y1 * lh, r: handle, fill: '#fff', stroke: color, 'stroke-width': '2' }));
          svg.appendChild(svgNode('circle', { cx: mark.x2 * lw, cy: mark.y2 * lh, r: handle, fill: '#fff', stroke: color, 'stroke-width': '2' }));
        }
      } else if (mark.kind === 'area') {
        appendAreaMark(svg, mark, lw, lh, color, metrics, on && mark.id === singleId);
      } else if (mark.kind === 'stamp') {
        appendStampMark(svg, mark, lw, lh, metrics, on && mark.id === singleId);
      }
    });
    if (floorMarkDraft && floorMarkDraft.kind === 'range') {
      var rx = Math.min(floorMarkDraft.x1, floorMarkDraft.x2) * lw;
      var ry = Math.min(floorMarkDraft.y1, floorMarkDraft.y2) * lh;
      var rw = Math.abs(floorMarkDraft.x2 - floorMarkDraft.x1) * lw;
      var rh = Math.abs(floorMarkDraft.y2 - floorMarkDraft.y1) * lh;
      svg.appendChild(svgNode('rect', {
        x: rx, y: ry, width: rw, height: rh,
        fill: 'rgba(36,113,163,0.16)', stroke: '#2471a3', 'stroke-width': '2'
      }));
    } else if (floorMarkDraft && floorMarkDraft.kind === 'area') {
      appendAreaMark(svg, areaFromDrag(floorMarkDraft.x1, floorMarkDraft.y1, floorMarkDraft.x2, floorMarkDraft.y2), lw, lh, '#2471a3', metrics, false);
    } else if (floorMarkDraft) {
      drawArrow(floorMarkDraft.x1, floorMarkDraft.y1, floorMarkDraft.x2, floorMarkDraft.y2, '#2471a3');
    }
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
    var rect = layer.getBoundingClientRect();
    var metrics = markMetrics(rect.width);
    var pad = metrics.scale || 1;
    var endGrab = metrics.radius + 6 * pad;
    var numberGrab = metrics.radius + 4 * pad;
    var lineGrab = Math.max(8 * pad, metrics.stroke + 4 * pad);
    if (selectedMarkIds.length === 1) {
      for (i = 0; i < floorMarks.length; i++) {
        mark = floorMarks[i];
        if ((mark.kind !== 'area' && mark.kind !== 'stamp') || mark.id !== selectedMarkIds[0]) continue;
        var knob = Math.max(6 * pad, metrics.radius * 0.45) + 6 * pad;
        var spin = areaLocalToWorld(mark, 0, -(Math.abs(mark.hh) * rect.height + 18 * pad), rect.width, rect.height);
        if (pointDistance(point.x, point.y, spin.x / rect.width, spin.y / rect.height, layer) <= knob) {
          return { mark: mark, part: 'rotate' };
        }
        var corners = [{ sx: -1, sy: -1 }, { sx: 1, sy: -1 }, { sx: 1, sy: 1 }, { sx: -1, sy: 1 }];
        var c;
        for (c = 0; c < corners.length; c++) {
          var corner = areaLocalToWorld(mark, corners[c].sx * mark.hw * rect.width, corners[c].sy * mark.hh * rect.height, rect.width, rect.height);
          if (pointDistance(point.x, point.y, corner.x / rect.width, corner.y / rect.height, layer) <= knob) {
            return { mark: mark, part: 'resize', signX: corners[c].sx, signY: corners[c].sy };
          }
        }
      }
    }
    for (i = floorMarks.length - 1; i >= 0; i--) {
      mark = floorMarks[i];
      if (mark.kind !== 'arrow') continue;
      if (pointDistance(point.x, point.y, mark.x1, mark.y1, layer) <= endGrab) return { mark: mark, part: 'start' };
      if (pointDistance(point.x, point.y, mark.x2, mark.y2, layer) <= endGrab) return { mark: mark, part: 'end' };
    }
    for (i = floorMarks.length - 1; i >= 0; i--) {
      mark = floorMarks[i];
      if ((mark.kind === 'area' || mark.kind === 'stamp') && pointInArea(point, mark, layer)) return { mark: mark, part: 'body' };
      if (mark.kind === 'number' && pointDistance(point.x, point.y, mark.x, mark.y, layer) <= numberGrab) return { mark: mark, part: 'body' };
      if (mark.kind === 'arrow' && segmentDistance(point.x, point.y, mark.x1, mark.y1, mark.x2, mark.y2, layer) <= lineGrab) return { mark: mark, part: 'body' };
    }
    return null;
  }

  function copyMark(mark) {
    return JSON.parse(JSON.stringify(mark));
  }

  function setFloorHelp(open) {
    var box = floorMarkBox();
    var help = box && box.querySelector('.floor-mark-help');
    var panel = box && box.querySelector('.floor-mark-help-panel');
    if (!help || !panel) return;
    if (open) setStampPanel(false);
    panel.hidden = !open;
    help.classList.toggle('is-on', !!open);
    help.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function setStampPanel(open) {
    var box = floorMarkBox();
    var btn = box && box.querySelector('.floor-mark-stamp');
    var panel = box && box.querySelector('.floor-mark-stamp-panel');
    if (!btn || !panel) return;
    panel.hidden = !open;
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function fillStampPanel(panel) {
    if (!panel || panel.childElementCount || typeof surveyPaintFloorStamp !== 'function') return;
    (window.surveyFloorStamps || []).forEach(function (spec) {
      var choice = document.createElement('button');
      choice.type = 'button';
      choice.className = 'floor-mark-stamp-choice';
      choice.title = spec.label;
      choice.setAttribute('data-stamp', spec.id);
      var svg = svgNode('svg', {
        viewBox: (-spec.w / 2) + ' ' + (-spec.h / 2) + ' ' + spec.w + ' ' + spec.h
      });
      surveyPaintFloorStamp(svgStampPainter(svg), spec.id, spec.w, spec.h);
      choice.appendChild(svg);
      panel.appendChild(choice);
    });
  }

  var floorPopupHome = null;
  var floorPopupBasis = 0;

  function openFloorPopup() {
    var box = floorMarkBox();
    if (!box || floorPopupHome || !box.parentNode) return;
    var basisImg = document.getElementById('paper-floor-img');
    if (basisImg && basisImg.naturalWidth && basisImg.naturalHeight && box.clientWidth > 2 && box.clientHeight > 2) {
      floorPopupBasis = basisImg.naturalWidth * Math.min(box.clientWidth / basisImg.naturalWidth, box.clientHeight / basisImg.naturalHeight);
    }
    var hold = document.createElement('div');
    hold.className = 'survey-paper-floor-hold';
    hold.style.minHeight = box.offsetHeight + 'px';
    var parent = box.parentNode;
    var next = box.nextSibling;
    parent.insertBefore(hold, box);
    var popup = document.createElement('div');
    popup.className = 'floor-mark-popup';
    popup.addEventListener('click', function (event) {
      if (event.target === popup) setMarkEditing(false);
    });
    document.body.appendChild(popup);
    popup.appendChild(box);
    box.classList.add('is-floor-popup');
    document.body.classList.add('floor-mark-popup-open');
    floorPopupHome = { parent: parent, next: next, hold: hold, popup: popup };
    placeFloorMarks();
    requestAnimationFrame(placeFloorMarks);
  }

  function closeFloorPopup() {
    var home = floorPopupHome;
    floorPopupBasis = 0;
    if (!home) return;
    var box = floorMarkBox();
    floorPopupHome = null;
    if (box) {
      box.classList.remove('is-floor-popup');
      if (home.next && home.next.parentNode === home.parent) home.parent.insertBefore(box, home.next);
      else home.parent.appendChild(box);
    }
    if (home.hold && home.hold.parentNode) home.hold.parentNode.removeChild(home.hold);
    if (home.popup && home.popup.parentNode) home.popup.parentNode.removeChild(home.popup);
    document.body.classList.remove('floor-mark-popup-open');
    placeFloorMarks();
    requestAnimationFrame(placeFloorMarks);
  }

  function setMarkEditing(on) {
    floorMarkEditing = !!on;
    if (!floorMarkEditing) {
      floorMarkRange = false;
      floorMarkShape = false;
      floorMarkStamp = '';
      setStampPanel(false);
      selectedMarkIds = [];
      floorMarkDraft = null;
      floorMarkDrag = null;
      setFloorHelp(false);
      closeFloorPopup();
    } else {
      if (floorMarkMeta) floorMarkMeta.size = 1;
      openFloorPopup();
    }
    paintFloorMarks();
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
            if (floorMarkRange) {
              floorMarkShape = false;
              floorMarkStamp = '';
              setStampPanel(false);
            }
            paintFloorMarks();
          });
        }
        var helpBtn = box.querySelector('.floor-mark-help');
        if (helpBtn) {
          helpBtn.addEventListener('click', function (event) {
            event.preventDefault();
            event.stopPropagation();
            var panel = box.querySelector('.floor-mark-help-panel');
            setFloorHelp(!(panel && !panel.hidden));
          });
        }
        if (!window.__floorMarkHelp) {
          window.__floorMarkHelp = true;
          document.addEventListener('click', function (event) {
            var help = document.querySelector('#paper-floorplan .floor-mark-help');
            var panel = document.querySelector('#paper-floorplan .floor-mark-help-panel');
            if (!help || !panel || panel.hidden) return;
            if (help.contains(event.target) || panel.contains(event.target)) return;
            setFloorHelp(false);
          });
        }
        var shapeBtn = box.querySelector('.floor-mark-shape');
        if (shapeBtn) {
          shapeBtn.addEventListener('click', function (event) {
            event.preventDefault();
            event.stopPropagation();
            floorMarkShape = !floorMarkShape;
            if (floorMarkShape) {
              floorMarkRange = false;
              floorMarkStamp = '';
              setStampPanel(false);
            }
            paintFloorMarks();
          });
        }
        var stampBtn = box.querySelector('.floor-mark-stamp');
        var stampPanel = box.querySelector('.floor-mark-stamp-panel');
        if (stampBtn && stampPanel) {
          fillStampPanel(stampPanel);
          stampBtn.addEventListener('click', function (event) {
            event.preventDefault();
            event.stopPropagation();
            setFloorHelp(false);
            fillStampPanel(stampPanel);
            setStampPanel(stampPanel.hidden);
          });
          stampPanel.addEventListener('click', function (event) {
            event.preventDefault();
            event.stopPropagation();
            var node = event.target;
            var choice = null;
            while (node && node !== stampPanel) {
              if (node.getAttribute && node.getAttribute('data-stamp')) {
                choice = node;
                break;
              }
              node = node.parentNode;
            }
            if (!choice) return;
            var id = choice.getAttribute('data-stamp');
            floorMarkStamp = floorMarkStamp === id ? '' : id;
            if (floorMarkStamp) {
              floorMarkShape = false;
              floorMarkRange = false;
            }
            setStampPanel(false);
            paintFloorMarks();
          });
        }
        if (!window.__floorStampPanel) {
          window.__floorStampPanel = true;
          document.addEventListener('click', function (event) {
            var wrap = document.querySelector('#paper-floorplan .floor-mark-stamp-wrap');
            var panel = document.querySelector('#paper-floorplan .floor-mark-stamp-panel');
            if (!wrap || !panel || panel.hidden) return;
            if (wrap.contains(event.target)) return;
            setStampPanel(false);
          });
        }
        var pencilBtn = box.querySelector('.floor-mark-pencil');
        if (pencilBtn) {
          pencilBtn.addEventListener('click', function (event) {
            event.preventDefault();
            event.stopPropagation();
            setMarkEditing(!floorMarkEditing);
          });
        }
        if (!window.__floorPopupKey) {
          window.__floorPopupKey = true;
          document.addEventListener('keydown', function (event) {
            if (event.key !== 'Escape' || !floorMarkEditing) return;
            setMarkEditing(false);
          });
        }
        var replaceBtn = box.querySelector('#paper-floor-replace');
        if (replaceBtn) {
          replaceBtn.addEventListener('click', function (event) {
            event.preventDefault();
            event.stopPropagation();
            var input = box.querySelector('input[data-floor-role="plain"]');
            if (input) input.click();
          });
        }
        var sizeSel = box.querySelector('.floor-mark-size-select');
        if (sizeSel) {
          sizeSel.addEventListener('change', function (event) {
            event.stopPropagation();
            floorMarkMeta.size = clampMarkSize(sizeSel.value);
            paintFloorMarks();
          });
          sizeSel.addEventListener('pointerdown', function (event) {
            event.stopPropagation();
          });
        }
        layer.addEventListener('pointerdown', function (event) {
          if (!floorMarkEditing) return;
          if (event.button != null && event.button !== 0) return;
          var point = markPoint(event, layer);
          var hit = hitFloorMark(point, layer);
          floorMarkBefore = snapshotMarks();
          floorMarkDraft = null;
          if (hit && hit.part !== 'body') {
            selectedMarkIds = [hit.mark.id];
            var drag = { part: hit.part, sx: point.x, sy: point.y, origin: copyMark(hit.mark), id: hit.mark.id, signX: hit.signX, signY: hit.signY };
            if (hit.part === 'rotate') {
              var spinRect = layer.getBoundingClientRect();
              var ang = Math.atan2(point.y * spinRect.height - hit.mark.cy * spinRect.height, point.x * spinRect.width - hit.mark.cx * spinRect.width);
              drag.angleOffset = ang - (hit.mark.rot || 0);
            }
            floorMarkDrag = drag;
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
          } else if (floorMarkStamp) {
            selectedMarkIds = [];
            floorMarkDrag = { part: 'stamp', sx: point.x, sy: point.y, stamp: floorMarkStamp };
          } else {
            selectedMarkIds = [];
            floorMarkDrag = { part: 'create', sx: point.x, sy: point.y };
            floorMarkDraft = { kind: floorMarkShape ? 'area' : 'arrow', x1: point.x, y1: point.y, x2: point.x, y2: point.y };
          }
          try { layer.setPointerCapture(event.pointerId); } catch (e) {}
          paintFloorMarks();
          event.preventDefault();
        });
        layer.addEventListener('pointermove', function (event) {
          if (!floorMarkDrag) return;
          if (floorMarkDrag.part === 'stamp') return;
          var point = markPoint(event, layer);
          if (floorMarkDrag.part === 'create' || floorMarkDrag.part === 'range') {
            floorMarkDraft = {
              kind: floorMarkDrag.part === 'range' ? 'range' : (floorMarkShape ? 'area' : 'arrow'),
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
          } else if (floorMarkDrag.part === 'rotate') {
            var spinRect = layer.getBoundingClientRect();
            var ang = Math.atan2(point.y * spinRect.height - floorMarkDrag.origin.cy * spinRect.height, point.x * spinRect.width - floorMarkDrag.origin.cx * spinRect.width);
            mark.rot = ang - floorMarkDrag.angleOffset;
          } else if (floorMarkDrag.part === 'resize') {
            resizeArea(mark, floorMarkDrag, point, layer);
          }
          paintFloorMarks();
        });
        function finishMark(event) {
          if (!floorMarkDrag) return;
          var point = markPoint(event, layer);
          if (floorMarkDrag.part === 'stamp') {
            var stamped = makeStamp(floorMarkDrag.stamp, floorMarkDrag.sx, floorMarkDrag.sy, layer);
            if (stamped) {
              floorMarks.push(stamped);
              selectedMarkIds = [stamped.id];
            }
          } else if (floorMarkDrag.part === 'create') {
            var moved = pointDistance(floorMarkDrag.sx, floorMarkDrag.sy, point.x, point.y, layer);
            var made = null;
            if (floorMarkShape) {
              var area = areaFromDrag(floorMarkDrag.sx, floorMarkDrag.sy, point.x, point.y);
              var areaRect = layer.getBoundingClientRect();
              if (area.hw * areaRect.width >= 12 || area.hh * areaRect.height >= 12) {
                area.id = markId();
                made = area;
              }
            } else {
              made = moved < 8
                ? { id: markId(), kind: 'number', x: floorMarkDrag.sx, y: floorMarkDrag.sy, n: nextMarkNumber() }
                : { id: markId(), kind: 'arrow', x1: floorMarkDrag.sx, y1: floorMarkDrag.sy, x2: point.x, y2: point.y };
            }
            if (made) {
              floorMarks.push(made);
              selectedMarkIds = [made.id];
            }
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
            if (!floorMarkEditing || !selectedMarkIds.length || !root || root.classList.contains('readonly')) return;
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
    var draft = floorViewDraft();
    if (!draft) {
      try { rememberSavedFloor(rec()); } catch (e) { /* 編集中は get が空でも保存済み下書きを使う */ }
      draft = floorViewDraft();
    }
    var empty = document.getElementById('work-floor-empty');
    if (draft && draft.fileKey && blobCache[draft.fileKey]) draft.url = blobCache[draft.fileKey];
    if (draft && draft.url) {
      paintFloorPreview(draft.url);
      if (empty) empty.style.display = 'none';
      return;
    }
    if (!draft || !draft.fileKey) {
      paintFloorPreview('');
      if (empty) empty.style.display = '';
      return;
    }
    if (empty) empty.style.display = 'none';
    var box = document.getElementById('paper-floorplan');
    if (box) box.classList.add('has-image');
    document.querySelectorAll('.js-floor-img').forEach(function (img) {
      img.style.setProperty('display', 'block', 'important');
      loadImage(draft.fileKey, img, function (ready) {
        if (ready && ready.indexOf('blob:') === 0) draft.url = ready;
        paintFloorPreview(blobCache[draft.fileKey] || draft.url || ready);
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

  function hideNetDirect() {
    var labels = document.querySelectorAll('#record-gaia .control-label-gaia, #record-gaia .control-label-text-gaia');
    Array.prototype.forEach.call(labels, function (label) {
      var text = normalizedLabel(label);
      if (text !== 'NET/直接' && text !== 'NET_直接') return;
      var control = label.closest('.control-gaia');
      if (!control || (control.querySelector && control.querySelector('#survey-root'))) return;
      var row = control.closest('.row-gaia');
      if (row && row.querySelector('#survey-root, #user-js-report_paper')) {
        hideOffscreen(control);
        return;
      }
      hideOffscreen(row || control);
    });
    hideFieldRow('NET_直接');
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

  function hideLabeledChrome() {
    var root = document.getElementById('survey-root');
    var names = {
      '連携・内部項目': true,
      'その他（写真・特記）': true,
      '状況（被害程度）': true,
      '間取図記号': true
    };
    function labelOf(el) {
      var text = '';
      function walk(node) {
        if (node.nodeType === 3) {
          text += node.textContent;
          return;
        }
        if (node.nodeType !== 1) return;
        if (node.tagName === 'BUTTON') return;
        if (node !== el && node.classList && node.classList.contains('row-gaia')) return;
        if (node.classList && node.classList.contains('control-value-gaia')) return;
        Array.prototype.forEach.call(node.childNodes, walk);
      }
      walk(el);
      return text.replace(/[\s*＊]/g, '');
    }
    document.querySelectorAll('#record-gaia .row-gaia, #record-gaia .control-group-gaia').forEach(function (el) {
      if (el.closest && el.closest('#survey-root')) return;
      if (root && el.contains(root)) return;
      if (!names[labelOf(el)]) return;
      var row = el.classList.contains('row-gaia') ? el : (el.closest('.row-gaia') || el);
      if (root && row.contains(root)) return;
      row.classList.add('survey-native-hide');
      hideOffscreen(row);
    });
  }

  function hideNative() {
    HIDE_CODES.forEach(function (code) {
      if (code === BODY_FIELD || code === PHOTO_BODY_FIELD) return;
      if (code === PHOTO_TABLE || code === PLAIN_FLOOR_FIELD || code === STATUS_FIELD || code === MARK_FIELD) return;
      if (code === '電話番号') return;
      try { kintone.app.record.setFieldShown(code, false); } catch (e) {}
    });
    try { kintone.app.record.setFieldShown('電話番号', true); } catch (e) {}
    try { kintone.app.record.setFieldShown('現場住所', true); } catch (e) {}
    ['写真', '間取り図', PLAIN_FLOOR_FIELD, PHOTO_TABLE].forEach(function (code) {
      try { kintone.app.record.setFieldShown(code, true); } catch (e) {}
    });
    parkNativeAttachments();
    try { kintone.app.record.setFieldShown(STATUS_FIELD, true); } catch (e) {}
    try { kintone.app.record.setFieldShown('取引区分', true); } catch (e) {}
    hideNetDirect();
    [BODY_FIELD, PHOTO_BODY_FIELD, MARK_FIELD].forEach(function (code) {
      try { kintone.app.record.setFieldShown(code, true); } catch (e) {}
      hideFieldRow(code);
    });
    hideLabeledChrome();
  }

  function moveFloorPlan() {
    try { kintone.app.record.setFieldShown(floorFieldCode(), true); } catch (e) {}
    hideFieldRow(floorFieldCode());
  }

  function statusControl() {
    var el = null;
    try { el = kintone.app.record.getFieldElement(STATUS_FIELD); } catch (e) {}
    if (el) return el.closest('.control-gaia') || el;
    var labels = document.querySelectorAll('.control-label-gaia');
    var i;
    for (i = 0; i < labels.length; i++) {
      if ((labels[i].textContent || '').replace(/\s+/g, '') !== STATUS_FIELD) continue;
      var control = labels[i].closest('.control-gaia');
      if (control) return control;
    }
    return null;
  }

  function normalizedLabel(el) {
    return (el && el.textContent ? el.textContent : '').replace(/[\s*＊]/g, '');
  }

  function ownControl(node) {
    if (!node) return null;
    var control = node.classList && node.classList.contains('control-gaia') ? node : (node.closest ? node.closest('.control-gaia') : null);
    if (!control || control.classList.contains('control-group-gaia')) return null;
    if (control.querySelector && control.querySelector('#survey-root')) return null;
    return control;
  }

  function fieldControl(code) {
    var el = null;
    try { el = kintone.app.record.getFieldElement(code); } catch (e) {}
    var viaApi = ownControl(el);
    if (viaApi) return viaApi;
    var labels = document.querySelectorAll('#record-gaia .control-label-gaia');
    var i, control;
    for (i = 0; i < labels.length; i++) {
      if (normalizedLabel(labels[i]) !== code) continue;
      control = ownControl(labels[i]);
      if (control) return control;
    }
    return null;
  }

  function groupControl(markers) {
    var groups = document.querySelectorAll('#record-gaia .control-group-gaia');
    var i, labels, text;
    for (i = 0; i < groups.length; i++) {
      labels = groups[i].querySelectorAll('.control-label-gaia');
      text = Array.prototype.map.call(labels, normalizedLabel).join('');
      if (markers.every(function (marker) { return text.indexOf(marker) !== -1; })) return groups[i];
    }
    return null;
  }

  function ensureGroupRow(group) {
    var parent = group.parentNode;
    if (parent && parent.classList && parent.classList.contains('survey-trade-row')) return parent;
    if (parent && parent.classList && parent.classList.contains('row-gaia')) {
      var controls = parent.querySelectorAll(':scope > .control-gaia, :scope > .control-group-gaia');
      if (controls.length === 1 && (controls[0] === group || controls[0].contains(group))) {
        parent.classList.add('survey-trade-row', 'survey-no-print');
        return parent;
      }
    }
    var row = document.createElement('div');
    row.className = 'row-gaia clearFix-cybozu survey-trade-row survey-no-print';
    row.appendChild(group);
    return row;
  }

  function syncPaperField(code, value) {
    document.querySelectorAll('#survey-root [data-field="' + code + '"]').forEach(function (el) {
      if (el.value !== value) el.value = value;
    });
  }

  function bindSiteDetailMirrors() {
    var address = controlInput('現場住所');
    if (address && address.getAttribute('data-site-mirror') !== '1') {
      address.setAttribute('data-site-mirror', '1');
      address.addEventListener('input', function () {
        syncPaperField('顧客住所', address.value);
      });
    }
    var phone = controlInput('電話番号');
    if (phone && phone.getAttribute('data-site-mirror') !== '1') {
      phone.setAttribute('data-site-mirror', '1');
      phone.addEventListener('input', function () {
        syncPaperField('電話番号', phone.value);
      });
    }
  }

  function placeSiteDetailsBelowName() {
    var site = fieldControl('現場名');
    if (!site) return;
    var siteRow = site.closest('.row-gaia');
    if (!siteRow || !siteRow.parentNode || siteRow.contains(document.getElementById('survey-root'))) return;
    var anchor = siteRow;
    ['現場住所', '電話番号'].forEach(function (code) {
      var control = fieldControl(code);
      if (!control || siteRow.contains(control)) return;
      var row = control.closest('.row-gaia');
      if (!row || row.contains(document.getElementById('survey-root'))) return;
      var siblings = row.querySelectorAll(':scope > .control-gaia, :scope > .control-group-gaia');
      if (siblings.length > 1) {
        var split = document.createElement('div');
        split.className = 'row-gaia clearFix-cybozu survey-site-row survey-no-print';
        split.appendChild(control);
        row = split;
      }
      row.classList.add('survey-site-row', 'survey-no-print');
      anchor.parentNode.insertBefore(row, anchor.nextSibling);
      anchor = row;
    });
    bindSiteDetailMirrors();
    var paper = '';
    var sources = [screenRecord];
    try {
      var app = kintone.app.record.get();
      if (app && app.record) sources.push(app.record);
    } catch (e) {}
    sources.forEach(function (source) {
      if (paper) return;
      var text = source && source['顧客住所'] ? (source['顧客住所'].value || '') : '';
      if (String(text).trim()) paper = text;
    });
    var address = controlInput('現場住所');
    if (address) {
      if (!String(address.value || '').trim() && paper) address.value = paper;
      if (String(address.value || '').trim()) syncPaperField('顧客住所', address.value);
      return;
    }
    var shown = fieldControl('現場住所');
    var valueEl = shown && shown.querySelector('.control-value-gaia');
    if (valueEl && !String(valueEl.textContent || '').trim() && paper) valueEl.textContent = paper;
  }

  function placeTradeGroupsAboveSite() {
    var site = fieldControl('現場名');
    if (!site) return;
    var siteRow = site.closest('.row-gaia');
    if (!siteRow || !siteRow.parentNode || siteRow.contains(document.getElementById('survey-root'))) return;
    [
      ['工務店名', '工務店担当者'],
      ['連絡者氏名', '連絡者住所']
    ].forEach(function (markers) {
      var group = groupControl(markers);
      if (!group || site.contains(group)) return;
      group.classList.add('control-group-gaia-expanded');
      group.classList.remove('control-group-gaia-collapsed');
      var row = ensureGroupRow(group);
      if (row === siteRow || row.contains(site)) return;
      siteRow.parentNode.insertBefore(row, siteRow);
    });
  }

  function controlInput(code) {
    var control = fieldControl(code);
    if (!control) return null;
    return control.querySelector('input.input-text-cybozu, textarea, input');
  }

  function readControlValue(code) {
    var input = controlInput(code);
    if (input) return input.value;
    var current = kintone.app.record.get();
    return current && current.record ? fieldText(current.record, code) : '';
  }

  function syncSiteNameToPaper(value) {
    document.querySelectorAll('#survey-root [data-field="顧客名"]').forEach(function (el) {
      el.value = value;
    });
  }

  function bindSiteNameMirror() {
    var input = controlInput('現場名');
    if (!input || input.getAttribute('data-site-mirror') === '1') return;
    input.setAttribute('data-site-mirror', '1');
    input.addEventListener('input', function () {
      syncSiteNameToPaper(input.value);
    });
  }

  function copyContactNameToSite() {
    var current = kintone.app.record.get();
    if (!current || !current.record) return;
    if (currentTradeType(current.record) !== 'BtoC') return;
    var record = current.record;
    var name = readControlValue('連絡者氏名');
    var address = readControlValue('連絡者住所');
    var phone = readControlValue('連絡者電話番号');
    if (record['現場名']) record['現場名'].value = name;
    if (record['顧客名']) record['顧客名'].value = name;
    if (record['現場住所']) record['現場住所'].value = address;
    if (record['顧客住所']) record['顧客住所'].value = address;
    if (record['電話番号']) record['電話番号'].value = phone;
    kintone.app.record.set({ record: record });
    setTimeout(function () {
      placeTradeGroupsAboveSite();
      placeCopyButton();
      placeSiteDetailsBelowName();
      bindSiteNameMirror();
      bindSiteDetailMirrors();
      var target = controlInput('現場名');
      if (target) target.value = name;
      syncSiteNameToPaper(name);
      var addressInput = controlInput('現場住所');
      if (addressInput) addressInput.value = address;
      syncPaperField('顧客住所', address);
      var phoneInput = controlInput('電話番号');
      if (phoneInput) phoneInput.value = phone;
      syncPaperField('電話番号', phone);
    }, 0);
  }

  function placeCopyButton() {
    bindSiteNameMirror();
    var existing = document.getElementById('copy-btoc-button');
    var holder = document.querySelector('#record-gaia .survey-copy-row');
    var tradeType = currentTradeType(screenRecord || ((kintone.app.record.get() || {}).record));
    if (!currentEditable || tradeType !== 'BtoC') {
      if (existing) existing.style.display = 'none';
      if (holder) holder.style.display = 'none';
      return;
    }
    var site = fieldControl('現場名');
    if (!site) return;
    var siteRow = site.closest('.row-gaia');
    if (!siteRow || !siteRow.parentNode) return;
    if (!holder) {
      holder = document.createElement('div');
      holder.className = 'row-gaia clearFix-cybozu survey-copy-row survey-no-print';
    }
    holder.style.display = '';
    var button = existing || document.createElement('button');
    button.id = 'copy-btoc-button';
    button.type = 'button';
    button.className = 'js-auto-copy-btn';
    button.textContent = '自動反映';
    button.title = '連絡者の氏名・住所・電話番号を現場へ反映します';
    button.style.display = '';
    if (!button.getAttribute('data-bound')) {
      button.setAttribute('data-bound', '1');
      button.addEventListener('click', function (event) {
        event.preventDefault();
        copyContactNameToSite();
      });
    }
    if (button.parentNode !== holder) holder.appendChild(button);
    siteRow.parentNode.insertBefore(holder, siteRow);
  }

  function tradeLayoutRow(markers) {
    var scopes = [document.querySelector('#record-gaia .layout-gaia'), document.getElementById('user-js-report_paper')];
    var s, rows, i, labels, text, hit;
    for (s = 0; s < scopes.length; s++) {
      if (!scopes[s]) continue;
      rows = Array.prototype.filter.call(scopes[s].children, function (el) {
        return el.classList && el.classList.contains('row-gaia');
      });
      for (i = 0; i < rows.length; i++) {
        if (rows[i].querySelector('#survey-root, .survey-status-slot')) continue;
        labels = rows[i].querySelectorAll('.control-label-gaia, .group-label-gaia');
        text = Array.prototype.map.call(labels, normalizedLabel).join('');
        hit = markers.every(function (marker) { return text.indexOf(marker) !== -1; });
        if (hit) return rows[i];
      }
    }
    return null;
  }

  function placeStatusAboveNav() {
    var root = document.getElementById('survey-root');
    if (!root) return;
    var controls = [statusControl(), fieldControl('取引区分')].filter(Boolean);
    if (!controls.length) return;
    var slot = document.querySelector('#record-gaia .survey-status-slot');
    if (!slot) {
      slot = document.createElement('div');
      slot.className = 'survey-status-slot survey-no-print';
    }
    controls.forEach(function (control) {
      if (!control || control === slot || (control.contains && control.contains(slot))) return;
      if (control.querySelector && control.querySelector('#survey-root')) return;
      var row = control.closest('.row-gaia');
      slot.appendChild(control);
      if (row && row !== slot && !row.contains(root) && !row.querySelector('.control-gaia, .control-group-gaia, #survey-root')) {
        hideOffscreen(row);
      }
    });
    var groupRow = tradeLayoutRow(['工務店名', '工務店担当者']);
    if (groupRow && groupRow.parentNode && !slot.contains(groupRow) && !groupRow.contains(slot)) {
      groupRow.parentNode.insertBefore(slot, groupRow);
      return;
    }
    var nav = root.querySelector('.survey-sheet-nav');
    if (nav) root.insertBefore(slot, nav);
  }

  function placeFieldsBelowPaper() {
    placeStatusAboveNav();
    placeTradeGroupsAboveSite();
    placeCopyButton();
    placeSiteDetailsBelowName();
    hideNetDirect();
    if (screenRecord) updateTradeGroups(screenRecord);
    var layout = document.querySelector('#record-gaia .layout-gaia');
    var root = document.getElementById('survey-root');
    if (!layout || !root || !root.parentNode) return;
    if (root.getAttribute('data-rows-placed') === '1') return;
    var rows = Array.prototype.filter.call(layout.children, function (el) {
      return el.classList && el.classList.contains('row-gaia');
    });
    if (rows.length < 3) return;
    var statusRow = fieldShell(STATUS_FIELD);
    var keepRows = ['取引区分', 'BtoB', 'BtoC', '工務店名', '連絡者氏名', '現場名', '現場住所', '電話番号'].map(fieldShell);
    var tradeRows = [
      tradeLayoutRow(['工務店名', '工務店担当者']),
      tradeLayoutRow(['連絡者氏名', '連絡者住所']),
      tradeLayoutRow(['現場名'])
    ];
    var chunk = rows.slice(2, 18);
    var anchor = root;
    chunk.forEach(function (row) {
      if (!row || row.contains(root)) return;
      if (statusRow && (row === statusRow || statusRow.contains(row) || row.contains(statusRow))) return;
      if (keepRows.some(function (shell) {
        return shell && (row === shell || shell.contains(row) || row.contains(shell));
      })) return;
      if (tradeRows.some(function (tradeRow) {
        return tradeRow && (row === tradeRow || tradeRow.contains(row) || row.contains(tradeRow));
      })) return;
      if (row.classList.contains('survey-copy-row') || row.classList.contains('survey-trade-row') || row.classList.contains('survey-status-slot') || row.classList.contains('survey-site-row')) return;
      var rowLabels = row.querySelectorAll('.control-label-gaia, .control-label-text-gaia');
      if (Array.prototype.some.call(rowLabels, function (label) {
        var text = normalizedLabel(label);
        return text === 'NET/直接' || text === 'NET_直接';
      })) {
        hideOffscreen(row);
        return;
      }
      anchor.parentNode.insertBefore(row, anchor.nextSibling);
      anchor = row;
    });
    root.setAttribute('data-rows-placed', '1');
    parkNativeAttachments();
    placeStatusAboveNav();
    placeTradeGroupsAboveSite();
    placeCopyButton();
    placeSiteDetailsBelowName();
    hideNetDirect();
    if (screenRecord) updateTradeGroups(screenRecord);
    hideLabeledChrome();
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
        runPaperPrint(false);
      });
    }
    var printAllBtn = root.querySelector('.survey-print-all');
    if (printAllBtn) {
      printAllBtn.addEventListener('click', function () {
        runPaperPrint(true);
      });
    }
    var pastFloorBtn = root.querySelector('#js-create-floor-from-past');
    if (pastFloorBtn) pastFloorBtn.addEventListener('click', createFloorFromPast);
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

  var TRADE_BTOB_FIELDS = ['BtoB', '工務店名', '工務店担当者', '工務店住所', '工務店電話番号_0', 'FAX'];
  var TRADE_BTOC_FIELDS = ['BtoC', '連絡者氏名', '連絡者ふりがな', '連絡者住所', '連絡者電話番号'];

  function currentTradeType(record) {
    var type = fieldText(record, '取引区分');
    if (type === 'BtoB' || type === 'BtoC') return type;
    var radio = fieldControl('取引区分');
    var checked = radio && radio.querySelector('input[type="radio"]:checked');
    if (checked && String(checked.value).indexOf('BtoC') !== -1) return 'BtoC';
    return 'BtoB';
  }

  function tradeShell(code) {
    if (code === 'BtoB') return groupControl(['工務店名', '工務店担当者']) || tradeLayoutRow(['工務店名', '工務店担当者']);
    if (code === 'BtoC') return groupControl(['連絡者氏名', '連絡者住所']) || tradeLayoutRow(['連絡者氏名', '連絡者住所']);
    var el = null;
    try { el = kintone.app.record.getFieldElement(code); } catch (e) { return null; }
    if (!el) return null;
    return el.closest('.control-group-gaia') || el.closest('.row-gaia') || el.closest('.control-gaia') || el;
  }

  function updateTradeGroups(record) {
    var type = currentTradeType(record);
    var showB = type === 'BtoB';
    var showC = type === 'BtoC';
    if (!currentEditable) {
      if (!showB && type !== 'BtoC') {
        showB = TRADE_BTOB_FIELDS.some(function (code) { return code !== 'BtoB' && fieldText(record, code); });
      }
      if (!showC && type !== 'BtoB') {
        showC = TRADE_BTOC_FIELDS.some(function (code) { return code !== 'BtoC' && fieldText(record, code); });
      }
    }
    function apply(codes, on) {
      codes.forEach(function (code) {
        try { kintone.app.record.setFieldShown(code, true); } catch (e) {}
        var shell = code === 'BtoB' || code === 'BtoC' ? tradeShell(code) : null;
        if (!shell) return;
        shell.classList.toggle('survey-trade-hide', !on);
        var row = shell.closest('.survey-trade-row');
        if (row) row.classList.toggle('survey-trade-hide', !on);
      });
    }
    apply(TRADE_BTOB_FIELDS, showB);
    apply(TRADE_BTOC_FIELDS, showC);
  }

  function render(editable) {
    if (floorPopupHome) setMarkEditing(false);
    currentEditable = editable;
    hideNative();
    if (screenRecord) updateTradeGroups(screenRecord);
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
      setTimeout(hideLabeledChrome, 800);
      setTimeout(placeFieldsBelowPaper, 0);
      setTimeout(placeFieldsBelowPaper, 300);
      setTimeout(function () { if (screenRecord) updateTradeGroups(screenRecord); }, 0);
      setTimeout(function () { if (screenRecord) updateTradeGroups(screenRecord); }, 350);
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
  var printBatch = false;
  var printFloorSwap = null;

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

  function sheetPaper(name) {
    var sheet = document.querySelector('#survey-root .survey-sheet[data-sheet="' + name + '"]');
    var paper = sheet && sheet.firstElementChild;
    if (!sheet || !paper) return null;
    return { paper: paper, parent: sheet };
  }

  function preparePaperForPrint(paper) {
    if (paper.classList.contains('photo-sheet')) {
      paper.style.width = '100%';
      paper.style.maxWidth = 'none';
    } else {
      fitPrintPaper(paper);
    }
    fitSituationForPrint(paper);
  }

  function clearPaperPrintStyle(paper) {
    paper.style.zoom = '';
    paper.style.transform = '';
    paper.style.width = '';
    paper.style.maxWidth = '';
    paper.style.height = '';
    paper.classList.remove('is-page-fill');
    clearSituationPrintFit(paper);
  }

  function ensureFloorUrl(draft) {
    if (!draft) return Promise.resolve('');
    if (draft.fileKey && blobCache[draft.fileKey]) {
      draft.url = blobCache[draft.fileKey];
      return Promise.resolve(draft.url);
    }
    if (draft.url && draft.url.indexOf('blob:') === 0) return Promise.resolve(draft.url);
    if (!draft.fileKey) return Promise.resolve(draft.url || '');
    return downloadFile(draft.fileKey).then(function (blob) {
      var url = URL.createObjectURL(blob);
      blobCache[draft.fileKey] = url;
      draft.url = url;
      return url;
    });
  }

  function markImageScale(naturalW, naturalH) {
    var img = document.getElementById('paper-floor-img');
    var rect = img && img.getBoundingClientRect();
    if (!rect || rect.width < 2 || rect.height < 2 || !naturalW || !naturalH) return naturalW ? naturalW / 480 : 1;
    var shown = naturalW * Math.min(rect.width / naturalW, rect.height / naturalH);
    if (shown < 2) return naturalW / 480;
    return naturalW / shown;
  }

  function traceRoundRect(ctx, x, y, width, height, radius) {
    var rr = Math.max(0, Math.min(radius, width / 2, height / 2));
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + width, y, x + width, y + height, rr);
    ctx.arcTo(x + width, y + height, x, y + height, rr);
    ctx.arcTo(x, y + height, x, y, rr);
    ctx.arcTo(x, y, x + width, y, rr);
    ctx.closePath();
  }

  function drawAreaOnCanvas(ctx, mark, w, h, unit, metrics) {
    var hw = Math.abs(mark.hw) * w;
    var hh = Math.abs(mark.hh) * h;
    if (hw < 1 || hh < 1) return;
    ctx.save();
    ctx.translate(mark.cx * w, mark.cy * h);
    ctx.rotate(mark.rot || 0);
    var round = Math.min(8 * unit, hw * 0.22, hh * 0.22);
    ctx.save();
    traceRoundRect(ctx, -hw, -hh, hw * 2, hh * 2, round);
    ctx.clip();
    ctx.beginPath();
    var gap = Math.max(8 * unit, metrics.radius * 0.5 * unit);
    var span = (hw + hh) * 2;
    var offset;
    for (offset = -span; offset <= span; offset += gap) {
      ctx.moveTo(-hw, -hh + offset);
      ctx.lineTo(hw, -hh + offset + hw * 2);
    }
    ctx.lineWidth = Math.max(1, metrics.stroke * 0.35 * unit);
    ctx.strokeStyle = '#1a1a1a';
    ctx.stroke();
    ctx.restore();
    traceRoundRect(ctx, -hw, -hh, hw * 2, hh * 2, round);
    ctx.lineWidth = Math.max(1.5, metrics.stroke * 0.55 * unit);
    ctx.strokeStyle = '#1a1a1a';
    ctx.stroke();
    ctx.restore();
  }

  function drawStampOnCanvas(ctx, mark, w, h) {
    var spec = floorStampSpec(mark.stamp);
    if (!spec || typeof surveyPaintFloorStamp !== 'function') return;
    var hw = Math.abs(mark.hw) * w;
    var hh = Math.abs(mark.hh) * h;
    if (hw < 1 || hh < 1) return;
    ctx.save();
    ctx.translate(mark.cx * w, mark.cy * h);
    ctx.rotate(mark.rot || 0);
    ctx.scale((hw * 2) / spec.w, (hh * 2) / spec.h);
    surveyPaintFloorStamp(canvasStampPainter(ctx), spec.id, spec.w, spec.h);
    ctx.restore();
  }

  function drawMarksOnCanvas(ctx, w, h) {
    var unit = markImageScale(w, h);
    var metrics = markMetrics();
    var radius = metrics.radius * unit;
    var ring = metrics.ring * unit;
    var stroke = metrics.stroke * unit;
    var font = metrics.font * unit;
    var head = metrics.head * unit;
    var wing = metrics.wing * unit;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    floorMarks.forEach(function (mark) {
      if (mark.kind === 'number') {
        var cx = mark.x * w;
        var cy = mark.y * h;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.lineWidth = ring;
        ctx.strokeStyle = '#1a1a1a';
        ctx.stroke();
        ctx.fillStyle = '#1a1a1a';
        ctx.font = (mark.n >= 10 ? font * 0.82 : font) + 'px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(mark.n), cx, cy);
        return;
      }
      if (mark.kind === 'area') {
        drawAreaOnCanvas(ctx, mark, w, h, unit, metrics);
        return;
      }
      if (mark.kind === 'stamp') {
        drawStampOnCanvas(ctx, mark, w, h);
        return;
      }
      if (mark.kind !== 'arrow') return;
      var parts = arrowGeometry(mark.x1 * w, mark.y1 * h, mark.x2 * w, mark.y2 * h, head, wing);
      ctx.beginPath();
      ctx.moveTo(parts.x1, parts.y1);
      ctx.lineTo(parts.x2, parts.y2);
      ctx.lineWidth = stroke;
      ctx.strokeStyle = '#1a1a1a';
      ctx.stroke();
      var pts = String(parts.head).split(' ');
      ctx.beginPath();
      pts.forEach(function (pair, index) {
        var xy = pair.split(',');
        var x = Number(xy[0]);
        var y = Number(xy[1]);
        if (index === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.fillStyle = '#1a1a1a';
      ctx.fill();
    });
    ctx.restore();
  }

  function renderAnnotatedBlob(source) {
    return ensureFloorUrl(source).then(function (url) {
      if (!url) return null;
      return new Promise(function (resolve, reject) {
        var img = new Image();
        img.onload = function () {
          var width = img.naturalWidth || img.width;
          var height = img.naturalHeight || img.height;
          if (!width || !height) {
            reject(new Error('元図のサイズを取得できませんでした。'));
            return;
          }
          try {
            var canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            var ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, width, height);
            if (floorMarks.length) drawMarksOnCanvas(ctx, width, height);
            canvas.toBlob(function (blob) {
              if (!blob) {
                reject(new Error('追記済み間取図を作れませんでした。'));
                return;
              }
              resolve(blob);
            }, 'image/png');
          } catch (err) {
            reject(err);
          }
        };
        img.onerror = function () {
          reject(new Error('元図の読み込みに失敗しました。'));
        };
        img.src = url;
      });
    });
  }

  function adoptLegacySource() {
    var source = sourceFloor();
    if (!source || !source.fileKey) return;
    if (floorDraft.plain && floorDraft.plain.fileKey === source.fileKey) return;
    floorDraft.plain = {
      fileKey: source.fileKey,
      url: source.url || blobCache[source.fileKey] || '',
      file: null,
      code: PLAIN_FLOOR_FIELD
    };
  }

  function bakeAnnotatedFloor(record) {
    adoptLegacySource();
    if (!floorMarks.length) {
      floorDraft.marked = null;
      floorDraft.clearMarked = !!(floorMarkMeta && floorMarkMeta.annotatedKey);
      floorMarkMeta = { v: 1, sourceKey: (floorDraft.plain && floorDraft.plain.fileKey) || '', annotatedKey: '', size: markSizeLevel() };
      return Promise.resolve();
    }
    var source = sourceFloor();
    if (!source || (!source.fileKey && !source.url)) return Promise.resolve();
    return renderAnnotatedBlob(source).then(function (blob) {
      if (!blob) return;
      var file = new File([blob], '追記済み間取図.png', { type: 'image/png' });
      return uploadFile(file).then(function (fileKey) {
        var objectUrl = URL.createObjectURL(blob);
        blobCache[fileKey] = objectUrl;
        floorDraft.clearMarked = false;
        floorDraft.marked = {
          fileKey: fileKey,
          url: objectUrl,
          file: null,
          code: floorFieldCode(record)
        };
        floorMarkMeta = {
          v: 2,
          sourceKey: (floorDraft.plain && floorDraft.plain.fileKey) || '',
          annotatedKey: fileKey,
          size: markSizeLevel()
        };
      });
    }).catch(function (err) {
      err.floorAnnotated = true;
      throw err;
    });
  }

  function floorUploadPending() {
    var source = sourceFloor();
    return !!(source && source.url && !source.fileKey);
  }

  function writeFloorFiles(event) {
    [PLAIN_FLOOR_FIELD, floorFieldCode(event.record)].forEach(function (code) {
      if (!event.record[code]) return;
      try { kintone.app.record.setFieldShown(code, true); } catch (e) {}
    });
    if (event.record[MARK_FIELD]) {
      try { kintone.app.record.setFieldShown(MARK_FIELD, true); } catch (e) {}
      event.record[MARK_FIELD].value = floorMarks.length ? JSON.stringify({
        v: 2,
        sourceKey: (floorDraft.plain && floorDraft.plain.fileKey) || '',
        annotatedKey: (floorDraft.marked && floorDraft.marked.fileKey) || '',
        size: markSizeLevel(),
        marks: floorMarks
      }) : '';
    }
  }

  function preparePrintFloor() {
    if (!floorMarks.length || (!currentEditable && annotatedFloor())) return Promise.resolve();
    var source = sourceFloor();
    if (!source) return Promise.resolve();
    return renderAnnotatedBlob(source).then(function (blob) {
      var img = document.getElementById('paper-floor-img');
      if (!img || !blob) return;
      printFloorSwap = { src: img.getAttribute('src') || '' };
      var box = document.getElementById('paper-floorplan');
      if (box) box.classList.add('is-annotated');
      var layer = box && box.querySelector('.floor-mark-layer');
      if (layer) layer.hidden = true;
      img.alt = '追記済み間取図';
      var url = URL.createObjectURL(blob);
      return new Promise(function (resolve) {
        img.addEventListener('load', function () { resolve(); }, { once: true });
        img.addEventListener('error', function () { resolve(); }, { once: true });
        img.src = url;
      });
    });
  }

  function isAppleTouch() {
    return navigator.maxTouchPoints > 1 && /iPhone|iPad|Macintosh/.test(navigator.userAgent || '');
  }

  var iosViewportSaved = null;
  function setIosPrintViewport(on) {
    var meta = document.querySelector('meta[name="viewport"]');
    if (!meta) return;
    if (on) {
      if (iosViewportSaved == null) iosViewportSaved = meta.getAttribute('content') || '';
      meta.setAttribute('content', 'width=794, initial-scale=1, maximum-scale=1');
      return;
    }
    if (iosViewportSaved == null) return;
    meta.setAttribute('content', iosViewportSaved);
    iosViewportSaved = null;
  }

  function jpegBytesNow(canvas) {
    var held = canvas.parentNode;
    if (!held) {
      canvas.setAttribute('style', 'position:fixed;left:0;top:0;opacity:1;z-index:2147483647;pointer-events:none;');
      document.body.appendChild(canvas);
    }
    var url;
    try {
      url = canvas.toDataURL('image/jpeg', 0.92);
    } finally {
      if (!held) canvas.remove();
    }
    var comma = url.indexOf(',');
    var b64 = comma >= 0 ? url.slice(comma + 1) : '';
    if (!b64) throw new Error('jpeg');
    var bin = atob(b64);
    var bytes = new Uint8Array(bin.length);
    var i;
    for (i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i) & 255;
    return bytes;
  }

  function pdfFromJpegs(pages) {
    var enc = new TextEncoder();
    var pageW = 595.28;
    var pageH = 841.89;
    var next = 3;
    var kids = [];
    var records = [];
    function add(id, chunks) {
      records.push({ id: id, chunks: chunks });
    }
    pages.forEach(function (page, i) {
      var pageId = next++;
      var contentId = next++;
      var imageId = next++;
      kids.push(pageId + ' 0 R');
      var content = 'q ' + pageW.toFixed(2) + ' 0 0 ' + pageH.toFixed(2) + ' 0 0 cm /Im' + i + ' Do Q\n';
      add(contentId, [enc.encode(content)]);
      add(imageId, [
        enc.encode('<</Type /XObject /Subtype /Image /Width ' + page.w + ' /Height ' + page.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + page.bytes.length + '>>\nstream\n'),
        page.bytes,
        enc.encode('\nendstream\n')
      ]);
      add(pageId, [enc.encode('<</Type /Page /Parent 2 0 R /MediaBox [0 0 ' + pageW.toFixed(2) + ' ' + pageH.toFixed(2) + '] /Contents ' + contentId + ' 0 R /Resources <</XObject <</Im' + i + ' ' + imageId + ' 0 R>>>>>>\n')]);
    });
    add(1, [enc.encode('<</Type /Catalog /Pages 2 0 R>>\n')]);
    add(2, [enc.encode('<</Type /Pages /Count ' + pages.length + ' /Kids [' + kids.join(' ') + ']>>\n')]);
    records.sort(function (a, b) { return a.id - b.id; });
    var blobs = [enc.encode('%PDF-1.3\n%\xFF\xFF\xFF\xFF\n')];
    var cursor = blobs[0].length;
    var xrefPos = [];
    records.forEach(function (item) {
      xrefPos[item.id] = cursor;
      var head = enc.encode(item.id + ' 0 obj\n');
      var tail = enc.encode('endobj\n');
      blobs.push(head);
      cursor += head.length;
      item.chunks.forEach(function (chunk) {
        blobs.push(chunk);
        cursor += chunk.length;
      });
      blobs.push(tail);
      cursor += tail.length;
    });
    var xrefAt = cursor;
    var xref = 'xref\n0 ' + (records.length + 1) + '\n0000000000 65535 f \n';
    var id;
    for (id = 1; id <= records.length; id++) {
      var off = String(xrefPos[id]);
      xref += ('0000000000' + off).slice(-10) + ' 00000 n \n';
    }
    xref += 'trailer\n<</Size ' + (records.length + 1) + ' /Root 1 0 R>>\nstartxref\n' + xrefAt + '\n%%EOF';
    blobs.push(enc.encode(xref));
    var total = 0;
    blobs.forEach(function (chunk) { total += chunk.length; });
    var out = new Uint8Array(total);
    var pos = 0;
    blobs.forEach(function (chunk) {
      out.set(chunk, pos);
      pos += chunk.length;
    });
    return new Blob([out], { type: 'application/pdf' });
  }

  function waitFrames(count) {
    return new Promise(function (resolve) {
      function step(left) {
        if (left <= 0) {
          setTimeout(resolve, 60);
          return;
        }
        requestAnimationFrame(function () { step(left - 1); });
      }
      step(count);
    });
  }

  function fillCloneFields(root) {
    if (!root || !root.querySelectorAll) return;
    var doc = root.ownerDocument || document;
    root.querySelectorAll('textarea, input, select').forEach(function (el) {
      var type = (el.type || '').toLowerCase();
      if (type === 'radio' || type === 'checkbox' || type === 'file' || type === 'date' || type === 'hidden') return;
      var text = '';
      if (el.tagName === 'SELECT') {
        var opt = el.options && el.selectedIndex >= 0 ? el.options[el.selectedIndex] : null;
        text = opt ? (opt.textContent || '') : '';
      } else {
        text = el.value || el.getAttribute('value') || el.textContent || '';
      }
      var span = doc.createElement(el.tagName === 'TEXTAREA' ? 'div' : 'span');
      span.textContent = text;
      span.setAttribute('style', (el.tagName === 'TEXTAREA'
        ? 'display:block;width:100%;min-height:1.2em;'
        : 'display:inline;') + 'white-space:pre-wrap;color:#111;font:inherit;');
      if (el.parentNode) el.parentNode.replaceChild(span, el);
    });
  }

  function canvasLooksBlank(canvas) {
    try {
      var ctx = canvas.getContext('2d');
      var w = Math.min(canvas.width, 480);
      var h = Math.min(canvas.height, 120);
      if (!w || !h) return true;
      var data = ctx.getImageData(0, 0, w, h).data;
      var i;
      for (i = 0; i < data.length; i += 16) {
        if (data[i] < 245 || data[i + 1] < 245 || data[i + 2] < 245) return false;
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  function ensureCaptureFrameStyle() {
    if (document.getElementById('survey-h2c-frame')) return;
    var style = document.createElement('style');
    style.id = 'survey-h2c-frame';
    style.textContent = 'iframe.html2canvas-container{visibility:visible!important;opacity:1!important;position:fixed!important;left:0!important;top:0!important;z-index:2147483647!important;pointer-events:none!important;background:#fff!important;}';
    (document.head || document.documentElement).appendChild(style);
  }

  function revealCaptureFrame(doc) {
    var frame = doc.defaultView && doc.defaultView.frameElement;
    if (!frame) return null;
    frame.style.setProperty('visibility', 'visible', 'important');
    frame.style.setProperty('opacity', '1', 'important');
    frame.style.setProperty('position', 'fixed', 'important');
    frame.style.setProperty('left', '0px', 'important');
    frame.style.setProperty('top', '0px', 'important');
    frame.style.setProperty('z-index', '2147483647', 'important');
    frame.style.setProperty('pointer-events', 'none', 'important');
    frame.style.setProperty('background', '#fff', 'important');
    if (doc.body) void doc.body.offsetHeight;
    return doc.defaultView;
  }

  function captureNode(node) {
    if (typeof html2canvas !== 'function') return Promise.reject(new Error('html2canvas'));
    ensureCaptureFrameStyle();
    var width = Math.round(node.offsetWidth || node.scrollWidth || 794);
    var height = Math.round(node.offsetHeight || node.scrollHeight || 1123);
    return html2canvas(node, {
      scale: 1,
      backgroundColor: '#ffffff',
      useCORS: true,
      logging: false,
      windowWidth: Math.max(width, window.innerWidth || width),
      windowHeight: Math.max(height, window.innerHeight || height),
      onclone: function (doc, cloned) {
        fillCloneFields(cloned || doc.body);
        var frameWindow = revealCaptureFrame(doc);
        return waitFrames(2).then(function () {
          if (frameWindow) return new Promise(function (resolve) {
            frameWindow.requestAnimationFrame(function () { frameWindow.requestAnimationFrame(resolve); });
          });
        });
      }
    });
  }

  function paintColor(color) {
    if (!color || color === 'transparent' || color === 'rgba(0, 0, 0, 0)') return '';
    return color;
  }

  function skipPaint(el) {
    if (!el || el.nodeType !== 1) return true;
    if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE') return true;
    if (el.hasAttribute('hidden')) return true;
    if (el.classList && (el.classList.contains('survey-no-print') || el.classList.contains('survey-phrase-ui') || el.classList.contains('insert-chip'))) return true;
    var style = window.getComputedStyle(el);
    return style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0;
  }

  function contentBox(el, style) {
    var rect = el.getBoundingClientRect();
    var left = rect.left + (parseFloat(style.borderLeftWidth) || 0) + (parseFloat(style.paddingLeft) || 0);
    var top = rect.top + (parseFloat(style.borderTopWidth) || 0) + (parseFloat(style.paddingTop) || 0);
    var right = rect.right - (parseFloat(style.borderRightWidth) || 0) - (parseFloat(style.paddingRight) || 0);
    var bottom = rect.bottom - (parseFloat(style.borderBottomWidth) || 0) - (parseFloat(style.paddingBottom) || 0);
    return { left: left, top: top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
  }

  function canvasFont(style, scale) {
    var size = (parseFloat(style.fontSize) || 13) * scale;
    return [style.fontStyle || 'normal', style.fontWeight || '400', size + 'px', style.fontFamily || 'serif'].join(' ');
  }

  function textWidthOf(ctx, text, letter) {
    if (!letter) return ctx.measureText(text).width;
    var width = 0;
    var i;
    for (i = 0; i < text.length; i++) width += ctx.measureText(text.charAt(i)).width + letter;
    return width - letter;
  }

  function fillSpaced(ctx, text, x, y, letter) {
    if (!letter) {
      ctx.fillText(text, x, y);
      return;
    }
    var cursor = x;
    var i;
    for (i = 0; i < text.length; i++) {
      var ch = text.charAt(i);
      ctx.fillText(ch, cursor, y);
      cursor += ctx.measureText(ch).width + letter;
    }
  }

  function drawBorders(ctx, rect, style, origin, scale) {
    var sides = [
      { w: parseFloat(style.borderTopWidth) || 0, c: style.borderTopColor, s: style.borderTopStyle, edge: 'top' },
      { w: parseFloat(style.borderRightWidth) || 0, c: style.borderRightColor, s: style.borderRightStyle, edge: 'right' },
      { w: parseFloat(style.borderBottomWidth) || 0, c: style.borderBottomColor, s: style.borderBottomStyle, edge: 'bottom' },
      { w: parseFloat(style.borderLeftWidth) || 0, c: style.borderLeftColor, s: style.borderLeftStyle, edge: 'left' }
    ];
    sides.forEach(function (side) {
      if (!(side.w > 0) || side.s === 'none' || side.s === 'hidden' || !paintColor(side.c)) return;
      ctx.save();
      ctx.strokeStyle = side.c;
      ctx.lineWidth = Math.max(1, side.w * scale);
      ctx.setLineDash(side.s === 'dotted' ? [scale, scale * 2] : side.s === 'dashed' ? [scale * 4, scale * 3] : []);
      ctx.beginPath();
      var x = (rect.left - origin.x) * scale;
      var y = (rect.top - origin.y) * scale;
      var rw = rect.width * scale;
      var rh = rect.height * scale;
      if (side.edge === 'top') {
        ctx.moveTo(x, y + ctx.lineWidth / 2);
        ctx.lineTo(x + rw, y + ctx.lineWidth / 2);
      } else if (side.edge === 'bottom') {
        ctx.moveTo(x, y + rh - ctx.lineWidth / 2);
        ctx.lineTo(x + rw, y + rh - ctx.lineWidth / 2);
      } else if (side.edge === 'left') {
        ctx.moveTo(x + ctx.lineWidth / 2, y);
        ctx.lineTo(x + ctx.lineWidth / 2, y + rh);
      } else {
        ctx.moveTo(x + rw - ctx.lineWidth / 2, y);
        ctx.lineTo(x + rw - ctx.lineWidth / 2, y + rh);
      }
      ctx.stroke();
      ctx.restore();
    });
  }

  function drawFittedImage(ctx, img, rect, origin, scale) {
    var nw = img.naturalWidth;
    var nh = img.naturalHeight;
    if (!nw || !nh) return;
    var fit = Math.min(rect.width / nw, rect.height / nh);
    var w = nw * fit;
    var h = nh * fit;
    var x = rect.left + (rect.width - w) / 2;
    var y = rect.top + (rect.height - h) / 2;
    ctx.save();
    ctx.beginPath();
    ctx.rect((rect.left - origin.x) * scale, (rect.top - origin.y) * scale, rect.width * scale, rect.height * scale);
    ctx.clip();
    ctx.drawImage(img, (x - origin.x) * scale, (y - origin.y) * scale, w * scale, h * scale);
    ctx.restore();
  }

  function imageIsSafe(img) {
    if (!img || img.tagName !== 'IMG' || !img.complete || !img.naturalWidth) return false;
    try {
      var probe = document.createElement('canvas');
      probe.width = 1;
      probe.height = 1;
      var pctx = probe.getContext('2d');
      pctx.drawImage(img, 0, 0, 1, 1);
      pctx.getImageData(0, 0, 1, 1);
      return true;
    } catch (e) {
      return false;
    }
  }

  function drawTextNode(ctx, node, origin, scale) {
    var raw = node.nodeValue || '';
    if (!raw.replace(/\s/g, '')) return;
    var parent = node.parentElement;
    if (!parent || skipPaint(parent)) return;
    var style = window.getComputedStyle(parent);
    ctx.save();
    ctx.font = canvasFont(style, scale);
    ctx.fillStyle = paintColor(style.color) || '#111111';
    ctx.textBaseline = 'top';
    var range = document.createRange();
    range.selectNodeContents(node);
    var rects = range.getClientRects();
    if (rects.length > 1) {
      var i;
      for (i = 0; i < raw.length; i++) {
        var ch = raw.charAt(i);
        if (!ch.replace(/\s/g, '')) continue;
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        var glyph = range.getBoundingClientRect();
        if (!glyph.width && !glyph.height) continue;
        ctx.fillText(ch, (glyph.left - origin.x) * scale, (glyph.top - origin.y) * scale);
      }
    } else if (rects.length === 1) {
      var letter = style.letterSpacing === 'normal' ? 0 : (parseFloat(style.letterSpacing) || 0) * scale;
      fillSpaced(ctx, raw.replace(/\s+/g, ' ').trim(), (rects[0].left - origin.x) * scale, (rects[0].top - origin.y) * scale, letter);
    }
    ctx.restore();
  }

  function drawControlText(ctx, el, origin, scale) {
    var type = (el.type || '').toLowerCase();
    if (type === 'radio' || type === 'checkbox' || type === 'file' || type === 'date' || type === 'hidden') return;
    var text = '';
    if (el.tagName === 'SELECT') {
      var opt = el.options && el.selectedIndex >= 0 ? el.options[el.selectedIndex] : null;
      text = opt ? (opt.textContent || '') : '';
    } else {
      text = el.value || '';
    }
    if (!text) return;
    var style = window.getComputedStyle(el);
    var box = contentBox(el, style);
    if (box.width < 1 || box.height < 1) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect((box.left - origin.x) * scale, (box.top - origin.y) * scale, box.width * scale, box.height * scale);
    ctx.clip();
    ctx.font = canvasFont(style, scale);
    ctx.fillStyle = paintColor(style.color) || '#111111';
    ctx.textBaseline = 'top';
    var letter = style.letterSpacing === 'normal' ? 0 : (parseFloat(style.letterSpacing) || 0) * scale;
    var fontSize = parseFloat(style.fontSize) || 16;
    var lineHeight = parseFloat(style.lineHeight);
    if (!lineHeight) lineHeight = fontSize * 1.4;
    lineHeight *= scale;
    var y = (box.top - origin.y) * scale;
    if (el.tagName === 'INPUT') y += Math.max(0, (box.height * scale - fontSize * scale) / 2);
    var maxW = box.width * scale;
    var x = (box.left - origin.x) * scale;
    String(text).split('\n').forEach(function (line) {
      var chunk = '';
      var i;
      for (i = 0; i < line.length; i++) {
        var next = chunk + line.charAt(i);
        if (chunk && textWidthOf(ctx, next, letter) > maxW) {
          fillSpaced(ctx, chunk, x, y, letter);
          y += lineHeight;
          chunk = line.charAt(i);
        } else {
          chunk = next;
        }
      }
      fillSpaced(ctx, chunk, x, y, letter);
      y += lineHeight;
    });
    ctx.restore();
  }

  function drawPainted(ctx, el, origin, scale, svgMap) {
    if (skipPaint(el)) return;
    var style = window.getComputedStyle(el);
    var rect = el.getBoundingClientRect();
    if (rect.width < 0.5 && rect.height < 0.5) return;
    var bg = paintColor(style.backgroundColor);
    if (bg) {
      ctx.fillStyle = bg;
      ctx.fillRect((rect.left - origin.x) * scale, (rect.top - origin.y) * scale, rect.width * scale, rect.height * scale);
    }
    if (el.tagName === 'IMG' && imageIsSafe(el)) drawFittedImage(ctx, el, rect, origin, scale);
    if (el.tagName === 'svg' && svgMap[el.__paintId]) {
      try {
        ctx.drawImage(svgMap[el.__paintId], (rect.left - origin.x) * scale, (rect.top - origin.y) * scale, rect.width * scale, rect.height * scale);
      } catch (e) { /* 記号が描けない場合も本文は残す */ }
      drawBorders(ctx, rect, style, origin, scale);
      return;
    }
    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') {
      drawControlText(ctx, el, origin, scale);
      drawBorders(ctx, rect, style, origin, scale);
      return;
    }
    var kids = el.childNodes;
    var i;
    for (i = 0; i < kids.length; i++) {
      if (kids[i].nodeType === 3) drawTextNode(ctx, kids[i], origin, scale);
      else if (kids[i].nodeType === 1) drawPainted(ctx, kids[i], origin, scale, svgMap);
    }
    drawBorders(ctx, rect, style, origin, scale);
  }

  function svgToImage(svg) {
    var rect = svg.getBoundingClientRect();
    var w = Math.max(1, Math.round(rect.width));
    var h = Math.max(1, Math.round(rect.height));
    if (w < 2 || h < 2) return Promise.resolve(null);
    var clone = svg.cloneNode(true);
    clone.setAttribute('width', String(w));
    clone.setAttribute('height', String(h));
    var xml = new XMLSerializer().serializeToString(clone);
    var url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
    return new Promise(function (resolve) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { resolve(null); };
      img.src = url;
    });
  }

  function paintLive(root) {
    var rect = root.getBoundingClientRect();
    var width = Math.max(1, Math.round(rect.width || root.offsetWidth || 794));
    var height = Math.max(1, Math.round(rect.height || root.offsetHeight || 1123));
    var scale = width * height * 4 > 8000000 ? 1 : 2;
    var canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    var origin = { x: rect.left, y: rect.top };
    var svgs = root.querySelectorAll('svg');
    var svgMap = {};
    var jobs = [];
    var n;
    for (n = 0; n < svgs.length; n++) {
      (function (svg, id) {
        svg.__paintId = id;
        jobs.push(svgToImage(svg).then(function (img) {
          if (img) svgMap[id] = img;
        }));
      })(svgs[n], 's' + n);
    }
    return Promise.all(jobs).then(function () {
      canvas.setAttribute('style', 'position:fixed;left:0;top:0;opacity:1;z-index:2147483647;pointer-events:none;');
      document.body.appendChild(canvas);
      try {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, canvas.width, canvas.height);
        ctx.clip();
        drawPainted(ctx, root, origin, scale, svgMap);
        ctx.restore();
        return sliceToA4(canvas).map(function (page) {
          return { bytes: jpegBytesNow(page), w: page.width, h: page.height };
        });
      } finally {
        canvas.remove();
      }
    });
  }

  function capturePaper(paper) {
    return paintLive(paper);
  }

  function sliceToA4(canvas) {
    var pageH = Math.round(canvas.width * 297 / 210);
    if (Math.abs(canvas.height - pageH) <= 4) return [canvas];
    if (canvas.height < pageH) {
      var fitted = document.createElement('canvas');
      fitted.width = canvas.width;
      fitted.height = pageH;
      var ctx = fitted.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, fitted.width, fitted.height);
      ctx.drawImage(canvas, 0, 0);
      return [fitted];
    }
    var pages = [];
    var y = 0;
    while (y < canvas.height) {
      var h = Math.min(pageH, canvas.height - y);
      var piece = document.createElement('canvas');
      piece.width = canvas.width;
      piece.height = pageH;
      var pctx = piece.getContext('2d');
      pctx.fillStyle = '#ffffff';
      pctx.fillRect(0, 0, piece.width, piece.height);
      pctx.drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
      pages.push(piece);
      y += pageH;
    }
    return pages;
  }

  function openMadePdf(blob, filename) {
    var file = new File([blob], filename, { type: 'application/pdf' });
    function share() {
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        return navigator.share({ files: [file], title: filename });
      }
      window.open(URL.createObjectURL(blob), '_blank');
      return Promise.resolve();
    }
    return share().catch(function (err) {
      if (err && err.name === 'AbortError') return;
      return new Promise(function (resolve) {
        var bar = document.createElement('div');
        bar.setAttribute('style', 'position:fixed;left:0;right:0;bottom:0;z-index:2147483647;background:#2c3e50;color:#fff;padding:16px;display:flex;gap:12px;justify-content:center;align-items:center;font-size:16px;');
        var open = document.createElement('button');
        open.type = 'button';
        open.textContent = 'PDFを開く';
        open.style.cssText = 'height:44px;padding:0 16px;border:0;background:#fff;color:#2c3e50;font-size:16px;';
        var close = document.createElement('button');
        close.type = 'button';
        close.textContent = '閉じる';
        close.style.cssText = open.style.cssText;
        open.addEventListener('click', function () {
          share().finally(function () {
            bar.remove();
            resolve();
          });
        });
        close.addEventListener('click', function () {
          bar.remove();
          resolve();
        });
        bar.appendChild(open);
        bar.appendChild(close);
        document.body.appendChild(bar);
      });
    });
  }

  function exportIosPdf() {
    mountPrint();
    if (!printState) return Promise.resolve();
    var scrollX = window.pageXOffset || 0;
    var scrollY = window.pageYOffset || 0;
    window.scrollTo(0, 0);
    document.body.classList.add('survey-pdf-capture');
    var mount = printState.mount;
    mount.style.position = 'absolute';
    mount.style.left = '0';
    mount.style.top = '0';
    mount.style.width = '794px';
    mount.style.height = 'auto';
    mount.style.margin = '0';
    mount.style.overflow = 'visible';
    mount.style.transform = 'none';
    mount.style.background = '#fff';
    mount.style.zIndex = '2147483646';
    var nodes = [];
    if (printBatch) {
      mount.querySelectorAll('.survey-print-page').forEach(function (host) {
        if (host.firstElementChild) nodes.push(host.firstElementChild);
      });
    } else if (printState.items[0]) {
      nodes.push(printState.items[0].paper);
    }
    nodes.forEach(function (paper) {
      paper.style.position = 'relative';
      paper.style.left = '0';
      paper.style.top = '0';
      paper.style.width = '794px';
      paper.style.maxWidth = '794px';
      paper.style.boxSizing = 'border-box';
      paper.style.background = '#fff';
      if (paper.classList.contains('photo-sheet')) {
        paper.style.height = 'auto';
        paper.style.maxHeight = 'none';
      } else {
        paper.style.height = '1123px';
        paper.style.maxHeight = '1123px';
        paper.style.overflow = 'hidden';
        paper.classList.add('is-page-fill');
      }
      fitSituationForPrint(paper);
    });
    placeFloorMarks();
    function finishScroll() {
      window.scrollTo(scrollX, scrollY);
    }
    return waitFrames(2).then(function () {
      placeFloorMarks();
      var chain = Promise.resolve([]);
      nodes.forEach(function (paper) {
        chain = chain.then(function (list) {
          return capturePaper(paper).then(function (shots) {
            shots.forEach(function (shot) { list.push(shot); });
            return list;
          });
        });
      });
      return chain;
    }).then(function (pages) {
      if (!pages.length) throw new Error('empty');
      var blob = pdfFromJpegs(pages);
      document.body.classList.remove('survey-pdf-capture');
      finishScroll();
      restorePrint();
      return openMadePdf(blob, '現地調査報告書.pdf');
    }).catch(function (err) {
      console.error(err);
      document.body.classList.remove('survey-pdf-capture');
      finishScroll();
      restorePrint();
      alert('PDFの作成に失敗しました。もう一度お試しください。');
    });
  }

  function runPaperPrint(batch) {
    if (floorMarkEditing) setMarkEditing(false);
    printBatch = batch;
    if (isAppleTouch()) {
      var active = document.querySelector('#survey-root .survey-sheet.is-active');
      var sheet = active ? active.getAttribute('data-sheet') : 'survey';
      var filename = '現地調査報告書.pdf';
      if (!batch && sheet === 'photo') filename = '現地状況写真.pdf';
      if (!batch && sheet === 'work') filename = '施工報告書.pdf';
      if (typeof surveyBuildIosPdf !== 'function') {
        alert('PDFの作成に失敗しました。もう一度お試しください。');
        return;
      }
      surveyBuildIosPdf({
        batch: !!batch,
        sheet: sheet,
        marks: floorMarks,
        markSize: markSizeLevel()
      }).then(function (blob) {
        return openMadePdf(blob, filename);
      }).catch(function (err) {
        console.error(err);
        alert('PDFの作成に失敗しました。もう一度お試しください。');
      });
      return;
    }
    preparePrintFloor().then(function () {
      mountPrint();
      window.print();
    }).catch(function (err) {
      console.error(err);
      alert('追記済み間取図を作れなかったため、印刷を中止しました。');
    });
  }

  function mountPrint() {
    if (printState) return;
    var batch = printBatch;
    var items = [];
    if (batch) {
      ['survey', 'photo'].forEach(function (name) {
        var item = sheetPaper(name);
        if (item) items.push(item);
      });
    } else {
      var active = document.querySelector('#survey-root .survey-sheet.is-active');
      var activePaper = active && active.firstElementChild;
      if (active && activePaper) items.push({ paper: activePaper, parent: active });
    }
    if (!items.length) return;
    var single = !batch && !items[0].paper.classList.contains('photo-sheet');
    var mount = document.createElement('div');
    mount.className = 'survey-print-mount' + (single ? ' is-single' : '') + (batch ? ' is-batch' : '');
    document.body.appendChild(mount);
    items.forEach(function (item) {
      var host = mount;
      if (batch) {
        host = document.createElement('div');
        host.className = 'survey-print-page';
        mount.appendChild(host);
      }
      host.appendChild(item.paper);
      preparePaperForPrint(item.paper);
    });
    document.body.classList.add('survey-printing');
    placeFloorMarks();
    items.forEach(function (item) { fitSituationForPrint(item.paper); });
    setTimeout(function () {
      placeFloorMarks();
      items.forEach(function (item) { fitSituationForPrint(item.paper); });
    }, 0);
    printState = { mount: mount, items: items };
  }

  function restorePrint() {
    setIosPrintViewport(false);
    document.body.classList.remove('survey-printing');
    printBatch = false;
    var swapped = printFloorSwap;
    printFloorSwap = null;
    if (swapped) {
      var floorImg = document.getElementById('paper-floor-img');
      if (floorImg && swapped.src) {
        floorImg.alt = '間取図';
        floorImg.src = swapped.src;
      }
    }
    if (!printState) {
      placeFloorMarks();
      return;
    }
    var state = printState;
    state.items.forEach(function (item) {
      clearPaperPrintStyle(item.paper);
      item.parent.appendChild(item.paper);
    });
    state.mount.remove();
    printState = null;
    placeFloorMarks();
  }

  if (!window.__surveyPrintBound) {
    window.__surveyPrintBound = true;
    window.addEventListener('beforeprint', function () {
      if (floorMarkEditing) setMarkEditing(false);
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

  function normalizePhone(value) {
    return String(value || '')
      .replace(/-/g, '')
      .replace(/\s/g, '')
      .replace(/[０-９]/g, function (s) { return String.fromCharCode(s.charCodeAt(0) - 0xfee0); })
      .trim();
  }

  function escapeQuery(value) {
    return String(value || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  }

  function hasSurveyContact(record) {
    return !!(fieldText(record, '顧客名').trim() || fieldText(record, '顧客住所').trim() || fieldText(record, '電話番号').trim());
  }

  function prepareSurveyAction(event) {
    pendingSurveyAction = null;
    openEstimateAfterSave = false;
    var record = event.record;
    if (fieldText(record, KIND_FIELD) === '文例') return;
    var next = fieldText(record, STATUS_FIELD);
    if (next !== STATUS_ESTIMATE && next !== STATUS_DONE) return;
    var needsCustomer = !fieldText(record, '顧客ID');
    var needsContact = !fieldText(record, CONTACT_RECORD_FIELD);
    var needsEstimate = next === STATUS_ESTIMATE && !fieldText(record, ESTIMATE_RECORD_FIELD);
    var changedToEstimate = next === STATUS_ESTIMATE && originalSurveyStatus !== STATUS_ESTIMATE;
    if (!needsCustomer && !needsContact && !needsEstimate) {
      if (changedToEstimate) {
        pendingSurveyAction = 'open-estimate';
        openEstimateAfterSave = true;
      }
      return;
    }
    if (!hasSurveyContact(record)) {
      closeEstimatePopup();
      event.error = '見積りアプリへ／現地調査終了にするには、氏名・住所・電話番号のいずれかを入力してください。';
      return;
    }
    pendingSurveyAction = next;
    openEstimateAfterSave = changedToEstimate || needsEstimate;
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
    var clearMarked = !!floorDraft.clearMarked;
    var wantPhotos = (photoSlots || []).some(function (slot) { return slot && slot.fileKey; });
    if (!recordId || (!marked && !plain && !wantPhotos && !clearMarked)) return Promise.resolve();
    return apiRecord('GET', '/k/v1/record', { app: kintone.app.getId(), id: recordId }).then(function (res) {
      var current = (res && res.record) || {};
      var patch = {};
      function savedKey(field) {
        var files = field && Array.isArray(field.value) ? field.value : [];
        return files[0] && files[0].fileKey ? files[0].fileKey : '';
      }
      var markedCode = (marked && marked.code) || floorFieldCode(current);
      if (marked) {
        if (savedKey(current[markedCode]) !== marked.fileKey) patch[markedCode] = { value: [{ fileKey: marked.fileKey }] };
      } else if (clearMarked && savedKey(current[markedCode])) {
        patch[markedCode] = { value: [] };
      }
      if (plain && savedKey(current[PLAIN_FLOOR_FIELD]) !== plain.fileKey) {
        patch[PLAIN_FLOOR_FIELD] = { value: [{ fileKey: plain.fileKey }] };
      }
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

  function findCustomerId(record) {
    var name = fieldText(record, '顧客名').trim();
    if (!name) return Promise.resolve('');
    return apiRecord('GET', '/k/v1/records', {
      app: CUSTOMER_APP_ID,
      query: '顧客名 = "' + escapeQuery(name) + '" limit 100',
      fields: ['顧客ID', '文字列__複数行__2', '電話番号']
    }).then(function (res) {
      var address = fieldText(record, '顧客住所').replace(/\s/g, '');
      var phone = normalizePhone(fieldText(record, '電話番号'));
      var matched = (res.records || []).find(function (customer) {
        return fieldText(customer, '文字列__複数行__2').replace(/\s/g, '') === address &&
          normalizePhone(fieldText(customer, '電話番号')) === phone;
      });
      return matched ? fieldText(matched, '顧客ID') : '';
    });
  }

  function createCustomer(record) {
    var name = fieldText(record, '顧客名').trim();
    var phone = fieldText(record, '電話番号').trim();
    var address = fieldText(record, '顧客住所').trim();
    var display = name || phone || address.split(/\r?\n/)[0];
    var rec = { 顧客名: { value: display } };
    if (address) rec['文字列__複数行__2'] = { value: address };
    if (phone) rec['電話番号'] = { value: phone };
    return apiRecord('POST', '/k/v1/record', { app: CUSTOMER_APP_ID, record: rec }).then(function (res) {
      return apiRecord('GET', '/k/v1/record', { app: CUSTOMER_APP_ID, id: res.id }).then(function (got) {
        return fieldText(got.record, '顧客ID') || String(res.id);
      });
    });
  }

  function ensureCustomer(record) {
    var existing = fieldText(record, '顧客ID');
    if (existing) return Promise.resolve(existing);
    return findCustomerId(record).then(function (found) {
      return found || createCustomer(record);
    });
  }

  function createContact(surveyId, record, customerId, status) {
    var name = fieldText(record, '顧客名').trim();
    var address = fieldText(record, '顧客住所').trim();
    var phone = fieldText(record, '電話番号').trim();
    var rec = {
      取引区分: { value: 'BtoC' },
      通話項目: { value: status === STATUS_ESTIMATE ? '見積' : 'その他' },
      電話ステータス: { value: status === STATUS_ESTIMATE ? '現地調査アプリへ' : '処理中' },
      連絡者氏名: { value: name },
      現場名: { value: name },
      現場住所: { value: address },
      連絡者電話番号: { value: phone },
      電話番号: { value: phone },
      顧客ID: { value: customerId },
      現地調査レコード番号: { value: String(surveyId) }
    };
    if (address) rec['連絡者住所'] = { value: address.split(/\r?\n/)[0] };
    return apiRecord('POST', '/k/v1/record', { app: CONTACT_APP_ID, record: rec }).then(function (res) {
      return String(res.id);
    });
  }

  function ensureContact(surveyId, record, customerId, status) {
    var existing = fieldText(record, CONTACT_RECORD_FIELD);
    if (existing) {
      var patch = {};
      patch[SURVEY_RECORD_FIELD] = { value: String(surveyId) };
      if (customerId) patch['顧客ID'] = { value: String(customerId) };
      return putAppRecord(CONTACT_APP_ID, existing, patch).then(function () { return existing; });
    }
    return createContact(surveyId, record, customerId, status);
  }

  function closeEstimatePopup() {
    if (estimatePopup && !estimatePopup.closed) {
      try { estimatePopup.close(); } catch (e) {}
    }
    estimatePopup = null;
  }

  function armEstimatePopup(record) {
    closeEstimatePopup();
    if (!record || fieldText(record, KIND_FIELD) === '文例') return;
    if (fieldText(record, STATUS_FIELD) !== STATUS_ESTIMATE) return;
    if (fieldText(record, ESTIMATE_RECORD_FIELD) && originalSurveyStatus === STATUS_ESTIMATE) return;
    try { estimatePopup = window.open('about:blank', '_blank'); } catch (e) { estimatePopup = null; }
  }

  function openEstimateRecord(estimateId) {
    if (!estimateId) {
      closeEstimatePopup();
      return;
    }
    var url = location.origin + '/k/' + ESTIMATE_APP_ID + '/show#record=' + estimateId + '&mode=edit';
    if (estimatePopup && !estimatePopup.closed) {
      estimatePopup.location.replace(url);
      estimatePopup = null;
      return;
    }
    location.href = url;
  }

  function isSurveyBtoB(record) {
    return currentTradeType(record) !== 'BtoC';
  }

  function withHonorific(name, suffix) {
    if (!name) return '';
    if (name.slice(-suffix.length) === suffix) return name;
    return name + suffix;
  }

  function estimateTitle(channel, builderName, personName) {
    var site = withHonorific(personName, '様');
    var head = channel === 'NET'
      ? [withHonorific(builderName, '御中'), site].filter(Boolean).join('_')
      : site;
    if (!head) return '御見積書';
    return head + '_御見積書';
  }

  function shownOrSaved(record, code) {
    var input = controlInput(code);
    if (input) return String(input.value || '').trim();
    return fieldText(record, code).trim();
  }

  function createEstimate(surveyId, contactId, record, customerId) {
    var name = shownOrSaved(record, '顧客名');
    var address = shownOrSaved(record, '顧客住所') || shownOrSaved(record, '現場住所');
    var phone = shownOrSaved(record, '電話番号');
    var titleName = name || phone || address.split(/\r?\n/)[0];
    var btob = isSurveyBtoB(record);
    var channel = btob ? 'NET' : '直接';
    var builder = btob ? shownOrSaved(record, '工務店名') : '';
    var person = btob
      ? shownOrSaved(record, '工務店担当者')
      : (shownOrSaved(record, '連絡者氏名') || name || titleName);
    var siteName = shownOrSaved(record, '現場名');
    var customerName = btob ? siteName : person;
    var rec = {
      見積り名: { value: estimateTitle(channel, btob ? builder : '', customerName) },
      現場名: { value: siteName },
      現場場所: { value: address },
      顧客名: { value: name },
      顧客ID: { value: customerId },
      見積ステータス: { value: '見積中' },
      丸め区分_見積用: { value: '四捨五入' },
      BtoB_BtoC: { value: channel },
      現地調査レコード番号: { value: String(surveyId) }
    };
    rec['顧客名_様'] = { value: person };
    rec['様'] = { value: person ? '様' : '' };
    if (btob && builder) {
      rec['顧客名_御中'] = { value: builder };
      rec['御中'] = { value: '御中' };
    }
    if (contactId) rec[CONTACT_RECORD_FIELD] = { value: String(contactId) };
    var area = measureText('面積', fieldText(record, '面積'), false).trim();
    if (area) rec['面積'] = { value: area };
    return apiRecord('POST', '/k/v1/record', { app: ESTIMATE_APP_ID, record: rec }).then(function (res) {
      return String(res.id);
    });
  }

  function runSurveyLinks(surveyId, action) {
    return apiRecord('GET', '/k/v1/record', { app: kintone.app.getId(), id: surveyId }).then(function (res) {
      var record = res.record;
      return ensureCustomer(record).then(function (customerId) {
        var surveyUpdate = {};
        if (fieldText(record, '顧客ID') !== String(customerId)) {
          surveyUpdate['顧客ID'] = { value: customerId };
          record['顧客ID'] = { value: customerId };
        }
        return ensureContact(surveyId, record, customerId, action).then(function (contactId) {
          if (fieldText(record, CONTACT_RECORD_FIELD) !== String(contactId)) {
            surveyUpdate[CONTACT_RECORD_FIELD] = { value: contactId };
            record[CONTACT_RECORD_FIELD] = { value: contactId };
          }
          var persist = Object.keys(surveyUpdate).length
            ? putAppRecord(kintone.app.getId(), surveyId, surveyUpdate)
            : Promise.resolve();
          return persist.then(function () {
            var estimateId = fieldText(record, ESTIMATE_RECORD_FIELD);
            if (action !== STATUS_ESTIMATE || estimateId) return { estimateId: estimateId };
            return createEstimate(surveyId, contactId, record, customerId).then(function (createdId) {
              var contactPatch = {};
              contactPatch[ESTIMATE_RECORD_FIELD] = { value: createdId };
              var surveyPatch = {};
              surveyPatch[ESTIMATE_RECORD_FIELD] = { value: createdId };
              return putAppRecord(CONTACT_APP_ID, contactId, contactPatch).then(function () {
                return putAppRecord(kintone.app.getId(), surveyId, surveyPatch);
              }).then(function () {
                return { estimateId: createdId };
              });
            });
          });
        });
      });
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
      floorMarkShape = false;
      floorMarkStamp = '';
      floorMarkEditing = false;
      closeFloorPopup();
      shownRecordKey = key;
    } else if (settingRecord) {
      shownRecordKey = key;
    }
    fillCreatorStaff(event.record);
    screenRecord = event.record;
    floorRecordKey = key;
    rememberSavedFloor(event.record);
    seedPhotoSlots(event.record);
    createDefaultBody = '';
    originalSurveyStatus = fieldText(event.record, STATUS_FIELD);
    pendingSurveyAction = null;
    openEstimateAfterSave = false;
    if (isCreate && event.record[BODY_FIELD]) {
      event.record[BODY_FIELD].value = '';
      phraseDraft[BODY_FIELD] = '';
      createDefaultBody = '';
    }
    if (event.record['現場住所'] && !String(event.record['現場住所'].value || '').trim()) {
      var seededAddress = event.record['顧客住所'] && event.record['顧客住所'].value;
      if (seededAddress) event.record['現場住所'].value = seededAddress;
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

  kintone.events.on([
    'app.record.create.change.取引区分',
    'app.record.edit.change.取引区分'
  ], function (event) {
    updateTradeGroups(event.record);
    setTimeout(function () {
      placeCopyButton();
      placeSiteDetailsBelowName();
      bindSiteNameMirror();
    }, 0);
    return event;
  });

  kintone.events.on([
    'app.record.create.change.現場住所',
    'app.record.edit.change.現場住所'
  ], function (event) {
    var address = fieldText(event.record, '現場住所');
    if (event.record['顧客住所']) event.record['顧客住所'].value = address;
    syncPaperField('顧客住所', address);
    return event;
  });

  kintone.events.on([
    'app.record.create.change.現場名',
    'app.record.edit.change.現場名'
  ], function (event) {
    var name = fieldText(event.record, '現場名');
    if (event.record['顧客名']) event.record['顧客名'].value = name;
    syncSiteNameToPaper(name);
    return event;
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
    if (event.record['取引区分']) {
      var radio = fieldControl('取引区分');
      var checked = radio && radio.querySelector('input[type="radio"]:checked');
      var trade = '';
      if (checked && String(checked.value).indexOf('BtoC') !== -1) trade = 'BtoC';
      else if (checked && String(checked.value).indexOf('BtoB') !== -1) trade = 'BtoB';
      else trade = fieldText(event.record, '取引区分') === 'BtoC' ? 'BtoC' : 'BtoB';
      event.record['取引区分'].value = trade;
    }
    ['工務店名', '工務店担当者', '連絡者氏名', '現場名'].forEach(function (code) {
      if (!event.record[code]) return;
      var input = controlInput(code);
      if (input) event.record[code].value = input.value;
    });
    var siteInput = controlInput('現場名');
    if (siteInput && event.record['現場名']) event.record['現場名'].value = siteInput.value;
    if (siteInput && event.record['顧客名']) {
      event.record['顧客名'].value = siteInput.value;
      syncSiteNameToPaper(siteInput.value);
    }
    var addressInput = controlInput('現場住所');
    if (addressInput) {
      var address = addressInput.value;
      if (event.record['現場住所']) event.record['現場住所'].value = address;
      if (event.record['顧客住所']) {
        try { kintone.app.record.setFieldShown('顧客住所', true); } catch (e) {}
        event.record['顧客住所'].value = address;
        hideFieldRow('顧客住所');
        syncPaperField('顧客住所', address);
        [0, 80, 400].forEach(function (ms) {
          setTimeout(function () { hideFieldRow('顧客住所'); }, ms);
        });
      }
    }
    var phoneInput = controlInput('電話番号');
    if (phoneInput && event.record['電話番号']) {
      event.record['電話番号'].value = phoneInput.value;
      syncPaperField('電話番号', phoneInput.value);
    }
    armEstimatePopup(event.record);
    (function commitMeasureFields(record) {
      var root = document.getElementById('survey-root');
      ['面積', '床高'].forEach(function (code) {
        if (!record[code]) return;
        var el = root && root.querySelector('input[data-field="' + code + '"]');
        var stored = measureText(code, record[code].value, false);
        var live = el ? measureText(code, el.value, false) : stored;
        var text = stored;
        if (el && live !== stored) {
          var untouchedDefault = code === '床高' && !stored && live === '40';
          if (!untouchedDefault) text = live;
        }
        if (code === '床高' && text) text = '約　' + text;
        record[code].value = text;
        if (el && code === '床高') el.value = measureText(code, text, false) || '40';
        else if (el && text) el.value = text;
      });
    })(event.record);
    var revealedChoices = [];
    function revealChoice(code) {
      try { kintone.app.record.setFieldShown(code, true); } catch (e) {}
      if (revealedChoices.indexOf(code) < 0) revealedChoices.push(code);
      hideFieldRow(code);
    }
    function concealRevealedChoices() {
      revealedChoices.forEach(hideFieldRow);
    }
    function scheduleConcealChoices() {
      [0, 80, 400].forEach(function (ms) {
        setTimeout(concealRevealedChoices, ms);
      });
    }
    if (event.record['担当者名']) {
      var staffInputs = document.querySelectorAll('#survey-root input[data-field="担当者名"]');
      var staffText = event.record['担当者名'].value || '';
      if (staffInputs.length) {
        staffText = staffInputs[0].value;
        staffInputs.forEach(function (el) {
          if (el === document.activeElement) staffText = el.value;
        });
      }
      if (!String(staffText || '').trim()) staffText = creatorStaffName(event.record);
      revealChoice('担当者名');
      event.record['担当者名'].value = staffText || '';
    }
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
    if (floorUploadPending()) {
      closeEstimatePopup();
      event.error = '間取図のアップロードが終わってから保存してください。';
      return event;
    }
    if (event.record[MARK_FIELD]) {
      try { kintone.app.record.setFieldShown(MARK_FIELD, true); } catch (e) {}
    }
    if (photoSlots) {
      var photoPending = false;
      photoSlots.forEach(function (slot) {
        if (slot && slot.url && !slot.fileKey) photoPending = true;
      });
      if (photoPending) {
        closeEstimatePopup();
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
          revealChoice(pair[0]);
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
          revealChoice('動物種類');
          event.record['動物種類'].value = types;
        }
      } else if (event.record['動物種類']) {
        revealChoice('動物種類');
        event.record['動物種類'].value = [];
      }
      if (event.record['動物その他']) {
        var otherEl = choiceRoot && choiceRoot.querySelector('input[data-field="動物その他"]');
        revealChoice('動物その他');
        event.record['動物その他'].value = animal === '有' && types.indexOf('その他') >= 0 && otherEl ? (otherEl.value || '') : '';
      }
      if (event.record['生息状況']) {
        var habitatBoxes = choiceRoot ? choiceRoot.querySelectorAll('input[data-choice="生息状況"]') : [];
        var habitat = '';
        if (habitatBoxes.length) {
          habitatBoxes.forEach(function (box) {
            if (box.checked) habitat = box.value;
          });
        } else if (Object.prototype.hasOwnProperty.call(choiceState, '生息状況')) {
          habitat = choiceState['生息状況'] || '';
        } else {
          habitat = event.record['生息状況'].value == null ? '' : String(event.record['生息状況'].value);
        }
        revealChoice('生息状況');
        event.record['生息状況'].value = habitat;
      }
      var floorBoxes = choiceRoot ? choiceRoot.querySelectorAll('input[data-check="床下"]') : [];
      var floors = null;
      if (floorBoxes.length) {
        floors = [];
        floorBoxes.forEach(function (box) {
          if (box.checked) floors.push(box.value);
        });
      } else if (Array.isArray(choiceState['床下'])) {
        floors = choiceState['床下'].slice();
      }
      if (floors) {
        if (!floors.length) {
          missing.push('床下');
          missingCodes.push('床下');
        }
        if (event.record['床下種別']) {
          revealChoice('床下種別');
          event.record['床下種別'].value = floors;
        }
        if (event.record['床下']) {
          revealChoice('床下');
          var floorMirror = '';
          if (floors.length === 1) floorMirror = floors[0];
          else if (floors.indexOf('コンクリート') >= 0) floorMirror = 'コンクリート';
          else if (floors.indexOf('土') >= 0) floorMirror = '土';
          event.record['床下'].value = floorMirror;
        }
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
          revealChoice('種類');
          event.record['種類'].value = kinds;
        }
      }
      markRequiredGaps(missingCodes);
      scheduleConcealChoices();
      if (missing.length) {
        closeEstimatePopup();
        event.error = '次の項目を選択してください。\n' + missing.join('、');
        return event;
      }
    }
    scheduleConcealChoices();
    return bakeAnnotatedFloor(event.record).then(function () {
      writeFloorFiles(event, creating);
    }).then(function () {
      scheduleConcealChoices();
      var photoError = applyPhotoSlots(event.record);
      if (photoError) {
        closeEstimatePopup();
        event.error = photoError;
        return event;
      }
      prepareSurveyAction(event);
      if (event.error) closeEstimatePopup();
      return event;
    }).catch(function (err) {
      scheduleConcealChoices();
      closeEstimatePopup();
      console.error(err);
      event.error = err && err.floorAnnotated
        ? '追記済み間取図の作成に失敗しました。もう一度保存してください。'
        : '写真の保存準備に失敗しました。もう一度保存してください。';
      return event;
    });
  });

  kintone.events.on(['app.record.create.submit.success', 'app.record.edit.submit.success'], function (event) {
    var action = pendingSurveyAction;
    var shouldOpen = openEstimateAfterSave;
    pendingSurveyAction = null;
    openEstimateAfterSave = false;
    var attach = attachCreatedImages(event.recordId);
    return attach.catch(function (err) {
      console.error(err);
      alert('画像の保存に失敗しました。レコード自体は保存されています。\n\n' + ((err && err.message) || ''));
    }).then(function () {
      if (!action) {
        closeEstimatePopup();
        return event;
      }
      return runSurveyLinks(event.recordId, action).then(function (result) {
        if (shouldOpen) openEstimateRecord(result && result.estimateId);
        else closeEstimatePopup();
        return event;
      }).catch(function (err) {
        closeEstimatePopup();
        console.error(err);
        alert(
          '顧客情報・連絡帳・見積への反映に失敗しました。\n\n' +
          ((err && err.message) || '') +
          '\n\n現地調査の保存自体は完了しています。もう一度保存すると続きから実行します。'
        );
        return event;
      });
    });
  });

  var PAST_FLOOR_DEFAULTS = {
    カビ: '中',
    換気: '普',
    害虫: '無',
    被害有無: '無',
    レコード種別: '報告書',
    水漏れ: '無',
    動物: '無',
    消毒歴: '無',
    現場詳細記載: '記載する',
    床下: 'コンクリート',
    床下種別: ['コンクリート'],
    井戸: '無',
    池: '無',
    ねがらみ: '無',
    土壌の湿気: '中',
    はつり: '無'
  };

  function createFloorFromPast() {
    var button = document.getElementById('js-create-floor-from-past');
    if (!button || button.disabled) return;
    var record = rec();
    var plain = firstImageFile(floorFiles(record, PLAIN_FLOOR_FIELD));
    if (!plain || !plain.fileKey) {
      alert('間取図が登録されていません。編集画面の「＋ 間取図を挿入」から、元図を登録してください。');
      return;
    }
    button.disabled = true;
    var previousLabel = button.textContent;
    button.textContent = '作成中...';
    var data = {};
    Object.keys(PAST_FLOOR_DEFAULTS).forEach(function (code) {
      data[code] = { value: PAST_FLOOR_DEFAULTS[code] };
    });
    var pastLogin = null;
    try { pastLogin = kintone.getLoginUser(); } catch (e) {}
    if (pastLogin && pastLogin.name) data['担当者名'] = { value: pastLogin.name };
    ['顧客名', '電話番号', '顧客住所'].forEach(function (code) {
      if (!record[code]) return;
      data[code] = { value: fieldText(record, code) };
    });
    downloadFile(plain.fileKey).then(function (blob) {
      var name = plain.name || '間取図.png';
      var file = new File([blob], name, { type: blob.type || plain.contentType || 'image/png' });
      return uploadFile(file);
    }).then(function (fileKey) {
      data[PLAIN_FLOOR_FIELD] = { value: [{ fileKey: fileKey }] };
      return kintone.api(kintone.api.url('/k/v1/record', true), 'POST', {
        app: kintone.app.getId(),
        record: data
      });
    }).then(function (resp) {
      location.href = location.origin + '/k/' + kintone.app.getId() + '/show#record=' + resp.id + '&mode=edit';
    }).catch(function (err) {
      button.disabled = false;
      button.textContent = previousLabel;
      console.error(err);
      alert('レコードの作成に失敗しました。\n\n' + ((err && err.message) || ''));
    });
  }

  kintone.events.on(['app.record.detail.show', 'app.record.print.show'], function (event) {
    var key = recordKey(event);
    selectedMarkIds = [];
    floorMarkHistory = [];
    floorMarkRange = false;
    floorMarkShape = false;
    floorMarkStamp = '';
    floorMarkEditing = false;
    closeFloorPopup();
    floorMarkDraft = null;
    floorMarkDrag = null;
    if (key !== floorRecordKey) photoSlots = null;
    floorDraft = { plain: null, marked: null };
    floorMarks = readFloorMarks(event.record);
    floorRecordKey = key;
    fillCreatorStaff(event.record);
    screenRecord = event.record;
    rememberSavedFloor(event.record);
    seedPhotoSlots(event.record);
    render(false);
    return event;
  });
})();
