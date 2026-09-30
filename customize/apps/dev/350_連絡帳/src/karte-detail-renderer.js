(function () {
  'use strict';

  /**
   * カルテHTML生成専用ファイル
   *
   * 通常の詳細画面には表示しません。
   * pc-list-modal.js から
   * window.KarteDetailRenderer.render(data)
   * を呼び出してモーダル内に表示します。
   */

  window.__karteDetailVersion =
    'karte-detail-port-336-ui-2026-08-06-v1';

  /** プレースホルダ表示ブロック用の注記 */
  var PLACEHOLDER_IMAGE_NOTE =
    '※現状、対象のデータ参照先が未定義（フィールド値がない）のため要確認';

  /**
   * レスポンシブ縦積み時の表示順（デスクトップ4列レイアウトには影響しない）
   */
  var STACK_ORDER_BY_TITLE = {
    '請求先': 3,
    '工事先': 4,
    '郵送先': 5,
    '建物詳細': 8,
    '受注金額': 9,
    '粗利計算': 10,
    'コミッション・紹介・保証情報': 11,
    '営業報告': 12,
    '工事報告': 13,
    '作業者': 14,
    '間取図': 15,
    '施工履歴': 16,
    '点検状況': 17,
    'モニタリング状況': 18,
    '現場地図': 19,
    '特記事項': 20
  };

  /**
   * カルテ青アイコン → 遷移先アプリの karteTarget キー
   * （294/290 の詳細画面スクロール処理と対応）
   */
  var KARTE_TARGET_BY_TITLE = {
    '請求先': 'billing',
    '工事先': 'constructionSite',
    '郵送先': 'mailing',
    'コミッション・紹介・保証情報': 'commissionInfo',
    'コミッション': 'commission',
    '紹介者': 'introducer',
    '紹介料': 'introductionFee',
    '受注金額': 'orderAmount',
    '粗利計算': 'grossProfit',
    '営業報告': 'salesReport',
    '工事報告': 'constructionReport',
    '建物詳細': 'constructionDetail',
    '作業者': 'worker',
    '間取図': 'floorPlan',
    '施工履歴': 'constructionHistory',
    '点検状況': 'inspection',
    'モニタリング状況': 'monitoring',
    '現場地図': 'siteMap',
    '特記事項': 'specialNotes'
  };

  /**
   * 工事報告294のフィールドコード
   */
  var FIELD_CODES = {
    billing: {
      name: '請求先ご氏名',
      contact: '担当者名',
      postalCode: '文字列__1行__7',
      address: '文字列__複数行__0',
      phone: '電話番号'
    },

    constructionSite: {
      name: '顧客名',
      postalCode: '文字列__1行__7',
      address: '現場場所',
      phone: '電話番号'
    },

    /** コミッション・紹介・保証（336 UI 準拠） */
    custom: {
      commission: 'コミッション',
      commissionPayDate: 'コミッション支払日',
      commissionSplits: [
        { amount: 'コミッション_分割1', assignee: 'コミッション_担当1' },
        { amount: 'コミッション_分割2', assignee: 'コミッション_担当2' },
        { amount: 'コミッション_分割3', assignee: 'コミッション_担当3' }
      ],
      introducer: '紹介元',
      introductionFee: '紹介料',
      introductionPayDate: '紹介料支払日',
      depositDate: '入金日',
      warrantyNo: '保証書番号',
      warrantyDate: '保証書作成日',
      reportDate: '報告書作成日',
      invoiceDate: '請求書作成日',
      mailDateInvoice: '書類郵送日_請求',
      mailDateWarranty: '書類郵送日_保証',
      mailingAddress: '文字列__複数行__1'
    },

    /** 建物詳細（旧：施工明細）工事報告294 */
    buildingDetail: {
      contractType: '_1_工事契約区分',
      pest: '_2_害虫',
      pestOther: 'その他の場合入力',
      building: '_3_建物',
      structure: '_4_建物の構造',
      structureFloors: '階建の場合のみ記入',
      area: '_5_面積',
      floorHeight: '_6_床高',
      buildingAge: '_7_築年',
      buildingType: '_8_種別',
      disinfection: '_9_消毒歴',
      disinfectionOtherYears: '他社',
      underfloor: '_10_床下',
      ventilation: '_11_換気',
      mold: '_12_カビ',
      humidity: '_13_湿気',
      waterLeak: '_14_水漏れ',
      well: '_15_井戸',
      pond: '_16_池',
      animals: '_17_動物',
      animalsDetail: '_18_動物詳細',
      negarami: '_19_ねがらみ'
    },

    /** 作業者（工事報告294 テーブル_15） */
    workers: {
      table: 'テーブル_15',
      datetime: '日時_0',
      names: '作業者_実績'
    },

    /** 画像添付 */
    images: {
      floorplan: '間取図',
      siteMap: '現場地図'
    },

    /** 特記事項（工事報告294） */
    specialNotes: '特記事項等'
  };

  /**
   * カルテ全体を生成
   *
   * @param {Object} data
   * @returns {string}
   */
  function renderKarteDashboard(data) {
    var normalizedData =
      normalizeRenderData(data);

    var karteRecord =
      normalizedData.karteRecord;

    var constructionReportRecord =
      normalizedData.constructionReportRecord;

    var estimateRecord =
      normalizedData.estimateRecord;

    var inspectionRecords =
      normalizedData.inspectionRecords;

    return (
      '<div class="karte-dashboard-wrap">' +
        renderStackJumpNav() +
        '<div class="karte-header-row">' +
          renderHeaderBlock1() +
          renderHeaderBlock2() +
          renderHeaderBlock3() +
          renderHeaderBlock4() +
        '</div>' +
        '<div class="karte-layout">' +
          renderColumnLeft(
            karteRecord,
            constructionReportRecord
          ) +
          renderColumnCenterLeft(
            karteRecord,
            estimateRecord,
            constructionReportRecord
          ) +
          renderColumn3And4(
            karteRecord,
            constructionReportRecord,
            inspectionRecords
          ) +
        '</div>' +
      '</div>'
    );
  }

  /**
   * レスポンシブ専用: 主要項目へのページ内ジャンプ
   * （デスクトップでは CSS で非表示）
   *
   * @returns {string}
   */
  function renderStackJumpNav() {
    return (
      '<nav class="karte-stack-jump" data-karte-stack="1" aria-label="主要項目へページ内ジャンプ">' +
        '<div class="karte-stack-jump-title">主要項目へページ内ジャンプ</div>' +
        '<div class="karte-stack-jump-buttons">' +
          '<button type="button" class="karte-stack-jump-btn js-karte-stack-jump" data-karte-stack-target="karte-stack-billing-code">請求コード</button>' +
          '<button type="button" class="karte-stack-jump-btn js-karte-stack-jump" data-karte-stack-target="karte-stack-billing-dates">締日・着日・支払日</button>' +
          '<button type="button" class="karte-stack-jump-btn js-karte-stack-jump" data-karte-stack-target="karte-stack-billing-status">ステータス</button>' +
        '</div>' +
      '</nav>'
    );
  }

  /**
   * renderに渡された値を正規化
   *
   * @param {Object} data
   * @returns {Object}
   */
  function normalizeRenderData(data) {
    if (
      data &&
      (
        Object.prototype.hasOwnProperty.call(
          data,
          'karteRecord'
        ) ||
        Object.prototype.hasOwnProperty.call(
          data,
          'constructionReportRecord'
        )
      )
    ) {
      return {
        karteRecord:
          data.karteRecord || {},

        constructionReportRecord:
          data.constructionReportRecord || null,

        estimateRecord:
          data.estimateRecord || null,

        inspectionRecords:
          Array.isArray(data.inspectionRecords)
            ? data.inspectionRecords
            : []
      };
    }

    /**
     * 旧形式との互換用
     */
    return {
      karteRecord:
        data || {},

      constructionReportRecord:
        null,

      estimateRecord:
        null,

      inspectionRecords:
        []
    };
  }

  /**
   * 左列
   *
   * @param {Object} karteRecord
   * @param {Object|null} constructionReportRecord
   * @returns {string}
   */
  function renderColumnLeft(
    karteRecord,
    constructionReportRecord
  ) {
    return (
      '<div class="karte-column">' +
        renderBlock(
          '請求先',
          renderBillingDestination(constructionReportRecord),
          '',
          true
        ) +
        renderBlock(
          '工事先',
          renderConstructionSite(constructionReportRecord),
          '',
          true
        ) +
        renderBlock(
          '郵送先',
          renderMailingAddress(constructionReportRecord),
          '',
          true
        ) +
        '<div class="karte-blue-section" data-karte-stack="11" id="karte-stack-commissionInfo">' +
          renderCommissionInfo(constructionReportRecord) +
        '</div>' +
      '</div>'
    );
  }

  /**
   * 最上段ヘッダー: 請求コード
   * （4ブロック＋隙間。各セル均等幅は CSS、右端は建物詳細に JS 同期）
   *
   * @returns {string}
   */
  function renderHeaderBlock1() {
    return (
      '<div class="karte-info-strip karte-info-strip--1col" data-karte-stack="2" id="karte-stack-billing-strip">' +
        '<div class="karte-info-strip-row karte-info-strip-row--title">' +
          '<div class="karte-info-strip-cell" id="karte-stack-billing-code">請求コード</div>' +
        '</div>' +
        '<div class="karte-info-strip-row karte-info-strip-row--value">' +
          '<div class="karte-info-strip-cell">' +
            escapeHtml('INV-2026-0042') +
          '</div>' +
        '</div>' +
      '</div>'
    );
  }

  /**
   * 最上段ヘッダー: 締日・着日・支払日・ステータス
   *
   * @returns {string}
   */
  function renderHeaderBlock2() {
    return (
      '<div class="karte-info-strip karte-info-strip--4col">' +
        '<div class="karte-info-strip-row karte-info-strip-row--title">' +
          '<div class="karte-info-strip-cell" id="karte-stack-billing-dates">締日</div>' +
          '<div class="karte-info-strip-cell">着日</div>' +
          '<div class="karte-info-strip-cell">支払日</div>' +
          '<div class="karte-info-strip-cell" id="karte-stack-billing-status">ステータス</div>' +
        '</div>' +
        '<div class="karte-info-strip-row karte-info-strip-row--value">' +
          '<div class="karte-info-strip-cell">' +
            escapeHtml('2026/03/31') +
          '</div>' +
          '<div class="karte-info-strip-cell">' +
            escapeHtml('2026/04/01') +
          '</div>' +
          '<div class="karte-info-strip-cell">' +
            escapeHtml('2026/04/30') +
          '</div>' +
          '<div class="karte-info-strip-cell">' +
            '<span class="status-badge">請求済</span>' +
          '</div>' +
        '</div>' +
      '</div>'
    );
  }

  /**
   * 最上段ヘッダー: 担当営業・受注日
   *
   * @returns {string}
   */
  function renderHeaderBlock3() {
    return (
      '<div class="karte-info-strip karte-info-strip--2col" data-karte-stack="6" id="karte-stack-sales-order">' +
        '<div class="karte-info-strip-row karte-info-strip-row--title">' +
          '<div class="karte-info-strip-cell">担当営業</div>' +
          '<div class="karte-info-strip-cell">受注日</div>' +
        '</div>' +
        '<div class="karte-info-strip-row karte-info-strip-row--value">' +
          '<div class="karte-info-strip-cell">' +
            escapeHtml('山田 太郎') +
          '</div>' +
          '<div class="karte-info-strip-cell">' +
            escapeHtml('2026/02/15') +
          '</div>' +
        '</div>' +
      '</div>'
    );
  }

  /**
   * 最上段ヘッダー: 着工日・完了日
   *
   * @returns {string}
   */
  function renderHeaderBlock4() {
    return (
      '<div class="karte-info-strip karte-info-strip--2col" data-karte-stack="7" id="karte-stack-construction-dates">' +
        '<div class="karte-info-strip-row karte-info-strip-row--title">' +
          '<div class="karte-info-strip-cell">着工日</div>' +
          '<div class="karte-info-strip-cell">完了日</div>' +
        '</div>' +
        '<div class="karte-info-strip-row karte-info-strip-row--value">' +
          '<div class="karte-info-strip-cell">' +
            escapeHtml('2026/03/01') +
          '</div>' +
          '<div class="karte-info-strip-cell">' +
            escapeHtml('2026/03/05') +
          '</div>' +
        '</div>' +
      '</div>'
    );
  }

  /**
   * 保証・紹介・コミッション（336 UI: 青枠・並び順）
   * 保証書作成日 / 保証書番号 / コミッション は最大3件の「値(担当者)」表示
   *
   * @param {Object|null} constructionReportRecord
   * @returns {string}
   */
  function renderCommissionInfo(constructionReportRecord) {
    var record = constructionReportRecord;
    var getVal = function (code) {
      return record ? getFieldValue(record, code) : '';
    };

    return (
      renderMiniRowWithLink(
        '保証書作成日',
        formatMultiValueAssigneeDisplay(
          getMultiValueAssigneePairs(record, 'warrantyDate'),
          getVal(FIELD_CODES.custom.warrantyDate)
        ),
        false,
        { shrinkFit: true }
      ) +
      renderMiniRowWithLink(
        '保証書番号',
        formatMultiValueAssigneeDisplay(
          getMultiValueAssigneePairs(record, 'warrantyNo'),
          getVal(FIELD_CODES.custom.warrantyNo)
        ),
        false,
        { shrinkFit: true }
      ) +
      renderMiniRowWithLink(
        '報告書作成日',
        getVal(FIELD_CODES.custom.reportDate),
        false
      ) +
      renderMiniRowWithLink(
        '請求書作成日',
        getVal(FIELD_CODES.custom.invoiceDate),
        false
      ) +
      renderMiniRowWithLink(
        '保証書郵送日',
        getVal(FIELD_CODES.custom.mailDateWarranty),
        false
      ) +
      renderMiniRowWithLink(
        '請求書郵送日',
        getVal(FIELD_CODES.custom.mailDateInvoice),
        false
      ) +
      renderMiniRowWithLink(
        '入金日',
        getVal(FIELD_CODES.custom.depositDate),
        false
      ) +
      renderMiniRowWithLink(
        '紹介者',
        getVal(FIELD_CODES.custom.introducer),
        true
      ) +
      renderMiniRowWithLink(
        '紹介料',
        getVal(FIELD_CODES.custom.introductionFee),
        true
      ) +
      renderMiniRowWithLink(
        '紹介料支払日',
        getVal(FIELD_CODES.custom.introductionPayDate),
        false
      ) +
      renderMiniRowWithLink(
        'コミッション',
        formatMultiValueAssigneeDisplay(
          getMultiValueAssigneePairs(record, 'commission'),
          getVal(FIELD_CODES.custom.commission)
        ),
        true,
        { shrinkFit: true }
      ) +
      renderMiniRowWithLink(
        'コミッション支払日',
        getVal(FIELD_CODES.custom.commissionPayDate),
        false
      )
    );
  }

  /**
   * 保証書作成日 / 保証書番号 / コミッション の複数値＋営業担当（最大3件）
   *
   * コミッションは 294 の分割フィールドから取得。
   * 保証書作成日・保証書番号の紐付けは後続指示待ち。
   *
   * @param {Object|null} record
   * @param {'warrantyDate'|'warrantyNo'|'commission'} kind
   * @returns {Array<{value:string,assignee:string}>}
   */
  function getMultiValueAssigneePairs(record, kind) {
    if (!record) return [];

    if (kind === 'commission') {
      var defs = FIELD_CODES.custom.commissionSplits || [];
      return defs
        .map(function (def) {
          var amount = getFieldValue(record, def.amount);
          var assignee = getUserSelectNames(record, def.assignee);
          if (amount) {
            amount = formatAmount(amount) || amount;
          }
          return { value: amount, assignee: assignee };
        })
        .filter(function (pair) {
          return Boolean(pair.value || pair.assignee);
        });
    }

    // TODO: warrantyDate / warrantyNo の反映箇所は後に指示予定
    return [];
  }

  /**
   * ユーザー選択フィールドの表示名を「、」区切りで取得
   *
   * @param {Object|null} record
   * @param {string} fieldCode
   * @returns {string}
   */
  function getUserSelectNames(record, fieldCode) {
    if (
      !record ||
      !record[fieldCode] ||
      record[fieldCode].value == null
    ) {
      return '';
    }

    var value = record[fieldCode].value;
    if (!Array.isArray(value)) {
      return String(value).trim();
    }

    return value
      .map(function (user) {
        if (!user) return '';
        if (typeof user === 'object') {
          return user.name || user.code || '';
        }
        return String(user);
      })
      .filter(Boolean)
      .join('、')
      .trim();
  }

  /**
   * 「値(担当者名)」をカンマ区切りで整形（最大3件）
   * pairs が空のときは fallbackValue をそのまま使う
   *
   * @param {Array<{value:string,assignee:string}>} pairs
   * @param {string} fallbackValue
   * @returns {string}
   */
  function formatMultiValueAssigneeDisplay(pairs, fallbackValue) {
    var list = Array.isArray(pairs) ? pairs.slice(0, 3) : [];
    var parts = list
      .map(function (pair) {
        if (!pair) return '';
        var value = String(pair.value == null ? '' : pair.value).trim();
        var assignee = String(
          pair.assignee == null ? '' : pair.assignee
        ).trim();
        if (!value && !assignee) return '';
        if (value && assignee) return value + '(' + assignee + ')';
        if (value) return value;
        return '(' + assignee + ')';
      })
      .filter(Boolean);

    if (parts.length) {
      return parts.join(', ');
    }

    return fallbackValue == null ? '' : String(fallbackValue).trim();
  }

  /**
   * 特記事項ブロックを生成
   * 工事報告294の「特記事項等」を表示
   *
   * @param {Object|null} record
   * @returns {string}
   */
  function renderSpecialNotes(record) {
    if (!record) {
      return (
        '<p class="placeholder-text">' +
          '未登録' +
        '</p>'
      );
    }

    var notes =
      getFieldValue(
        record,
        FIELD_CODES.specialNotes
      );

    if (!notes) {
      return (
        '<p class="placeholder-text">' +
          '未登録' +
        '</p>'
      );
    }

    return (
      '<p class="notes-text">' +
        escapeHtml(notes).replace(
          /\r?\n/g,
          '<br>'
        ) +
      '</p>'
    );
  }

  /**
   * 郵送先ブロックを生成
   * 工事報告294の「文字列__複数行__1」を表示
   * 入力がなければプレースホルダを表示
   *
   * @param {Object|null} record
   * @returns {string}
   */
  function renderMailingAddress(record) {
    if (!record) {
      return (
        '<p class="placeholder-text">' +
          '別住所への郵送時のみ表示' +
        '</p>'
      );
    }

    var mailingAddress =
      getFieldValue(
        record,
        FIELD_CODES.custom.mailingAddress
      );

    if (!mailingAddress) {
      return (
        '<p class="placeholder-text">' +
          '別住所への郵送時のみ表示' +
        '</p>'
      );
    }

    return renderMiniRow(
      '郵送先住所',
      mailingAddress,
      true
    );
  }

  /**
   * 請求先ブロックを生成
   *
   * @param {Object|null} record
   * @returns {string}
   */
  function renderBillingDestination(record) {
    if (!record) {
      return renderMissingRecordMessage();
    }

    var contactName =
      getFieldValue(
        record,
        FIELD_CODES.billing.contact
      );

    return (
      renderMiniRow(
        '請求先ご氏名',

        getFieldValue(
          record,
          FIELD_CODES.billing.name
        )
      ) +

      /**
       * 建設業者担当者名は、
       * 値がある場合のみ表示
       */
      (
        contactName
          ? renderMiniRow(
              '建設業者担当者名',
              contactName
            )
          : ''
      ) +

      renderMiniRow(
        '郵便番号',

        getFieldValue(
          record,
          FIELD_CODES.billing.postalCode
        )
      ) +

      renderMiniRow(
        '住所',

        getFieldValue(
          record,
          FIELD_CODES.billing.address
        ),

        true
      ) +

      renderMiniRow(
        '電話番号',

        getFieldValue(
          record,
          FIELD_CODES.billing.phone
        )
      )
    );
  }

  /**
   * 工事先ブロックを生成
   *
   * @param {Object|null} record
   * @returns {string}
   */
  function renderConstructionSite(record) {
    if (!record) {
      return renderMissingRecordMessage();
    }

    return (
      renderMiniRow(
        '工事先ご氏名',

        getFieldValue(
          record,
          FIELD_CODES.constructionSite.name
        )
      ) +

      renderMiniRow(
        '郵便番号',

        getFieldValue(
          record,
          FIELD_CODES.constructionSite.postalCode
        )
      ) +

      renderMiniRow(
        '住所',

        getFieldValue(
          record,
          FIELD_CODES.constructionSite.address
        ),

        true
      ) +

      renderMiniRow(
        '電話番号',

        getFieldValue(
          record,
          FIELD_CODES.constructionSite.phone
        )
      )
    );
  }

  /**
   * 工事報告レコードが取得できなかった場合
   *
   * @returns {string}
   */
  function renderMissingRecordMessage() {
    return (
      '<div class="mini-row">' +
        '<span class="mini-row-label">' +
          '情報' +
        '</span>' +
        '<span class="mini-row-value">' +
          '未登録' +
        '</span>' +
      '</div>'
    );
  }

  /**
   * 1項目分のHTMLを生成
   *
   * @param {string} label
   * @param {*} value
   * @param {boolean|Object} [preserveLineBreaksOrOptions]
   * @param {Object} [options]
   * @returns {string}
   */
  function renderMiniRow(
    label,
    value,
    preserveLineBreaksOrOptions,
    options
  ) {
    var preserveLineBreaks = false;
    var opts = options || {};

    if (
      preserveLineBreaksOrOptions &&
      typeof preserveLineBreaksOrOptions === 'object'
    ) {
      opts = preserveLineBreaksOrOptions;
    } else {
      preserveLineBreaks = !!preserveLineBreaksOrOptions;
    }

    var normalizedValue =
      value == null ||
      String(value).trim() === ''
        ? '未登録'
        : String(value).trim();

    var valueHtml =
      escapeHtml(normalizedValue);

    if (preserveLineBreaks) {
      valueHtml =
        valueHtml.replace(
          /\r?\n/g,
          '<br>'
        );
    }

    var labelClass =
      'mini-row-label' +
      (opts.shrinkFitLabel
        ? ' mini-row-label--shrink-fit'
        : '');

    return (
      '<div class="mini-row">' +
        '<span class="' + labelClass + '">' +
          escapeHtml(label) +
        '</span>' +

        '<span class="mini-row-value">' +
          valueHtml +
        '</span>' +
      '</div>'
    );
  }

  /**
   * 行右端に工事報告リンク（青アイコン）付きの1項目
   * 332 UI（pc-detail-mykarte）準拠
   *
   * @param {string} label
   * @param {*} value
   * @param {boolean} hasLink
   * @param {{shrinkFit?:boolean}} [options]
   * @returns {string}
   */
  function renderMiniRowWithLink(label, value, hasLink, options) {
    var opts = options || {};
    var normalizedValue =
      value == null || String(value).trim() === ''
        ? '未登録'
        : String(value).trim();

    var valueHtml = escapeHtml(normalizedValue);
    var linkHtml = hasLink
      ? renderConstructionReportLink(label)
      : '';
    var valueClass =
      'mini-row-value' +
      (opts.shrinkFit ? ' mini-row-value--shrink-fit' : '');

    return (
      '<div class="mini-row mini-row--with-link">' +
        '<span class="mini-row-label">' +
          escapeHtml(label) +
        '</span>' +
        '<span class="' + valueClass + '">' +
          valueHtml +
        '</span>' +
        linkHtml +
      '</div>'
    );
  }

  /**
   * 中央左列
   *
   * @param {Object} record
   * @param {Object|null} estimateRecord
   * @param {Object|null} constructionReportRecord
   * @returns {string}
   */
  function renderColumnCenterLeft(record, estimateRecord, constructionReportRecord) {
    return (
      '<div class="karte-column karte-column--center-left">' +

        renderBlock(
          '受注金額',
          renderOrderAmount(estimateRecord),
          'block-body--order-amount',
          'estimate',
          '※見積書から転記'
        ) +

        renderBlock(
          '粗利計算',
          renderGrossProfit(constructionReportRecord),
          'block-body--gross-profit',
          true
        ) +

        renderBlock(
          '営業報告',

          '<p class="placeholder-text">' +
            '顧客よりしろあり防除工事の見積依頼あり。' +
            '現地調査済み。受注見込み高。' +
          '</p>',

          'block-body--sales-report',

          true,

          PLACEHOLDER_IMAGE_NOTE,

          true
        ) +

        renderBlock(
          '工事報告',

          '<p class="placeholder-text">' +
            '施工完了。薬剤散布・外周処理実施。' +
            'お客様立会いのもと確認済み。' +
          '</p>',

          'block-body--construction-report',

          true,

          PLACEHOLDER_IMAGE_NOTE,

          true
        ) +

      '</div>'
    );
  }

  /**
   * 受注金額ブロック（見積289）
   *
   * @param {Object|null} estimateRecord
   * @returns {string}
   */
  function renderOrderAmount(estimateRecord) {
    if (!estimateRecord) {
      return (
        '<p class="placeholder-text">' +
          '対応する見積がありません' +
        '</p>'
      );
    }

    var tableField = estimateRecord['見積項目_T'];
    var tableRows =
      tableField && Array.isArray(tableField.value)
        ? tableField.value
        : [];

    var lineHtml = tableRows.map(function (row) {
      var values = row && row.value ? row.value : {};
      var productName = getSubtableFieldValue(values, '商品名_見積_inT_js');
      var quantity = getSubtableFieldValue(values, '数量_見積_inT_js');
      var unit = getSubtableFieldValue(values, '単位_見積_inT_js');
      var unitPrice = formatAmount(getSubtableFieldValue(values, '単価_見積_inT_js'));
      var amount = formatAmount(getSubtableFieldValue(values, '小計_見積_inT'));

      return (
        '<div class="order-line">' +
          '<div class="order-line-name">' +
            '【' + escapeHtml(productName) + '】' +
          '</div>' +
          '<div class="order-line-detail">' +
            '<span class="order-line-calc">' +
              escapeHtml(quantity) +
              (unit ? ' ' + escapeHtml(unit) : '') +
              ' × ' + escapeHtml(unitPrice) + ' 円' +
            '</span>' +
            '<span class="order-line-amount">' +
              escapeHtml(amount) + ' 円' +
            '</span>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    if (!lineHtml) {
      lineHtml =
        '<p class="placeholder-text">' +
          '見積項目がありません' +
        '</p>';
    }

    return (
      '<div class="order-amount-lines">' +
        lineHtml +
      '</div>' +
      '<div class="order-amount-totals">' +
        renderOrderAmountTotalRow(
          'お値引き',
          getFieldValue(estimateRecord, 'お値引き_その他_js')
        ) +
        renderOrderAmountTotalRow(
          '調整金',
          getFieldValue(estimateRecord, '調整金_js')
        ) +
        renderOrderAmountTotalRow(
          '税抜金額',
          getFieldValue(estimateRecord, '合計')
        ) +
        renderOrderAmountTotalRow(
          '消費税',
          getFieldValue(estimateRecord, '消費税')
        ) +
        renderOrderAmountTotalRow(
          '税込み金額',
          getFieldValue(estimateRecord, '税込み金額')
        ) +
      '</div>'
    );
  }

  /**
   * 受注金額の合計行
   *
   * @param {string} label
   * @param {string} rawValue
   * @returns {string}
   */
  function renderOrderAmountTotalRow(label, rawValue) {
    var formattedVal = formatAmount(rawValue);
    return (
      '<div class="order-total-row">' +
        '<span class="order-total-label">' +
          escapeHtml(label) +
        '</span>' +
        '<span class="order-total-amount">' +
          escapeHtml(formattedVal ? formattedVal : '0') + ' 円' +
        '</span>' +
      '</div>'
    );
  }

  /**
   * サブテーブル内フィールド値
   *
   * @param {Object} rowValues
   * @param {string} fieldCode
   * @returns {string}
   */
  function getSubtableFieldValue(rowValues, fieldCode) {
    if (!rowValues || !rowValues[fieldCode] || rowValues[fieldCode].value == null) {
      return '';
    }
    return String(rowValues[fieldCode].value).trim();
  }

  /**
   * 金額表示用（カンマ区切り）
   *
   * @param {string|number} value
   * @returns {string}
   */
  function formatAmount(value) {
    if (value == null || String(value).trim() === '') {
      return '';
    }
    var normalized = String(value).replace(/,/g, '').trim();
    var number = Number(normalized);
    if (!Number.isFinite(number)) {
      return String(value).trim();
    }
    // 金額は円未満を丸めて表示（粗利CALCの端数ゆれを抑える）
    return Math.round(number).toLocaleString('ja-JP');
  }

  var GROSS_PROFIT_COST_ITEMS = [
    { label: '紹介料', type: 'field', code: '数値_28' },
    { label: '交通費', type: 'field', code: '数値_29' },
    // 工事報告の粗利計算（計算_28/30）は実績側 _T2 の小計を参照
    { label: '諸雑費', type: 'subtable', table: '材料費計算_T2', subtotal: '計算_34' },
    { label: '人件費', type: 'subtable', table: '人件費計算_T2', subtotal: '計算_35' },
    { label: '薬剤代', type: 'subtable', table: '薬剤代計算_T2', subtotal: '計算_36' },
    { label: '保険代', type: 'subtable', table: '保険代計算_T2', subtotal: '計算_37' },
    { label: '車代', type: 'subtable', table: '車代計算_T2', subtotal: '計算_38' },
    { label: 'ベイトシステム代', type: 'subtable', table: 'ベイトシステム代計算_T2', subtotal: '計算_39' },
    { label: '付属手当', type: 'subtable', table: '付属手当計算_T2', subtotal: '計算_1' }
  ];

  /** 粗利ブロック用: 未入力は 0 表示 */
  function formatAmountOrZero(value) {
    var formatted = formatAmount(value);
    return formatted === '' ? '0' : formatted;
  }

  /** 粗利ブロック用: 未入力は 0% 表示 */
  function formatPercentOrZero(value) {
    var formatted = formatPercent(value);
    return formatted === '' ? '0%' : formatted;
  }

  /**
   * 金額が 0 / 空 / 未入力か
   *
   * @param {*} value
   * @returns {boolean}
   */
  function isZeroAmount(value) {
    if (value == null || value === '') {
      return true;
    }
    var number = Number(String(value).replace(/,/g, '').trim());
    return !Number.isFinite(number) || number === 0;
  }

  /**
   * コミッション率_js を「4%」形式に整形（空なら空文字）
   *
   * @param {string} value
   * @returns {string}
   */
  function formatCommissionRateSuffix(value) {
    var text = value == null ? '' : String(value).trim();
    if (!text) {
      return '';
    }
    if (/%$/.test(text)) {
      return text;
    }
    return text + '%';
  }

  /**
   * 粗利経費1件の生値を取得
   *
   * @param {Object} record
   * @param {Object} item
   * @returns {string}
   */
  function getGrossProfitCostRawValue(record, item) {
    if (item.type === 'field') {
      return getFieldValue(record, item.code);
    }
    return sumSubtableField(record, item.table, item.subtotal);
  }

  /**
   * 粗利計算ブロック（工事報告294）
   * コミッションは売上列（付属手当の左隣）に表示
   * 値が 0 の経費欄は省略して上に詰める
   *
   * @param {Object|null} constructionReportRecord
   * @returns {string}
   */
  function renderGrossProfit(constructionReportRecord) {
    if (!constructionReportRecord) {
      return (
        '<p class="placeholder-text">' +
          '対応する工事報告がありません' +
        '</p>'
      );
    }

    var commissionRaw = getFieldValue(constructionReportRecord, 'コミッション');
    var commissionFooterHtml = '';
    if (!isZeroAmount(commissionRaw)) {
      var commissionLabel = 'コミッション';
      var rateSuffix = formatCommissionRateSuffix(
        getFieldValue(constructionReportRecord, 'コミッション率_js')
      );
      if (rateSuffix) {
        commissionLabel = commissionLabel + ' ' + rateSuffix;
      }
      commissionFooterHtml =
        '<div class="gross-profit-col-footer">' +
          renderGrossProfitItem(
            commissionLabel,
            formatAmountOrZero(commissionRaw)
          ) +
        '</div>';
    }

    var costItemsHtml = GROSS_PROFIT_COST_ITEMS.map(function (item) {
      var rawValue = getGrossProfitCostRawValue(
        constructionReportRecord,
        item
      );
      if (isZeroAmount(rawValue)) {
        return '';
      }
      return renderGrossProfitItem(
        item.label,
        formatAmountOrZero(rawValue)
      );
    }).join('');

    return (
      '<div class="gross-profit-layout">' +
        '<div class="gross-profit-col gross-profit-col--sales">' +
          '<div class="gross-profit-col-main">' +
            renderGrossProfitItem(
              '売上（税抜）',
              formatAmountOrZero(getFieldValue(constructionReportRecord, '計算_25'))
            ) +
          '</div>' +
          commissionFooterHtml +
        '</div>' +
        '<div class="gross-profit-col gross-profit-col--op" aria-hidden="true">−</div>' +
        '<div class="gross-profit-col gross-profit-col--costs">' +
          costItemsHtml +
        '</div>' +
        '<div class="gross-profit-col gross-profit-col--op" aria-hidden="true">=</div>' +
        '<div class="gross-profit-col gross-profit-col--result">' +
          '<div class="gross-profit-col-main">' +
            renderGrossProfitItem(
              '粗利益',
              formatAmountOrZero(getFieldValue(constructionReportRecord, '計算_32'))
            ) +
          '</div>' +
          '<div class="gross-profit-col-footer">' +
            renderGrossProfitItem(
              '粗利率',
              formatPercentOrZero(getFieldValue(constructionReportRecord, '計算_33'))
            ) +
          '</div>' +
        '</div>' +
      '</div>'
    );
  }

  /**
   * 粗利計算の1項目（ラベル＋枠付き値）
   *
   * @param {string} label
   * @param {string} displayValue
   * @returns {string}
   */
  function renderGrossProfitItem(label, displayValue) {
    return (
      '<div class="gross-profit-item">' +
        '<div class="gross-profit-label">' +
          escapeHtml(label) +
        '</div>' +
        '<div class="gross-profit-value">' +
          escapeHtml(displayValue) +
        '</div>' +
      '</div>'
    );
  }

  /**
   * サブテーブル内の計算列を合計
   *
   * @param {Object} record
   * @param {string} tableCode
   * @param {string} fieldCode
   * @returns {string|number}
   */
  function sumSubtableField(record, tableCode, fieldCode) {
    var tableField = record && record[tableCode];
    var rows =
      tableField && Array.isArray(tableField.value)
        ? tableField.value
        : [];

    var total = 0;
    var hasValue = false;

    rows.forEach(function (row) {
      var raw = row && row.value && row.value[fieldCode]
        ? row.value[fieldCode].value
        : '';

      if (raw === '' || raw == null) {
        return;
      }

      var number = Number(String(raw).replace(/,/g, ''));
      if (!Number.isFinite(number)) {
        return;
      }

      total += number;
      hasValue = true;
    });

    return hasValue ? total : '';
  }

  /**
   * 粗利率表示
   *
   * @param {string|number} value
   * @returns {string}
   */
  function formatPercent(value) {
    if (value == null || String(value).trim() === '') {
      return '';
    }

    var normalized = String(value).trim();
    if (normalized.indexOf('%') !== -1) {
      return normalized;
    }

    var number = Number(normalized.replace(/,/g, ''));
    if (!Number.isFinite(number)) {
      return normalized;
    }

    return (
      (Math.round(number * 100) / 100).toLocaleString('ja-JP', {
        maximumFractionDigits: 2
      }) + '%'
    );
  }

  /**
   * 建物詳細ブロックを生成（旧：施工明細）
   * 工事報告294の _1_〜_5_ ＋ _6_〜_19_ / 他社 を表示
   *
   * @param {Object|null} record
   * @returns {string}
   */
  function renderBuildingDetails(record) {
    var codes = FIELD_CODES.buildingDetail;

    var pestValue = appendExtraWithUnit(
      getCheckedValuesJoined(record, codes.pest),
      getFieldValue(record, codes.pestOther),
      ''
    );

    var structureValue = appendExtraWithUnit(
      getCheckedValuesJoined(record, codes.structure),
      getFieldValue(record, codes.structureFloors),
      '階建'
    );

    var floorHeight = getFieldValue(record, codes.floorHeight);
    var buildingAge = getFieldValue(record, codes.buildingAge);
    var buildingType = getCheckedOrTextValue(record, codes.buildingType);

    var disinfection = getCheckedOrTextValue(record, codes.disinfection);
    var disinfectionOtherYears = getFieldValue(
      record,
      codes.disinfectionOtherYears
    );
    var disinfectionValue = joinDisplayParts([
      disinfection,
      disinfectionOtherYears
        ? '他社' + disinfectionOtherYears + '年前'
        : ''
    ], ' ');

    var animals = getCheckedOrTextValue(record, codes.animals);
    var animalsDetail = getCheckedOrTextValue(record, codes.animalsDetail);
    var animalsValue = animals;
    if (animalsDetail) {
      animalsValue = animals
        ? animals + '（' + animalsDetail + '）'
        : animalsDetail;
    }

    return (
      renderMiniRow(
        '1.工事（契約）の区分',
        getCheckedValuesJoined(record, codes.contractType)
      ) +
      renderMiniRow('2.害虫', pestValue) +
      renderMiniRow(
        '3.建物',
        getCheckedValuesJoined(record, codes.building)
      ) +
      renderMiniRow('4.建物の構造', structureValue) +
      renderMiniRow(
        '5.面積',
        appendExtraWithUnit(
          '',
          getCheckedValuesJoined(record, codes.area) ||
            getFieldValue(record, codes.area),
          '㎡'
        )
      ) +
      renderMiniRow(
        '6.床高',
        floorHeight ? floorHeight + 'cm' : ''
      ) +
      renderMiniRow(
        '7.築年',
        buildingAge ? buildingAge + '年' : ''
      ) +
      renderMiniRow('8.種別', buildingType) +
      renderMiniRow('9.消毒歴', disinfectionValue) +
      renderMiniRow(
        '10.床下',
        getCheckedOrTextValue(record, codes.underfloor)
      ) +
      renderMiniRow(
        '11.換気',
        getCheckedOrTextValue(record, codes.ventilation)
      ) +
      renderMiniRow(
        '12.カビ',
        getCheckedOrTextValue(record, codes.mold)
      ) +
      renderMiniRow(
        '13.湿気',
        getCheckedOrTextValue(record, codes.humidity)
      ) +
      renderMiniRow(
        '14.水漏れ',
        getCheckedOrTextValue(record, codes.waterLeak)
      ) +
      renderMiniRow(
        '15.井戸',
        getCheckedOrTextValue(record, codes.well)
      ) +
      renderMiniRow(
        '16.池',
        getCheckedOrTextValue(record, codes.pond)
      ) +
      renderMiniRow('17.動物', animalsValue) +
      renderMiniRow(
        '19.ねがらみ',
        getCheckedOrTextValue(record, codes.negarami)
      )
    );
  }

  /**
   * 表示用パーツを結合（空要素を除く）
   *
   * @param {Array<string>} parts
   * @param {string} separator
   * @returns {string}
   */
  function joinDisplayParts(parts, separator) {
    return (parts || [])
      .map(function (part) {
        return part == null ? '' : String(part).trim();
      })
      .filter(Boolean)
      .join(separator || ' / ');
  }

  /**
   * チェックボックス／ドロップダウン／文字列をまとめて取得
   *
   * @param {Object|null} record
   * @param {string} fieldCode
   * @returns {string}
   */
  function getCheckedOrTextValue(record, fieldCode) {
    return (
      getCheckedValuesJoined(record, fieldCode) ||
      getFieldValue(record, fieldCode)
    );
  }

  /**
   * チェック値の右隣に追加フィールド（値＋単位）を連結
   *
   * @param {string} mainValue
   * @param {string} extraValue
   * @param {string} unit
   * @returns {string}
   */
  function appendExtraWithUnit(mainValue, extraValue, unit) {
    var extra =
      extraValue == null
        ? ''
        : String(extraValue).trim();

    if (!extra) {
      return mainValue || '';
    }

    var extraText =
      unit
        ? extra + unit
        : extra;

    if (!mainValue) {
      return extraText;
    }

    return mainValue + ' ' + extraText;
  }

  /**
   * チェックボックス等の選択値をカンマ区切りで取得
   *
   * @param {Object|null} record
   * @param {string} fieldCode
   * @returns {string}
   */
  function getCheckedValuesJoined(record, fieldCode) {
    if (
      !record ||
      !record[fieldCode] ||
      record[fieldCode].value == null
    ) {
      return '';
    }

    var value = record[fieldCode].value;

    if (Array.isArray(value)) {
      return value
        .map(function (item) {
          if (item && typeof item === 'object') {
            return item.name || item.code || item.value || '';
          }
          return item == null ? '' : String(item);
        })
        .filter(Boolean)
        .join(', ')
        .trim();
    }

    return String(value).trim();
  }

  /**
   * 作業者ブロックを生成
   * 工事報告294 テーブル_15 の 日時_0 / 作業者_実績 を行表示
   *
   * @param {Object|null} record
   * @returns {string}
   */
  function renderWorkers(record) {
    var rows = getWorkResultRows(record);

    if (!rows.length) {
      return (
        '<p class="placeholder-text">' +
          '作業者の登録はありません' +
        '</p>'
      );
    }

    var rowsHtml = rows
      .map(function (row) {
        return (
          '<div class="karte-workers-row">' +
            '<span class="karte-workers-datetime">' +
              escapeHtml(row.datetime || '—') +
            '</span>' +
            '<span class="karte-workers-names">' +
              escapeHtml(row.names || '—') +
            '</span>' +
          '</div>'
        );
      })
      .join('');

    return (
      '<div class="karte-workers">' +
        '<div class="karte-workers-head">' +
          '<span class="karte-workers-datetime">日時</span>' +
          '<span class="karte-workers-names">作業者</span>' +
        '</div>' +
        rowsHtml +
      '</div>'
    );
  }

  /**
   * テーブル_15 から日時・作業者の行配列を取得
   *
   * @param {Object|null} record
   * @returns {Array<{datetime:string,names:string}>}
   */
  function getWorkResultRows(record) {
    var tableCode = FIELD_CODES.workers.table;
    if (
      !record ||
      !record[tableCode] ||
      !Array.isArray(record[tableCode].value)
    ) {
      return [];
    }

    return record[tableCode].value
      .map(function (row) {
        var fields = (row && row.value) || {};
        var datetimeField = fields[FIELD_CODES.workers.datetime];
        var namesField = fields[FIELD_CODES.workers.names];
        var datetime = formatDateTimeSlash(
          datetimeField && datetimeField.value
        );
        var names = formatMultiSelectValue(
          namesField && namesField.value
        );
        return { datetime: datetime, names: names };
      })
      .filter(function (row) {
        return Boolean(row.datetime || row.names);
      });
  }

  /**
   * 複数選択値を「、」区切り文字列に
   *
   * @param {*} value
   * @returns {string}
   */
  function formatMultiSelectValue(value) {
    if (value == null) {
      return '';
    }
    if (Array.isArray(value)) {
      return value
        .map(function (item) {
          if (item && typeof item === 'object') {
            return item.name || item.code || item.value || '';
          }
          return item == null ? '' : String(item);
        })
        .filter(Boolean)
        .join('、')
        .trim();
    }
    return String(value).trim();
  }

  /**
   * DATETIME を YYYY/MM/DD HH:mm 形式に
   *
   * @param {*} value
   * @returns {string}
   */
  function formatDateTimeSlash(value) {
    if (!value) {
      return '';
    }
    var text = String(value).trim();
    var match = text.match(
      /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/
    );
    if (match) {
      return (
        match[1] +
        '/' +
        match[2] +
        '/' +
        match[3] +
        ' ' +
        match[4] +
        ':' +
        match[5]
      );
    }
    return formatDateSlash(text);
  }

  /**
   * 中央右＋右列（336 UI: 上段2分割＋間取図ワイド＋特記事項）
   * 中身は337既存の描画関数を利用
   *
   * @param {Object} record
   * @param {Object|null} constructionReportRecord
   * @param {Array<Object>} inspectionRecords
   * @returns {string}
   */
  function renderColumn3And4(
    record,
    constructionReportRecord,
    inspectionRecords
  ) {
    return (
      '<div class="karte-column-span2">' +
        '<div class="karte-split-top">' +
          '<div class="karte-column-sub karte-column-sub--center-right">' +
            renderBlock(
              '建物詳細',
              renderBuildingDetails(constructionReportRecord),
              'block-body--building-detail',
              true
            ) +
            renderBlock(
              '作業者',
              renderWorkers(constructionReportRecord),
              'block-body--workers',
              true
            ) +
          '</div>' +
          '<div class="karte-column-sub karte-column-sub--right">' +
            renderBlock(
              '施工履歴',
              renderConstructionHistory(),
              'block-body--history',
              true,
              PLACEHOLDER_IMAGE_NOTE,
              true
            ) +
            renderBlock(
              '点検状況',
              renderInspectionStatus(inspectionRecords),
              'block-body--inspection',
              'inspection',
              '※最新1件のみ表示'
            ) +
            renderBlock(
              'モニタリング状況',
              renderMonitoringStatus(inspectionRecords),
              'block-body--monitoring',
              'inspection',
              '※最新1件のみ表示'
            ) +
            renderBlock(
              '現場地図',
              renderFileImages(
                constructionReportRecord,
                FIELD_CODES.images.siteMap,
                '現場地図未登録'
              ),
              'block-body--map block-body--map-small',
              true,
              '※表示は小さめ'
            ) +
          '</div>' +
        '</div>' +
        renderBlock(
          '間取図',
          renderFileImages(
            constructionReportRecord,
            FIELD_CODES.images.floorplan,
            '間取図未登録'
          ),
          'block-body--floorplan block-body--floorplan-large',
          true
        ) +
        renderBlock(
          '特記事項',
          renderSpecialNotes(constructionReportRecord),
          'block-body--notes',
          true
        ) +
      '</div>'
    );
  }

  /**
   * ファイル（画像）フィールドを表示
   * クリックで拡大できるボタン形式
   *
   * @param {Object|null} record
   * @param {string} fieldCode
   * @param {string} emptyText
   * @returns {string}
   */
  function renderFileImages(record, fieldCode, emptyText) {
    if (
      !record ||
      !record[fieldCode] ||
      !Array.isArray(record[fieldCode].value) ||
      !record[fieldCode].value.length
    ) {
      return (
        '<p class="placeholder-text">' +
          escapeHtml(emptyText || '未登録') +
        '</p>'
      );
    }

    var files = record[fieldCode].value.filter(function (file) {
      if (!file || !file.fileKey) return false;
      if (!file.contentType) return true;
      return String(file.contentType).indexOf('image/') === 0;
    });

    if (!files.length) {
      return (
        '<p class="placeholder-text">' +
          escapeHtml(emptyText || '未登録') +
        '</p>'
      );
    }

    var fileEndpoint =
      (
        typeof kintone !== 'undefined' &&
        kintone.api &&
        typeof kintone.api.url === 'function'
      )
        ? kintone.api.url('/k/v1/file', true)
        : '/k/v1/file.json';

    return (
      '<div class="karte-image-list">' +
        files
          .map(function (file) {
            var url =
              fileEndpoint +
              '?fileKey=' +
              encodeURIComponent(file.fileKey);

            return (
              '<button ' +
                'type="button" ' +
                'class="karte-image-thumb js-karte-image-zoom" ' +
                'data-filekey="' +
                  escapeHtml(file.fileKey) +
                '" ' +
                'data-filename="' +
                  escapeHtml(file.name || '') +
                '" ' +
                'aria-label="' +
                  escapeHtml((file.name || '画像') + 'を拡大表示') +
                '"' +
              '>' +
                '<img ' +
                  'src="' + escapeHtml(url) + '" ' +
                  'alt="' + escapeHtml(file.name || '') + '" ' +
                  'data-filekey="' + escapeHtml(file.fileKey) + '" ' +
                  'loading="lazy" ' +
                '/>' +
              '</button>'
            );
          })
          .join('') +
      '</div>'
    );
  }

  /**
   * 点検状況ブロックを生成
   * 点検・アフター290の点検完了日（最新1件のみ）
   *
   * @param {Array<Object>} inspectionRecords
   * @returns {string}
   */
  function renderInspectionStatus(inspectionRecords) {
    var records =
      Array.isArray(inspectionRecords)
        ? inspectionRecords.slice(0, 1)
        : [];

    if (!records.length) {
      return (
        '<p class="placeholder-text">' +
          '対応する点検完了日はありません' +
        '</p>'
      );
    }

    return records
      .map(function (record) {
        return renderMiniRow(
          '点検完了日',
          formatDateSlash(
            getFieldValue(
              record,
              '点検完了日'
            )
          )
        );
      })
      .join('');
  }

  /**
   * 施工履歴ブロック（施工完了日）
   * ※参照先フィールドが未定義のため日付は空（未登録表示）
   *
   * @returns {string}
   */
  function renderConstructionHistory() {
    return renderMiniRow('施工完了日', '');
  }

  /**
   * モニタリング状況ブロックを生成
   * ※暫定: 点検状況と同じく点検・アフター290の点検完了日（最新1件・1行）
   *
   * @param {Array<Object>} inspectionRecords
   * @returns {string}
   */
  function renderMonitoringStatus(inspectionRecords) {
    var records =
      Array.isArray(inspectionRecords)
        ? inspectionRecords.slice(0, 1)
        : [];

    if (!records.length) {
      return (
        '<p class="placeholder-text">' +
          '対応する点検完了日はありません' +
        '</p>'
      );
    }

    return renderMiniRow(
      'モニタリング完了日',
      formatDateSlash(
        getFieldValue(
          records[0],
          '点検完了日'
        )
      ),
      { shrinkFitLabel: true }
    );
  }

  /**
   * YYYY-MM-DD を YYYY/MM/DD に変換
   *
   * @param {string} value
   * @returns {string}
   */
  function formatDateSlash(value) {
    if (!value) {
      return '';
    }

    return String(value)
      .trim()
      .replace(/-/g, '/');
  }

  /**
   * 各ブロックを生成
   *
   * @param {string} title
   * @param {string} bodyHtml
   * @param {string} bodyClass
   * @param {boolean|string} linkKind true/'construction' → 工事報告294, 'inspection' → 点検290, 'estimate' → 見積289
   * @param {string} [titleNote] タイトル右の注記
   * @param {boolean} [isWarningNote] 注記を警告色（赤）で表示
   * @returns {string}
   */
  function renderBlock(
    title,
    bodyHtml,
    bodyClass,
    linkKind,
    titleNote,
    isWarningNote
  ) {
    var bodyClasses =
      'block-body' +
      (
        bodyClass
          ? ' ' + bodyClass
          : ''
      );

    var sectionClass =
      'karte-block' +
      (
        bodyClass &&
        bodyClass.indexOf('block-body--floorplan') !== -1
          ? ' karte-block--fill'
          : ''
      );

    var linkHtml = '';
    if (linkKind === 'inspection') {
      linkHtml = renderInspectionLink(title);
    } else if (linkKind === 'estimate') {
      linkHtml = renderEstimateLink(title);
    } else if (linkKind) {
      linkHtml = renderConstructionReportLink(title);
    }

    var titleNoteHtml = titleNote
      ? (
          '<span class="block-title-note' +
            (isWarningNote ? ' block-title-note--warning' : '') +
          '">' +
            escapeHtml(titleNote) +
          '</span>'
        )
      : '';

    var stackOrder = STACK_ORDER_BY_TITLE[title];
    var stackAttr =
      stackOrder
        ? ' data-karte-stack="' + stackOrder + '"'
        : '';
    var karteTarget = KARTE_TARGET_BY_TITLE[title] || '';
    var stackIdAttr =
      karteTarget
        ? ' id="karte-stack-' + escapeHtml(karteTarget) + '"'
        : '';

    return (
      '<section class="' +
        sectionClass +
        '"' +
        stackAttr +
        stackIdAttr +
      '>' +

        '<div class="block-title">' +

          '<span class="block-title-text">' +
            escapeHtml(title) +
          '</span>' +

          titleNoteHtml +

          linkHtml +

        '</div>' +

        '<div class="' +
          bodyClasses +
        '">' +
          bodyHtml +
        '</div>' +

      '</section>'
    );
  }

  /**
   * 青いアイコンを生成（工事報告294）
   *
   * @param {string} title
   * @returns {string}
   */
  function renderConstructionReportLink(title) {
    var karteTarget = KARTE_TARGET_BY_TITLE[title] || '';

    return (
      '<a ' +
        'href="#" ' +

        'class="' +
          'icon-link ' +
          'js-construction-report-link ' +
          'karte-construction-report-link--disabled' +
        '" ' +

        'title="工事報告を確認中です" ' +

        'aria-label="' +
          escapeHtml(title) +
          'に対応する工事報告を開く' +
        '" ' +

        'aria-disabled="true" ' +

        'data-link-title="' +
          escapeHtml(title) +
        '" ' +

        'data-karte-target="' +
          escapeHtml(karteTarget) +
        '"' +
      '>' +

        '<span class="icon-link-line"></span>' +

      '</a>'
    );
  }

  /**
   * 青いアイコンを生成（点検・アフター290）
   *
   * @param {string} title
   * @returns {string}
   */
  function renderInspectionLink(title) {
    return (
      '<a ' +
        'href="#" ' +

        'class="' +
          'icon-link ' +
          'js-inspection-link ' +
          'karte-construction-report-link--disabled' +
        '" ' +

        'title="点検レコードを確認中です" ' +

        'aria-label="' +
          escapeHtml(title) +
          'に対応する点検レコードを開く' +
        '" ' +

        'aria-disabled="true" ' +

        'data-link-title="' +
          escapeHtml(title) +
        '" ' +

        'data-karte-target="inspection"' +
      '>' +

        '<span class="icon-link-line"></span>' +

      '</a>'
    );
  }

  /**
   * 青いアイコンを生成（見積289）
   *
   * @param {string} title
   * @returns {string}
   */
  function renderEstimateLink(title) {
    return (
      '<a ' +
        'href="#" ' +

        'class="' +
          'icon-link ' +
          'js-estimate-link ' +
          'karte-construction-report-link--disabled' +
        '" ' +

        'title="見積レコードを確認中です" ' +

        'aria-label="' +
          escapeHtml(title) +
          'に対応する見積を開く' +
        '" ' +

        'aria-disabled="true" ' +

        'data-link-title="' +
          escapeHtml(title) +
        '" ' +

        'data-karte-target="orderAmount"' +
      '>' +

        '<span class="icon-link-line"></span>' +

      '</a>'
    );
  }

  /**
   * フィールド値取得
   *
   * @param {Object} record
   * @param {string} fieldCode
   * @returns {string}
   */
  function getFieldValue(
    record,
    fieldCode
  ) {
    if (
      !record ||
      !record[fieldCode] ||
      record[fieldCode].value == null
    ) {
      return '';
    }

    var value =
      record[fieldCode].value;

    /**
     * ユーザー選択・複数選択等
     */
    if (Array.isArray(value)) {
      return value
        .map(function (item) {
          if (
            item &&
            typeof item === 'object'
          ) {
            return (
              item.name ||
              item.code ||
              item.value ||
              ''
            );
          }

          return item == null
            ? ''
            : String(item);
        })
        .filter(function (item) {
          return Boolean(item);
        })
        .join('、')
        .trim();
    }

    /**
     * オブジェクト形式の値
     */
    if (
      value &&
      typeof value === 'object'
    ) {
      return String(
        value.name ||
        value.code ||
        value.value ||
        ''
      ).trim();
    }

    return String(value).trim();
  }

  /**
   * HTMLエスケープ
   *
   * @param {*} value
   * @returns {string}
   */
  function escapeHtml(value) {
    return String(
      value == null
        ? ''
        : value
    )
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * pc-list-modal.jsから呼び出す
   */
  window.KarteDetailRenderer = {
    render: function (data) {
      return renderKarteDashboard(data);
    }
  };
})();