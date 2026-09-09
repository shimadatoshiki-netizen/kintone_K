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
    'karte-detail-responsive-stack-2026-07-22-v34';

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
    '施工明細': 8,
    '受注金額': 9,
    '粗利計算': 10,
    'コミッション・紹介・保証情報': 11,
    '営業報告': 12,
    '工事報告': 13,
    '各工程の作業者': 14,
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
    '施工明細': 'constructionDetail',
    '各工程の作業者': 'worker',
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

    /** コミッション・紹介・保証（332 UI 準拠） */
    custom: {
      commission: 'コミッション',
      introducer: '紹介元',
      introductionFee: '紹介料',
      depositDate: '入金日',
      warrantyNo: '保証書番号',
      warrantyDate: '保証書作成日',
      reportDate: '報告書作成日',
      invoiceDate: '請求書作成日',
      mailDateInvoice: '書類郵送日_請求',
      mailDateWarranty: '書類郵送日_保証',
      mailingAddress: '文字列__複数行__1'
    },

    /** 施工明細（チェックボックス等） */
    constructionDetail: {
      contractType: '_1_工事契約区分',
      pest: '_2_害虫',
      pestOther: 'その他の場合入力',
      building: '_3_建物',
      structure: '_4_建物の構造',
      structureFloors: '階建の場合のみ記入',
      area: '_5_面積'
    },

    /** 各工程の作業者（ルックアップ） */
    workers: {
      woodDrill: 'ルックアップ_17',
      woodInject: 'ルックアップ_18',
      entranceDrill: 'ルックアップ_19',
      entranceInject: 'ルックアップ_20',
      woodenPlug: 'ルックアップ_21',
      finalChecker: 'ルックアップ_22',
      charcoalSpray: 'ルックアップ_23',
      fanModule: 'ルックアップ_24',
      solarWiring: 'ルックアップ_25',
      fanBody: 'ルックアップ_26',
      pestWorker: 'ルックアップ_27'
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
          renderColumnCenterRight(
            karteRecord,
            constructionReportRecord
          ) +
          renderColumnRight(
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

        renderBillingStatusGrid() +

        /**
         * 請求先
         *
         * 工事報告294の実データを表示
         */
        renderBlock(
          '請求先',

          renderBillingDestination(
            constructionReportRecord
          ),

          '',

          true
        ) +

        /**
         * 工事先
         *
         * 工事報告294の実データを表示
         */
        renderBlock(
          '工事先',

          renderConstructionSite(
            constructionReportRecord
          ),

          '',

          true
        ) +

        renderBlock(
          '郵送先',

          renderMailingAddress(
            constructionReportRecord
          ),

          '',

          true
        ) +

        renderBlock(
          'コミッション・紹介・保証情報',
          renderCommissionInfo(constructionReportRecord),
          '',
          false
        ) +

      '</div>'
    );
  }

  /**
   * 請求コード / 締日 / 着日 / 支払日 / ステータス
   * ワイヤーフレーム準拠: タイトル行＋値行の 2行×5列
   *
   * @returns {string}
   */
  function renderBillingStatusGrid() {
    return (
      '<div class="karte-info-strip karte-info-strip--5col" data-karte-stack="2" id="karte-stack-billing-strip">' +
        '<div class="karte-info-strip-row karte-info-strip-row--title">' +
          '<div class="karte-info-strip-cell" id="karte-stack-billing-code">請求コード</div>' +
          '<div class="karte-info-strip-cell" id="karte-stack-billing-dates">締日</div>' +
          '<div class="karte-info-strip-cell">着日</div>' +
          '<div class="karte-info-strip-cell">支払日</div>' +
          '<div class="karte-info-strip-cell" id="karte-stack-billing-status">ステータス</div>' +
        '</div>' +
        '<div class="karte-info-strip-row karte-info-strip-row--value">' +
          '<div class="karte-info-strip-cell">' +
            escapeHtml('INV-2026-0042') +
          '</div>' +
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

  function renderConstructionDateStrip() {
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
   * 担当営業 / 受注日
   * ワイヤーフレーム準拠: タイトル行＋値行の 2行×2列
   *
   * @returns {string}
   */
  function renderSalesOrderStrip() {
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
   * コミッション・紹介・保証情報（332 UI 準拠）
   * リンク付き行: コミッション / 紹介者 / 紹介料
   * リンクなし行: 入金日〜書類郵送日
   *
   * @param {Object|null} constructionReportRecord
   * @returns {string}
   */
  function renderCommissionInfo(constructionReportRecord) {
    if (constructionReportRecord) {
      return (
        renderMiniRowWithLink(
          'コミッション',
          getFieldValue(
            constructionReportRecord,
            FIELD_CODES.custom.commission
          ),
          true
        ) +
        renderMiniRowWithLink(
          '紹介者',
          getFieldValue(
            constructionReportRecord,
            FIELD_CODES.custom.introducer
          ),
          true
        ) +
        renderMiniRowWithLink(
          '紹介料',
          getFieldValue(
            constructionReportRecord,
            FIELD_CODES.custom.introductionFee
          ),
          true
        ) +
        renderMiniRowWithLink(
          '入金日',
          getFieldValue(
            constructionReportRecord,
            FIELD_CODES.custom.depositDate
          ),
          false
        ) +
        renderMiniRowWithLink(
          '保証書番号',
          getFieldValue(
            constructionReportRecord,
            FIELD_CODES.custom.warrantyNo
          ),
          false
        ) +
        renderMiniRowWithLink(
          '保証書作成日',
          getFieldValue(
            constructionReportRecord,
            FIELD_CODES.custom.warrantyDate
          ),
          false
        ) +
        renderMiniRowWithLink(
          '報告書作成日',
          getFieldValue(
            constructionReportRecord,
            FIELD_CODES.custom.reportDate
          ),
          false
        ) +
        renderMiniRowWithLink(
          '請求書作成日',
          getFieldValue(
            constructionReportRecord,
            FIELD_CODES.custom.invoiceDate
          ),
          false
        ) +
        renderMiniRowWithLink(
          '書類郵送日（請求）',
          getFieldValue(
            constructionReportRecord,
            FIELD_CODES.custom.mailDateInvoice
          ),
          false
        ) +
        renderMiniRowWithLink(
          '書類郵送日（保証）',
          getFieldValue(
            constructionReportRecord,
            FIELD_CODES.custom.mailDateWarranty
          ),
          false
        )
      );
    }

    return (
      renderMiniRowWithLink('コミッション', '未登録', true) +
      renderMiniRowWithLink('紹介者', '未登録', true) +
      renderMiniRowWithLink('紹介料', '未登録', true) +
      renderMiniRowWithLink('入金日', '未登録', false) +
      renderMiniRowWithLink('保証書番号', '未登録', false) +
      renderMiniRowWithLink('保証書作成日', '未登録', false) +
      renderMiniRowWithLink('報告書作成日', '未登録', false) +
      renderMiniRowWithLink('請求書作成日', '未登録', false) +
      renderMiniRowWithLink('書類郵送日（請求）', '未登録', false) +
      renderMiniRowWithLink('書類郵送日（保証）', '未登録', false)
    );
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
   * @param {boolean} preserveLineBreaks
   * @returns {string}
   */
  function renderMiniRow(
    label,
    value,
    preserveLineBreaks
  ) {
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

    return (
      '<div class="mini-row">' +
        '<span class="mini-row-label">' +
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
   * @returns {string}
   */
  function renderMiniRowWithLink(label, value, hasLink) {
    var normalizedValue =
      value == null || String(value).trim() === ''
        ? '未登録'
        : String(value).trim();

    var valueHtml = escapeHtml(normalizedValue);
    var linkHtml = hasLink
      ? renderConstructionReportLink(label)
      : '';

    return (
      '<div class="mini-row mini-row--with-link">' +
        '<span class="mini-row-label">' +
          escapeHtml(label) +
        '</span>' +
        '<span class="mini-row-value">' +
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

        renderSalesOrderStrip() +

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
              '= ' + escapeHtml(amount) + ' 円' +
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
          '合計',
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
    return (
      '<div class="order-total-row">' +
        '<span class="order-total-label">' +
          escapeHtml(label) +
        '</span>' +
        '<span class="order-total-amount">' +
          '= ' + escapeHtml(formatAmount(rawValue)) + ' 円' +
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
    { label: 'ベイトシステム代', type: 'subtable', table: 'ベイトシステム代計算_T2', subtotal: '計算_39' }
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
   * 粗利計算ブロック（工事報告294）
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

    var costItemsHtml = GROSS_PROFIT_COST_ITEMS.map(function (item) {
      var rawValue = item.type === 'field'
        ? getFieldValue(constructionReportRecord, item.code)
        : sumSubtableField(constructionReportRecord, item.table, item.subtotal);

      return renderGrossProfitItem(item.label, formatAmountOrZero(rawValue));
    }).join('');

    return (
      '<div class="gross-profit-layout">' +
        '<div class="gross-profit-col gross-profit-col--sales">' +
          renderGrossProfitItem(
            '売上（税抜）',
            formatAmountOrZero(getFieldValue(constructionReportRecord, '計算_25'))
          ) +
        '</div>' +
        '<div class="gross-profit-col gross-profit-col--op" aria-hidden="true">−</div>' +
        '<div class="gross-profit-col gross-profit-col--costs">' +
          costItemsHtml +
        '</div>' +
        '<div class="gross-profit-col gross-profit-col--op" aria-hidden="true">=</div>' +
        '<div class="gross-profit-col gross-profit-col--result">' +
          renderGrossProfitItem(
            '粗利益',
            formatAmountOrZero(getFieldValue(constructionReportRecord, '計算_32'))
          ) +
          renderGrossProfitItem(
            '粗利率',
            formatPercentOrZero(getFieldValue(constructionReportRecord, '計算_33'))
          ) +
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
   * 施工明細ブロックを生成
   * 工事報告294のチェック済み項目を「、」区切りで表示
   *
   * @param {Object|null} record
   * @returns {string}
   */
  function renderConstructionDetails(record) {
    var pestValue = appendExtraWithUnit(
      getCheckedValuesJoined(
        record,
        FIELD_CODES.constructionDetail.pest
      ),
      getFieldValue(
        record,
        FIELD_CODES.constructionDetail.pestOther
      ),
      ''
    );

    var structureValue = appendExtraWithUnit(
      getCheckedValuesJoined(
        record,
        FIELD_CODES.constructionDetail.structure
      ),
      getFieldValue(
        record,
        FIELD_CODES.constructionDetail.structureFloors
      ),
      '階建'
    );

    return (
      renderMiniRow(
        '1.工事（契約）の区分',
        getCheckedValuesJoined(
          record,
          FIELD_CODES.constructionDetail.contractType
        )
      ) +
      renderMiniRow(
        '2.害虫',
        pestValue
      ) +
      renderMiniRow(
        '3.建物',
        getCheckedValuesJoined(
          record,
          FIELD_CODES.constructionDetail.building
        )
      ) +
      renderMiniRow(
        '4.建物の構造',
        structureValue
      ) +
      renderMiniRow(
        '5.面積',
        appendExtraWithUnit(
          '',
          getCheckedValuesJoined(
            record,
            FIELD_CODES.constructionDetail.area
          ),
          '㎡'
        )
      )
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
   * 各工程の作業者ブロックを生成
   * 工事報告294のルックアップ値を、帳票イメージ準拠の3列で表示
   *
   * @param {Object|null} record
   * @returns {string}
   */
  function renderWorkers(record) {
    return (
      '<div class="karte-workers">' +
        '<div class="karte-workers-head">' +
          '<span class="karte-workers-head-spacer"></span>' +
          '<span class="karte-workers-head-label">施工者名</span>' +
        '</div>' +

        renderWorkerSection(
          '（床下及び天井）',
          [
            { item: '木部穿孔', code: FIELD_CODES.workers.woodDrill },
            { item: '木部注入', code: FIELD_CODES.workers.woodInject }
          ],
          record
        ) +

        renderWorkerSection(
          '（フロ・トイレ・\n玄関・勝手口・部分）',
          [
            { item: '穿　孔', code: FIELD_CODES.workers.entranceDrill },
            { item: '注　入', code: FIELD_CODES.workers.entranceInject },
            { item: '木栓・セメント', code: FIELD_CODES.workers.woodenPlug },
            {
              item: '最終確認者\n（リーダー）',
              code: FIELD_CODES.workers.finalChecker
            }
          ],
          record
        ) +

        renderWorkerSection(
          '■木竹炭／調湿剤',
          [
            { item: '散　布', code: FIELD_CODES.workers.charcoalSpray }
          ],
          record
        ) +

        renderWorkerSection(
          '■換気扇',
          [
            {
              item: 'モジュール／タイマー',
              code: FIELD_CODES.workers.fanModule
            }
          ],
          record
        ) +

        renderWorkerSection(
          'ソーラー\n［　電　気　］',
          [
            { item: '配　線', code: FIELD_CODES.workers.solarWiring },
            { item: 'ファン本体', code: FIELD_CODES.workers.fanBody }
          ],
          record
        ) +

        renderWorkerSection(
          '■ハチ・ムカデ\nダニ（ノミ）',
          [
            { item: '施工者', code: FIELD_CODES.workers.pestWorker }
          ],
          record
        ) +
      '</div>'
    );
  }

  /**
   * 作業者セクション（左:区分 / 中:項目 / 右:値）
   *
   * @param {string} groupLabel
   * @param {Array<{item:string,code:string}>} rows
   * @param {Object|null} record
   * @returns {string}
   */
  function renderWorkerSection(groupLabel, rows, record) {
    var rowsHtml = rows
      .map(function (row) {
        var value = getFieldValue(record, row.code);
        return (
          '<div class="karte-workers-item">' +
            escapeHtml(row.item).replace(/\n/g, '<br>') +
          '</div>' +
          '<div class="karte-workers-dots" aria-hidden="true">・・・</div>' +
          '<div class="karte-workers-value">' +
            escapeHtml(value) +
          '</div>'
        );
      })
      .join('');

    return (
      '<div class="karte-workers-section" style="--worker-rows:' +
        rows.length +
      '">' +
        '<div class="karte-workers-group">' +
          escapeHtml(groupLabel).replace(/\n/g, '<br>') +
        '</div>' +
        rowsHtml +
      '</div>'
    );
  }

  /**
   * 中央右列
   *
   * @param {Object} record
   * @param {Object|null} constructionReportRecord
   * @returns {string}
   */
  function renderColumnCenterRight(
    record,
    constructionReportRecord
  ) {
    return (
      '<div class="karte-column">' +

        renderConstructionDateStrip() +

        renderBlock(
          '施工明細',

          renderConstructionDetails(
            constructionReportRecord
          ),

          'block-body--tall block-body--construction-detail',

          true
        ) +

        renderBlock(
          '各工程の作業者',

          renderWorkers(
            constructionReportRecord
          ),

          'block-body--workers',

          true
        ) +

        renderBlock(
          '間取図',

          renderFileImages(
            constructionReportRecord,
            FIELD_CODES.images.floorplan,
            '間取図未登録'
          ),

          'block-body--floorplan',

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
   * 点検・アフター290の点検完了日（最新順・最大3件）
   *
   * @param {Array<Object>} inspectionRecords
   * @returns {string}
   */
  function renderInspectionStatus(inspectionRecords) {
    var records =
      Array.isArray(inspectionRecords)
        ? inspectionRecords
        : [];

    if (!records.length) {
      return (
        '<p class="placeholder-text">' +
          '対応する点検完了日はありません' +
        '</p>'
      );
    }

    return records
      .map(function (record, index) {
        return renderMiniRow(
          '点検完了日' +
            (
              records.length > 1
                ? '（' + (index + 1) + '）'
                : ''
            ),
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
   * 右列
   *
   * @param {Object} record
   * @param {Object|null} constructionReportRecord
   * @param {Array<Object>} inspectionRecords
   * @returns {string}
   */
  function renderColumnRight(
    record,
    constructionReportRecord,
    inspectionRecords
  ) {
    return (
      '<div class="karte-column karte-column--right">' +

        renderBlock(
          '施工履歴',

          renderMiniRow('施工完了日', ''),

          'block-body--history',

          true,

          PLACEHOLDER_IMAGE_NOTE,

          true
        ) +

        renderBlock(
          '点検状況',

          renderInspectionStatus(
            inspectionRecords
          ),

          'block-body--inspection',

          'inspection',

          '※MAX3回分ほど点検日時が表示'
        ) +

        renderBlock(
          'モニタリング状況',

          '<div class="mini-row">' +
            '<span class="mini-row-label">' +
              '設置数' +
            '</span>' +
            '<span class="mini-row-value">' +
              '4箇所' +
            '</span>' +
          '</div>' +

          '<div class="mini-row">' +
            '<span class="mini-row-label">' +
              '最終確認' +
            '</span>' +
            '<span class="mini-row-value">' +
              '2026/03/05 捕獲0' +
            '</span>' +
          '</div>',

          'block-body--monitoring',

          true,

          PLACEHOLDER_IMAGE_NOTE,

          true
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

        renderBlock(
          '特記事項',

          renderSpecialNotes(
            constructionReportRecord
          ),

          'block-body--notes',

          true
        ) +

      '</div>'
    );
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