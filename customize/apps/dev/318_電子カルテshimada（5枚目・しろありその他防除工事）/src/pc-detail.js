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
    'karte-detail-modal-data-2026-07-13-v1';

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
    }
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

    return (
      '<div class="karte-dashboard-wrap">' +
        '<div class="karte-dashboard">' +

          '<header class="karte-dashboard-header">' +
            '<h1>' +
              '試作版カルテ（1枚目・しろありその他防除工事）' +
            '</h1>' +
            '<p>' +
              'カルテ閲覧画面' +
            '</p>' +
          '</header>' +

          '<div class="karte-layout">' +
            renderColumnLeft(
              karteRecord,
              constructionReportRecord
            ) +
            renderColumnCenterLeft(
              karteRecord
            ) +
            renderColumnCenterRight(
              karteRecord
            ) +
            renderColumnRight(
              karteRecord
            ) +
          '</div>' +

        '</div>' +
      '</div>'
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
          data.constructionReportRecord || null
      };
    }

    /**
     * 旧形式との互換用
     */
    return {
      karteRecord:
        data || {},

      constructionReportRecord:
        null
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
          '請求コード / 締日・支払日 / ステータス',

          '<div class="mini-row">' +
            '<span class="mini-row-label">' +
              '請求コード' +
            '</span>' +
            '<span class="mini-row-value">' +
              'INV-2026-0042' +
            '</span>' +
          '</div>' +

          '<div class="mini-row">' +
            '<span class="mini-row-label">' +
              '締日' +
            '</span>' +
            '<span class="mini-row-value">' +
              '2026/03/31' +
            '</span>' +
          '</div>' +

          '<div class="mini-row">' +
            '<span class="mini-row-label">' +
              '支払日' +
            '</span>' +
            '<span class="mini-row-value">' +
              '2026/04/30' +
            '</span>' +
          '</div>' +

          '<div class="mini-row">' +
            '<span class="mini-row-label">' +
              'ステータス' +
            '</span>' +
            '<span class="mini-row-value">' +
              '<span class="status-badge">' +
                '請求済' +
              '</span>' +
            '</span>' +
          '</div>'
        ) +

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
          '振込先',

          '<div class="mini-row">' +
            '<span class="mini-row-label">' +
              '銀行名' +
            '</span>' +
            '<span class="mini-row-value">' +
              '〇〇銀行 △△支店' +
            '</span>' +
          '</div>' +

          '<div class="mini-row">' +
            '<span class="mini-row-label">' +
              '口座' +
            '</span>' +
            '<span class="mini-row-value">' +
              '普通 1234567' +
            '</span>' +
          '</div>' +

          '<div class="mini-row">' +
            '<span class="mini-row-label">' +
              '名義' +
            '</span>' +
            '<span class="mini-row-value">' +
              'カ）サンプルケンセツ' +
            '</span>' +
          '</div>'
        ) +

        renderBlock(
          'コミッション・紹介・保証情報',

          '<div class="mini-row">' +
            '<span class="mini-row-label">' +
              'コミッション' +
            '</span>' +
            '<span class="mini-row-value">' +
              '5%' +
            '</span>' +
          '</div>' +

          '<div class="mini-row">' +
            '<span class="mini-row-label">' +
              '紹介元' +
            '</span>' +
            '<span class="mini-row-value">' +
              '〇〇不動産' +
            '</span>' +
          '</div>' +

          '<div class="mini-row">' +
            '<span class="mini-row-label">' +
              '保証期間' +
            '</span>' +
            '<span class="mini-row-value">' +
              '施工後5年' +
            '</span>' +
          '</div>'
        ) +

      '</div>'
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
   * 中央左列
   *
   * @param {Object} record
   * @returns {string}
   */
  function renderColumnCenterLeft(record) {
    return (
      '<div class="karte-column">' +

        renderBlock(
          '担当営業・受注日',

          '<div class="mini-row">' +
            '<span class="mini-row-label">' +
              '担当営業' +
            '</span>' +
            '<span class="mini-row-value">' +
              '山田 太郎' +
            '</span>' +
          '</div>' +

          '<div class="mini-row">' +
            '<span class="mini-row-label">' +
              '受注日' +
            '</span>' +
            '<span class="mini-row-value">' +
              '2026/02/15' +
            '</span>' +
          '</div>'
        ) +

        renderBlock(
          '受注金額',

          '<div class="mini-row">' +
            '<span class="mini-row-label">' +
              '受注金額' +
            '</span>' +
            '<span class="mini-row-value">' +
              '¥1,280,000' +
            '</span>' +
          '</div>' +

          '<div class="mini-row">' +
            '<span class="mini-row-label">' +
              '税込' +
            '</span>' +
            '<span class="mini-row-value">' +
              '¥1,408,000' +
            '</span>' +
          '</div>'
        ) +

        renderBlock(
          '粗利計算',

          '<div class="mini-row">' +
            '<span class="mini-row-label">' +
              '原価' +
            '</span>' +
            '<span class="mini-row-value">' +
              '¥720,000' +
            '</span>' +
          '</div>' +

          '<div class="mini-row">' +
            '<span class="mini-row-label">' +
              '粗利' +
            '</span>' +
            '<span class="mini-row-value">' +
              '¥560,000' +
            '</span>' +
          '</div>' +

          '<div class="mini-row">' +
            '<span class="mini-row-label">' +
              '粗利率' +
            '</span>' +
            '<span class="mini-row-value">' +
              '43.8%' +
            '</span>' +
          '</div>'
        ) +

        renderBlock(
          '営業報告',

          '<p class="placeholder-text">' +
            '顧客よりしろあり防除工事の見積依頼あり。' +
            '現地調査済み。受注見込み高。' +
          '</p>',

          'block-body--tall',

          true
        ) +

        renderBlock(
          '工事報告',

          '<p class="placeholder-text">' +
            '施工完了。薬剤散布・外周処理実施。' +
            'お客様立会いのもと確認済み。' +
          '</p>',

          'block-body--tall',

          true
        ) +

      '</div>'
    );
  }

  /**
   * 中央右列
   *
   * @param {Object} record
   * @returns {string}
   */
  function renderColumnCenterRight(record) {
    return (
      '<div class="karte-column">' +

        renderBlock(
          '工事年月日',

          '<div class="mini-row">' +
            '<span class="mini-row-label">' +
              '着工日' +
            '</span>' +
            '<span class="mini-row-value">' +
              '2026/03/01' +
            '</span>' +
          '</div>' +

          '<div class="mini-row">' +
            '<span class="mini-row-label">' +
              '完了日' +
            '</span>' +
            '<span class="mini-row-value">' +
              '2026/03/05' +
            '</span>' +
          '</div>'
        ) +

        renderBlock(
          '施工明細',

          '<div class="mini-row">' +
            '<span class="mini-row-label">' +
              '①基礎周り' +
            '</span>' +
            '<span class="mini-row-value">' +
              '薬剤処理 45m' +
            '</span>' +
          '</div>' +

          '<div class="mini-row">' +
            '<span class="mini-row-label">' +
              '②外周' +
            '</span>' +
            '<span class="mini-row-value">' +
              '土壌注入 32m' +
            '</span>' +
          '</div>' +

          '<div class="mini-row">' +
            '<span class="mini-row-label">' +
              '③その他' +
            '</span>' +
            '<span class="mini-row-value">' +
              '点検口設置 2箇所' +
            '</span>' +
          '</div>',

          'block-body--tall'
        ) +

        renderBlock(
          '各工程の作業者',

          '<div class="mini-row">' +
            '<span class="mini-row-label">' +
              '①基礎' +
            '</span>' +
            '<span class="mini-row-value">' +
              '佐藤、鈴木' +
            '</span>' +
          '</div>' +

          '<div class="mini-row">' +
            '<span class="mini-row-label">' +
              '②外周' +
            '</span>' +
            '<span class="mini-row-value">' +
              '佐藤' +
            '</span>' +
          '</div>' +

          '<div class="mini-row">' +
            '<span class="mini-row-label">' +
              '③仕上' +
            '</span>' +
            '<span class="mini-row-value">' +
              '田中' +
            '</span>' +
          '</div>'
        ) +

        renderBlock(
          '間取図',

          '間取図プレースホルダ',

          'block-body--floorplan'
        ) +

      '</div>'
    );
  }

  /**
   * 右列
   *
   * @param {Object} record
   * @returns {string}
   */
  function renderColumnRight(record) {
    return (
      '<div class="karte-column">' +

        renderBlock(
          '施工履歴',

          '<div class="mini-row">' +
            '<span class="mini-row-label">' +
              '2024/03' +
            '</span>' +
            '<span class="mini-row-value">' +
              'しろあり防除（新築時）' +
            '</span>' +
          '</div>' +

          '<div class="mini-row">' +
            '<span class="mini-row-label">' +
              '2026/03' +
            '</span>' +
            '<span class="mini-row-value">' +
              '5年点検・追加処理' +
            '</span>' +
          '</div>',

          'block-body--tall'
        ) +

        renderBlock(
          '点検状況',

          '<div class="mini-row">' +
            '<span class="mini-row-label">' +
              '次回点検' +
            '</span>' +
            '<span class="mini-row-value">' +
              '2031/03（予定）' +
            '</span>' +
          '</div>' +

          '<div class="mini-row">' +
            '<span class="mini-row-label">' +
              '前回結果' +
            '</span>' +
            '<span class="mini-row-value">' +
              '異常なし' +
            '</span>' +
          '</div>'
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
          '</div>'
        ) +

        renderBlock(
          '現場地図',

          '地図プレースホルダ',

          'block-body--map'
        ) +

        renderBlock(
          '特記事項',

          '<p class="placeholder-text">' +
            '駐車スペース2台分あり。' +
            '施工時は北側出入口を使用。' +
            'ペット（犬）あり—事前連絡要。' +
          '</p>',

          'block-body--tall'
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
   * @param {boolean} hasConstructionReportLink
   * @returns {string}
   */
  function renderBlock(
    title,
    bodyHtml,
    bodyClass,
    hasConstructionReportLink
  ) {
    var bodyClasses =
      'block-body' +
      (
        bodyClass
          ? ' ' + bodyClass
          : ''
      );

    return (
      '<section class="karte-block">' +

        '<div class="block-title">' +

          '<span class="block-title-text">' +
            escapeHtml(title) +
          '</span>' +

          (
            hasConstructionReportLink
              ? renderConstructionReportLink(
                  title
                )
              : ''
          ) +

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
   * 青いアイコンを生成
   *
   * @param {string} title
   * @returns {string}
   */
  function renderConstructionReportLink(title) {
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
        '"' +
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