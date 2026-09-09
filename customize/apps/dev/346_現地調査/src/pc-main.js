(function () {
  'use strict';

  var BODY_FIELD = '状況_被害程度';
  var KIND_FIELD = 'レコード種別';
  var TITLE_FIELD = '文例タイトル';
  var PAPER_SPACE = 'report_paper';
  var FLOOR_FIELD = '間取り図';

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

  function setField(code, value) {
    var app = kintone.app.record.get();
    if (!app || !app.record[code]) return;
    app.record[code].value = value;
    kintone.app.record.set(app);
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

  function paperHtml(editable, phrases) {
    var d = val('調査日') || '';
    var kindOpts = ['ヤマト', 'イエシロ'];
    var animalOpts = ['犬', '猫', '鳥', '魚'];
    var typeOpts = ['持家', '貸家', '店舗', '公共建物', '神社仏閣', 'その他'];
    var structOpts = ['木造', '鉄筋', '軽量鉄骨', 'その他'];

    var phraseBar = '';
    if (editable) {
      phraseBar =
        '<div class="survey-phrase-ui">' +
          '<select class="survey-phrase-select">' +
            '<option value="">文例を選択</option>' +
            phrases.map(function (p, i) {
              return '<option value="' + i + '">' + esc(p.title) + '</option>';
            }).join('') +
          '</select>' +
          '<button type="button" class="survey-phrase-insert">反映</button>' +
          '<button type="button" class="survey-phrase-append">追記</button>' +
          '<input type="text" class="survey-phrase-title" placeholder="文例タイトル">' +
          '<button type="button" class="survey-phrase-save">文例登録</button>' +
        '</div>';
    }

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
              '<textarea data-field="状況_被害程度">' + esc(val('状況_被害程度')) + '</textarea>' +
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
          '<div class="survey-paper-company">' + esc(val('会社名') || '国方防虫化学株式会社') + '</div>' +
          '<div class="survey-paper-staff">担当　<input type="text" data-field="担当者名" value="' + esc(val('担当者名')) + '"></div>' +
        '</div>' +
      '</div>'
    );
  }

  function bindPaper(root, phrases, editable) {
    if (!editable) return;

    root.querySelectorAll('[data-field]').forEach(function (el) {
      var handler = function () {
        var code = el.getAttribute('data-field');
        setField(code, el.value);
      };
      el.addEventListener('change', handler);
      el.addEventListener('blur', handler);
    });

    root.querySelectorAll('input[type="radio"]').forEach(function (el) {
      el.addEventListener('change', function () {
        setField(el.name, el.value);
      });
    });

    root.querySelectorAll('input[type="checkbox"][data-check]').forEach(function (el) {
      el.addEventListener('change', function () {
        var name = el.getAttribute('data-check');
        var selected = [];
        root.querySelectorAll('input[data-check="' + name + '"]:checked').forEach(function (c) {
          selected.push(c.value);
        });
        setField(name, selected);
      });
    });

    var select = root.querySelector('.survey-phrase-select');
    if (!select) return;
    var bodyEl = root.querySelector('[data-field="状況_被害程度"]');

    root.querySelector('.survey-phrase-insert').onclick = function () {
      var i = Number(select.value);
      if (!phrases[i] || !bodyEl) return;
      bodyEl.value = phrases[i].body;
      setField(BODY_FIELD, phrases[i].body);
    };
    root.querySelector('.survey-phrase-append').onclick = function () {
      var i = Number(select.value);
      if (!phrases[i] || !bodyEl) return;
      var cur = (bodyEl.value || '').replace(/\s+$/, '');
      var next = cur ? cur + '\n\n' + phrases[i].body : phrases[i].body;
      bodyEl.value = next;
      setField(BODY_FIELD, next);
    };
    root.querySelector('.survey-phrase-save').onclick = function () {
      var title = (root.querySelector('.survey-phrase-title').value || '').trim();
      var body = (bodyEl && bodyEl.value || '').trim();
      if (!body) {
        alert('本文が空です。');
        return;
      }
      if (!title) title = body.slice(0, 20);
      var record = {};
      record[KIND_FIELD] = { value: '文例' };
      record[TITLE_FIELD] = { value: title };
      record[BODY_FIELD] = { value: body };
      kintone.api(kintone.api.url('/k/v1/record', true), 'POST', {
        app: kintone.app.getId(),
        record: record
      }).then(function () {
        alert('文例を登録しました。');
      }).catch(function (err) {
        alert('文例の登録に失敗しました。');
        console.error(err);
      });
    };
  }

  function hideNative() {
    HIDE_CODES.forEach(function (code) {
      try { kintone.app.record.setFieldShown(code, false); } catch (e) {}
    });
    try { kintone.app.record.setFieldShown(FLOOR_FIELD, true); } catch (e) {}
  }

  function moveFloorPlan() {
    var box = document.getElementById('paper-floorplan');
    var el = kintone.app.record.getFieldElement(FLOOR_FIELD);
    if (!box || !el) return;
    var control = el.closest('.control-gaia') || el.parentElement;
    if (!control) return;
    var label = control.querySelector('.control-label-gaia');
    if (label) label.style.display = 'none';
    box.appendChild(control);
    box.classList.add('has-file');
  }

  function fetchPhrases() {
    var query = KIND_FIELD + ' in ("文例") order by レコード番号 desc limit 100';
    return kintone.api(kintone.api.url('/k/v1/records', true), 'GET', {
      app: kintone.app.getId(),
      query: query,
      fields: ['$id', TITLE_FIELD, BODY_FIELD]
    }).then(function (res) {
      var extra = (res.records || []).map(function (r) {
        return {
          title: (r[TITLE_FIELD] && r[TITLE_FIELD].value) || ('文例 #' + r.$id.value),
          body: (r[BODY_FIELD] && r[BODY_FIELD].value) || ''
        };
      }).filter(function (x) { return x.body; });
      return BUILTIN.concat(extra);
    }).catch(function () {
      return BUILTIN;
    });
  }

  function render(editable) {
    hideNative();
    var space = kintone.app.record.getSpaceElement(PAPER_SPACE);
    if (!space) return Promise.resolve();
    return fetchPhrases().then(function (phrases) {
      space.innerHTML = paperHtml(editable, phrases);
      bindPaper(space, phrases, editable);
      setTimeout(moveFloorPlan, 50);
      setTimeout(moveFloorPlan, 400);
    });
  }

  kintone.events.on(['app.record.create.show', 'app.record.edit.show'], function (event) {
    render(true);
    return event;
  });

  kintone.events.on(['app.record.detail.show', 'app.record.print.show'], function (event) {
    render(false);
    return event;
  });
})();
