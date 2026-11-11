(function () {
  'use strict';

  var BODY_FIELD = '状況_被害程度';
  var KIND_FIELD = 'レコード種別';
  var TITLE_FIELD = '文例タイトル';
  var PHOTO_BODY_FIELD = '対策_ご提案';
  var STAFF_FIELD = '特記事項';
  var PHOTO_TABLE = '写真テーブル';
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
    '建物の構造', '対策_ご提案', '特記事項', '写真テーブル'
  ];

  var BUILTIN = [
    {
      title: '生息なし（予防推奨）',
      body:
        '現在　シロアリの生息はありませんが、今の状態を維持する為に予防をおススメ致します。\n\n' +
        'シロアリの被害が出ますと大切な家財道具を傷めたり建物の強度（耐震性）が低下してしまいますので、事前の予防をご検討ください。'
    },
    {
      title: 'ヤマトシロアリ（全面駆除推奨）',
      body:
        '現在ヤマトシロアリが生息しています。\n\n' +
        '部分的な駆除では被害が他へ移り余計に被害が広がる可能性がありますので全面的な駆除、予防をおすすめいたします。'
    },
    {
      title: 'イエシロアリ（全面駆除推奨）',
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
  var currentEditable = false;
  var blobCache = {};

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

  function val(code) {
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

  function phraseBodyFromUi(ui) {
    var select = ui.querySelector('select');
    if (!select) return null;
    var opt = select.selectedIndex >= 0 ? select.options[select.selectedIndex] : null;
    if (!opt) return null;
    var title = String(opt.text || opt.textContent || '').trim();
    if (!title || title === 'テンプレートを選択') return null;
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

  function applyPhraseUi(ui, mode) {
    var body = phraseBodyFromUi(ui);
    if (body == null) return;
    var area = textareaAfter(ui);
    if (!area) return;
    var code = area.getAttribute('data-field');
    if (!code) return;
    var next = body;
    if (mode === 'append') {
      var cur = String(area.value || '').replace(/\s+$/, '');
      next = cur ? cur + '\n\n' + body : body;
    }
    rememberBody(code, next);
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
    document.addEventListener('change', function (e) {
      var node = eventNode(e);
      var ui = phraseUiFrom(node);
      if (!ui || !node || node.tagName !== 'SELECT') return;
      applyPhraseUi(ui, 'replace');
    }, true);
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

  function phraseBarHtml(className, phrases, titlePlaceholder, currentBody) {
    var selectedIndex = -1;
    phrases.forEach(function (p, i) {
      if (selectedIndex < 0 && currentBody && p.body === currentBody) selectedIndex = i;
    });
    return (
      '<div class="survey-phrase-ui survey-no-print">' +
        '<select class="' + className + '">' +
          '<option value="">テンプレートを選択</option>' +
          phrases.map(function (p, i) {
            return '<option value="' + i + '" data-i="' + i + '" data-body="' + encodeURIComponent(p.body || '') + '"' + (i === selectedIndex ? ' selected' : '') + '>' + esc(p.title) + '</option>';
          }).join('') +
        '</select>' +
        '<button type="button" class="survey-phrase-insert">反映</button>' +
        '<button type="button" class="survey-phrase-append">追記</button>' +
        '<input type="text" class="survey-phrase-title" placeholder="' + esc(titlePlaceholder) + '">' +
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
    var phraseBar = editable ? phraseBarHtml('survey-phrase-select', phrases, 'テンプレートタイトル', situationBody) : '';

    return (
      '<div class="survey-paper-wrap' + (editable ? '' : ' readonly') + '">' +
        '<div class="survey-paper-title">床下調査報告書</div>' +
        '<div class="survey-paper-date">' +
          '調査日　<input type="date" data-field="調査日" value="' + esc(d) + '">' +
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
            '<div class="survey-paper-floor-label">間取り図</div>' +
            '<img id="paper-floor-img" class="js-floor-img paper-floor-fill" alt="間取り図">' +
          '</div>' +
          '<div class="survey-paper-right">' +
            '<div class="survey-paper-box">' +
              '<h3>白蟻被害</h3>' +
              '<div class="survey-paper-row"><span class="k">被害</span><span class="survey-paper-choices">' +
                radioHtml('被害有無', ['有', '無'], val('被害有無')) +
              '</span></div>' +
              '<div class="survey-paper-row"><span class="k">種類</span><span class="survey-paper-choices">' +
                checkHtml('種類', kindOpts, val('種類')) +
              '</span></div>' +
            '</div>' +
            '<div class="survey-paper-box survey-paper-situation">' +
              '<h3>状況（被害程度）</h3>' +
              phraseBar +
              '<textarea data-field="状況_被害程度">' + esc(situationBody) + '</textarea>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="survey-paper-grid">' +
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
            '<div class="survey-paper-item"><span class="k">消毒歴</span>' +
              '<span class="survey-paper-choices">' + radioHtml('消毒歴', ['有', '無'], val('消毒歴')) +
              '</span>　他社（<input type="text" data-field="他社_年前" value="' + esc(val('他社_年前')) + '" style="width:3em">）年前</div>' +
            '<div class="survey-paper-item"><span class="k">井戸</span>' +
              '<span class="survey-paper-choices">' + radioHtml('井戸', ['有', '無'], val('井戸')) + '</span></div>' +
            '<div class="survey-paper-item"><span class="k">床下</span>' +
              '<span class="survey-paper-choices">' + radioHtml('床下', ['コンクリート', '土'], val('床下')) + '</span></div>' +
            '<div class="survey-paper-item"><span class="k">池</span>' +
              '<span class="survey-paper-choices">' + radioHtml('池', ['有', '無'], val('池')) + '</span></div>' +
            '<div class="survey-paper-item"><span class="k">動物</span>' +
              '<span class="survey-paper-choices">' + radioHtml('動物', ['有', '無'], val('動物')) +
              '　' + checkHtml('動物種類', animalOpts, val('動物種類')) + '</span></div>' +
            '<div class="survey-paper-item"><span class="k">はつり</span>' +
              '<span class="survey-paper-choices">' + radioHtml('はつり', ['有', '無'], val('はつり')) +
              '</span>　（<input type="text" data-field="はつり箇所" value="' + esc(val('はつり箇所')) + '" style="width:3em">）箇所</div>' +
            '<div class="survey-paper-item"><span class="k">ねがらみ</span>' +
              '<span class="survey-paper-choices">' + radioHtml('ねがらみ', ['有', '無'], val('ねがらみ')) + '</span></div>' +
            '<div class="survey-paper-item"><span class="k">害虫</span>' +
              '<span class="survey-paper-choices">' + radioHtml('害虫', ['有', '無'], val('害虫')) +
              '</span>　<input type="text" data-field="害虫内容" value="' + esc(val('害虫内容')) + '" placeholder="有のとき入力"></div>' +
            '<div class="survey-paper-item"><span class="k">換気</span>' +
              '<span class="survey-paper-choices">' + radioHtml('換気', ['良', '普', '悪'], val('換気')) + '</span></div>' +
            '<div class="survey-paper-item"><span class="k">カビ</span>' +
              '<span class="survey-paper-choices">' + radioHtml('カビ', ['多', '中', '少'], val('カビ')) + '</span></div>' +
            '<div class="survey-paper-item"><span class="k">土壌の湿気</span>' +
              '<span class="survey-paper-choices">' + radioHtml('土壌の湿気', ['多', '中', '少'], val('土壌の湿気')) + '</span></div>' +
            '<div class="survey-paper-item"><span class="k">水漏れ</span>' +
              '<span class="survey-paper-choices">' + radioHtml('水漏れ', ['有', '無'], val('水漏れ')) + '</span></div>' +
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
        '<div class="photo-title">床下状況写真</div>' +
        '<table class="photo-meta">' +
          '<tr><th>点検日時</th><td>' +
            '<input type="date" data-field="調査日" class="survey-no-print" value="' + esc(val('調査日')) + '">' +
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
          '<button type="button" data-sheet="survey" class="is-active">床下調査報告書</button>' +
          '<button type="button" data-sheet="photo">床下状況写真</button>' +
          '<button type="button" data-sheet="work">施工報告書</button>' +
          '<button type="button" class="survey-print">A4で印刷</button>' +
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

    var saveBtn = scope.querySelector('.survey-phrase-save');
    if (!saveBtn) return;
    saveBtn.onclick = function () {
      var title = (scope.querySelector('.survey-phrase-title').value || '').trim();
      var body = (bodyEl.value || '').trim();
      if (!body) {
        alert('文章が空です。');
        return;
      }
      if (!title) title = body.slice(0, 20);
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
    };
  }

  function bindPaper(scope, phrases, editable) {
    if (!editable || !scope) return;
    bindFields(scope);

    scope.querySelectorAll('input[type="radio"]').forEach(function (el) {
      el.addEventListener('change', function () {
        setField(el.name, el.value);
      });
    });

    scope.querySelectorAll('input[type="checkbox"][data-check]').forEach(function (el) {
      el.addEventListener('change', function () {
        var name = el.getAttribute('data-check');
        var selected = [];
        scope.querySelectorAll('input[data-check="' + name + '"]:checked').forEach(function (c) {
          selected.push(c.value);
        });
        setField(name, selected);
      });
    });

    bindPhraseUi(scope, phrases, BODY_FIELD, '');
  }

  function photoTableRows() {
    var table = rec()[PHOTO_TABLE];
    return (table && table.value) || [];
  }

  function blankPhotoRow() {
    return {
      value: {
        箇所名: { type: 'SINGLE_LINE_TEXT', value: '' },
        写真コメント: { type: 'SINGLE_LINE_TEXT', value: '' },
        写真_行: { type: 'FILE', value: [] }
      }
    };
  }

  function ensurePhotoRow(rows, index) {
    while (rows.length <= index) rows.push(blankPhotoRow());
    var value = rows[index].value || (rows[index].value = {});
    if (!value['箇所名']) value['箇所名'] = { type: 'SINGLE_LINE_TEXT', value: '' };
    if (!value['写真コメント']) value['写真コメント'] = { type: 'SINGLE_LINE_TEXT', value: '' };
    if (!value['写真_行']) value['写真_行'] = { type: 'FILE', value: [] };
    return rows[index];
  }

  function mutatePhotoTable(fn) {
    var app = kintone.app.record.get();
    if (!app || !app.record[PHOTO_TABLE]) return;
    if (!Array.isArray(app.record[PHOTO_TABLE].value)) app.record[PHOTO_TABLE].value = [];
    fn(app.record[PHOTO_TABLE].value);
    kintone.app.record.set(app);
    setTimeout(moveFloorPlan, 50);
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

  function loadImage(fileKey, img) {
    if (!fileKey || !img) return;
    if (blobCache[fileKey]) {
      img.src = blobCache[fileKey];
      img.style.display = 'block';
      return;
    }
    var direct = kintone.api.url('/k/v1/file', true) + '?fileKey=' + encodeURIComponent(fileKey);
    img.onload = function () {
      img.style.display = 'block';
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
      };
      xhr.send();
    };
    img.src = direct;
  }

  function showSlotImage(img, fileKey) {
    if (!img) return;
    var empty = img.parentElement && img.parentElement.querySelector('.photo-empty');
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
    var rows = photoTableRows();
    var n = Math.max(4, minSlots, rows.length);
    var html = '';
    var i;
    for (i = 0; i < n; i++) {
      var row = rows[i];
      var cap = row && row.value && row.value['箇所名'] ? row.value['箇所名'].value : '';
      var files = row && row.value && row.value['写真_行'] ? row.value['写真_行'].value : [];
      var fileKey = files && files[0] && files[0].fileKey ? files[0].fileKey : '';
      html +=
        '<div class="photo-cell">' +
          '<div class="photo-cap">' +
            '<input type="text" data-cap="' + i + '" list="photo-cap-presets" value="' + esc(cap) + '" placeholder="箇所（例: 蟻道）">' +
          '</div>' +
          '<div class="photo-slot" data-pick="' + i + '">' +
            '<img alt="" data-photo="' + i + '"' + (fileKey ? ' data-file-key="' + esc(fileKey) + '"' : '') + '>' +
            '<div class="photo-empty">写真を挿入</div>' +
            (editable
              ? '<button type="button" class="photo-clear survey-no-print" data-clear="' + i + '">クリア</button>' +
                '<input type="file" accept="image/*" data-file="' + i + '" class="photo-file survey-no-print">'
              : '') +
          '</div>' +
        '</div>';
    }
    host.innerHTML = html;

    host.querySelectorAll('img[data-file-key]').forEach(function (img) {
      showSlotImage(img, img.getAttribute('data-file-key'));
    });

    if (!editable) return;

    host.querySelectorAll('[data-cap]').forEach(function (input) {
      var save = function () {
        var index = Number(input.getAttribute('data-cap'));
        var text = input.value;
        if (!text && index >= photoTableRows().length) return;
        mutatePhotoTable(function (tableRows) {
          ensurePhotoRow(tableRows, index).value['箇所名'].value = text;
        });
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

    host.querySelectorAll('[data-clear]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        var index = Number(btn.getAttribute('data-clear'));
        mutatePhotoTable(function (tableRows) {
          if (index < tableRows.length) tableRows.splice(index, 1);
        });
        renderPhotoGrid(currentEditable);
      });
    });
  }

  function uploadToSlot(index, file) {
    if (!file || (file.type && file.type.indexOf('image/') !== 0)) {
      alert('画像ファイルを選んでください。');
      return;
    }
    var img = document.querySelector('#photo-grid img[data-photo="' + index + '"]');
    var empty = img && img.parentElement.querySelector('.photo-empty');
    if (img) {
      img.style.display = 'block';
      img.src = URL.createObjectURL(file);
    }
    if (empty) empty.style.display = 'none';
    uploadFile(file).then(function (fileKey) {
      mutatePhotoTable(function (tableRows) {
        ensurePhotoRow(tableRows, index).value['写真_行'].value = [{ fileKey: fileKey }];
      });
      if (img && document.body.contains(img)) {
        blobCache[fileKey] = img.src;
        img.setAttribute('data-file-key', fileKey);
      }
    }).catch(function (err) {
      console.error(err);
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

  function showFloorImage(record) {
    var r = record || rec();
    var code = r['写真'] ? '写真' : (r['間取り図'] ? '間取り図' : '');
    var files = code && r[code] ? r[code].value : [];
    var file = firstImageFile(files);
    var type = file ? (file.contentType || '') : '';
    var name = file ? (file.name || '') : '';
    var isImage = !!(file && file.fileKey) && (!type || type.indexOf('image/') === 0 || /\.(png|jpe?g|gif|webp|bmp)$/i.test(name));
    var box = document.getElementById('paper-floorplan');
    if (box) box.classList.toggle('has-image', isImage);
    var empty = document.getElementById('work-floor-empty');
    if (empty) {
      empty.style.display = isImage ? 'none' : '';
      if (!isImage) empty.textContent = (file && name) || '見取図';
    }
    document.querySelectorAll('.js-floor-img').forEach(function (img) {
      if (!isImage) {
        img.removeAttribute('src');
        img.style.display = 'none';
        return;
      }
      img.style.display = 'block';
      loadImage(file.fileKey, img);
    });
  }

  function hideFieldRow(code) {
    var el = null;
    try { el = kintone.app.record.getFieldElement(code); } catch (e) { return; }
    if (!el) return;
    var control = el.closest('.control-gaia') || el;
    if (control.querySelector('#user-js-report_paper, #survey-root')) return;
    control.style.setProperty('position', 'absolute', 'important');
    control.style.setProperty('left', '-10000px', 'important');
    control.style.setProperty('width', '1px', 'important');
    control.style.setProperty('height', '1px', 'important');
    control.style.setProperty('overflow', 'hidden', 'important');
  }

  function hideNative() {
    HIDE_CODES.forEach(function (code) {
      if (code === BODY_FIELD || code === PHOTO_BODY_FIELD) return;
      try { kintone.app.record.setFieldShown(code, false); } catch (e) {}
    });
    try { kintone.app.record.setFieldShown(floorFieldCode(), true); } catch (e) {}
    [BODY_FIELD, PHOTO_BODY_FIELD].forEach(function (code) {
      try { kintone.app.record.setFieldShown(code, true); } catch (e) {}
      hideFieldRow(code);
    });
  }

  function moveFloorPlan() {
    var box = document.getElementById('paper-floorplan');
    var el = kintone.app.record.getFieldElement(floorFieldCode());
    if (!box || !el) return;
    var control = el.closest('.control-gaia') || el.parentElement;
    if (!control || control.parentElement === box) {
      box.classList.add('has-file');
      return;
    }
    var label = control.querySelector('.control-label-gaia');
    if (label) label.style.display = 'none';
    box.appendChild(control);
    box.classList.add('has-file');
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
        if (situationBody) situation.push({ title: title, body: situationBody });
      });
      return {
        situation: BUILTIN.concat(situation),
        photo: PHOTO_BUILTIN.concat(photo)
      };
    }).catch(function () {
      return { situation: BUILTIN, photo: PHOTO_BUILTIN };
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
    var printBtn = root.querySelector('.survey-print');
    if (printBtn) {
      printBtn.addEventListener('click', function () {
        window.print();
      });
    }
    bindPaper(root.querySelector('[data-sheet="survey"]'), pack.situation, editable);
    if (editable) {
      bindFields(root.querySelector('[data-sheet="photo"]'));
      bindFields(root.querySelector('[data-sheet="work"]'));
      bindPhraseUi(root.querySelector('[data-sheet="photo"]'), pack.photo, PHOTO_BODY_FIELD, PHOTO_TITLE_PREFIX);
      var addBtn = document.getElementById('photo-add');
      if (addBtn) {
        addBtn.addEventListener('click', function () {
          minSlots += 1;
          renderPhotoGrid(true);
        });
      }
    }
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
      showFloorImage();
      paintDates();
      paintCompany();
      paintBuilder();
      setTimeout(moveFloorPlan, 50);
      setTimeout(moveFloorPlan, 400);
      setTimeout(hideNative, 0);
      setTimeout(hideNative, 300);
      if (editable) {
        scrollRecordToTop();
        [0, 100, 450].forEach(function (ms) {
          setTimeout(scrollRecordToTop, ms);
        });
      }
    });
  }

  var printState = null;

  function fitPrintPaper(paper, pageW, pageH) {
    paper.style.zoom = '';
    paper.style.transform = 'none';
    paper.style.width = pageW + 'px';
    paper.style.maxWidth = pageW + 'px';
    paper.style.height = 'auto';
    paper.classList.remove('is-page-fill');
    var contentH = paper.scrollHeight;
    if (contentH <= pageH + 1) {
      paper.classList.add('is-page-fill');
      paper.style.height = pageH + 'px';
      return;
    }
    var scale = pageH / contentH;
    paper.style.width = (pageW / scale) + 'px';
    paper.style.maxWidth = (pageW / scale) + 'px';
    var contentH2 = paper.scrollHeight;
    var scale2 = Math.min(pageW / paper.scrollWidth, pageH / contentH2);
    if (!isFinite(scale2) || scale2 <= 0) scale2 = scale;
    paper.style.transformOrigin = 'top left';
    paper.style.transform = 'scale(' + scale2 + ')';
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
      var pageW = mount.clientWidth;
      var pageH = mount.clientHeight;
      if (pageW < 10) pageW = Math.round(198 * 96 / 25.4);
      if (pageH < 10) pageH = Math.round(284 * 96 / 25.4);
      fitPrintPaper(paper, pageW, pageH);
    } else {
      paper.style.width = '100%';
      paper.style.maxWidth = 'none';
    }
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
    state.parent.appendChild(state.paper);
    state.mount.remove();
    printState = null;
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
    'app.record.edit.change.写真'
  ], function (event) {
    showFloorImage(event.record);
    return event;
  });

  function recordKey(event) {
    if (event.recordId) return String(event.recordId);
    if (event.record && event.record.$id && event.record.$id.value) return String(event.record.$id.value);
    return 'new';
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
      shownRecordKey = key;
    } else if (settingRecord) {
      shownRecordKey = key;
    }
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
    return event;
  });

  kintone.events.on(['app.record.detail.show', 'app.record.print.show'], function (event) {
    render(false);
    return event;
  });
})();
