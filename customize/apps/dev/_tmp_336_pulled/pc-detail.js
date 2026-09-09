(function () {
  'use strict';

  /**
   * カルテHTML生成専用ファイル (各工程の作業者 帳票レイアウト完全再現版)
   */

  window.__karteDetailVersion = 'karte-detail-wireframe-workers-v2026';

  var KARTE_TARGET_BY_TITLE = {
    '請求先': 'billing',
    '工事先': 'constructionSite',
    '郵送先': 'mailing',
    '紹介者': 'introducer',
    '紹介料': 'introductionFee',
    'コミッション': 'commission',
    '受注金額': 'orderAmount',
    '粗利計算': 'grossProfit',
    '営業報告': 'salesReport',
    '工事報告': 'constructionReport',
    '建物詳細': 'buildingDetail',
    '各工程の作業者': 'worker',
    '間取図': 'floorPlan',
    '施工履歴': 'constructionHistory',
    '点検状況': 'inspection',
    'モニタリング状況': 'monitoring',
    '現場地図': 'siteMap',
    '特記事項': 'specialNotes'
  };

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
    custom: {
      warrantyDate: '保証書作成日',
      warrantyNo: '保証書番号',
      reportDate: '報告書作成日',
      invoiceDate: '請求書作成日',
      mailDateWarranty: '書類郵送日_保証',
      mailDateInvoice: '書類郵送日_請求',
      depositDate: '入金日',
      introducer: '紹介元',
      introductionFee: '紹介料',
      introductionPayDate: '紹介料支払日',
      commission: 'コミッション',
      commissionPayDate: 'コミッション支払日',
      mailingAddress: '文字列__複数行__1'
    },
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
    specialNotes: '特記事項等'
  };

  function renderKarteDashboard(data) {
    var normalizedData = normalizeRenderData(data);
    var karteRecord = normalizedData.karteRecord;
    var constructionReportRecord = normalizedData.constructionReportRecord;
    var estimateRecord = normalizedData.estimateRecord;
    var inspectionRecords = normalizedData.inspectionRecords;

    return (
      '<div class="karte-dashboard-wrap">' +
        /* 最上段ヘッダー（4ブロック） */
        '<div class="karte-header-row">' +
          renderHeaderBlock1() +
          renderHeaderBlock2() +
          renderHeaderBlock3() +
          renderHeaderBlock4() +
        '</div>' +
        /* 4列レイアウト */
        '<div class="karte-layout">' +
          renderColumn1(karteRecord, constructionReportRecord) +
          renderColumn2(karteRecord, estimateRecord, constructionReportRecord) +
          renderColumn3And4(karteRecord, constructionReportRecord, inspectionRecords) +
        '</div>' +
      '</div>'
    );
  }

  function normalizeRenderData(data) {
    if (data && (Object.prototype.hasOwnProperty.call(data, 'karteRecord') || Object.prototype.hasOwnProperty.call(data, 'constructionReportRecord'))) {
      return {
        karteRecord: data.karteRecord || {},
        constructionReportRecord: data.constructionReportRecord || null,
        estimateRecord: data.estimateRecord || null,
        inspectionRecords: Array.isArray(data.inspectionRecords) ? data.inspectionRecords : []
      };
    }
    return { karteRecord: data || {}, constructionReportRecord: null, estimateRecord: null, inspectionRecords: [] };
  }

  /* --- ヘッダー生成 --- */
  function renderHeaderBlock1() {
    return (
      '<div class="karte-info-strip karte-info-strip--1col">' +
        '<div class="karte-info-strip-row karte-info-strip-row--title"><div class="karte-info-strip-cell">請求コード</div></div>' +
        '<div class="karte-info-strip-row karte-info-strip-row--value"><div class="karte-info-strip-cell">INV-2026-0042</div></div>' +
      '</div>'
    );
  }

  function renderHeaderBlock2() {
    return (
      '<div class="karte-info-strip karte-info-strip--4col">' +
        '<div class="karte-info-strip-row karte-info-strip-row--title">' +
          '<div class="karte-info-strip-cell">締日</div><div class="karte-info-strip-cell">着日</div><div class="karte-info-strip-cell">支払日</div><div class="karte-info-strip-cell">ステータス</div>' +
        '</div>' +
        '<div class="karte-info-strip-row karte-info-strip-row--value">' +
          '<div class="karte-info-strip-cell">2026/03/31</div><div class="karte-info-strip-cell">2026/04/01</div><div class="karte-info-strip-cell">2026/04/30</div><div class="karte-info-strip-cell"><span class="status-badge">請求済</span></div>' +
        '</div>' +
      '</div>'
    );
  }

  function renderHeaderBlock3() {
    return (
      '<div class="karte-info-strip karte-info-strip--2col">' +
        '<div class="karte-info-strip-row karte-info-strip-row--title"><div class="karte-info-strip-cell">担当営業</div><div class="karte-info-strip-cell">受注日</div></div>' +
        '<div class="karte-info-strip-row karte-info-strip-row--value"><div class="karte-info-strip-cell">山田 太郎</div><div class="karte-info-strip-cell">2026/02/15</div></div>' +
      '</div>'
    );
  }

  function renderHeaderBlock4() {
    return (
      '<div class="karte-info-strip karte-info-strip--2col">' +
        '<div class="karte-info-strip-row karte-info-strip-row--title"><div class="karte-info-strip-cell">着工日</div><div class="karte-info-strip-cell">完了日</div></div>' +
        '<div class="karte-info-strip-row karte-info-strip-row--value"><div class="karte-info-strip-cell">2026/03/01</div><div class="karte-info-strip-cell">2026/03/05</div></div>' +
      '</div>'
    );
  }

  /* --- 1列目 --- */
  function renderColumn1(karteRecord, constructionReportRecord) {
    return (
      '<div class="karte-column">' +
        renderBlock('請求先', renderBillingDestination(constructionReportRecord), '', true) +
        renderBlock('工事先', renderConstructionSite(constructionReportRecord), '', true) +
        renderBlock('郵送先', renderMailingAddress(constructionReportRecord), '', true) +
        '<div class="karte-blue-section">' +
          renderCommissionInfo(constructionReportRecord) +
        '</div>' +
      '</div>'
    );
  }

  function renderCommissionInfo(record) {
    var getVal = function(code) { return record ? getFieldValue(record, code) : ''; };
    return (
      renderMiniRowWithLink('保証書作成日', getVal(FIELD_CODES.custom.warrantyDate), false) +
      renderMiniRowWithLink('保証書番号', getVal(FIELD_CODES.custom.warrantyNo), false) +
      renderMiniRowWithLink('報告書作成日', getVal(FIELD_CODES.custom.reportDate), false) +
      renderMiniRowWithLink('請求書作成日', getVal(FIELD_CODES.custom.invoiceDate), false) +
      renderMiniRowWithLink('保証書郵送日', getVal(FIELD_CODES.custom.mailDateWarranty), false) +
      renderMiniRowWithLink('請求書郵送日', getVal(FIELD_CODES.custom.mailDateInvoice), false) +
      renderMiniRowWithLink('入金日', getVal(FIELD_CODES.custom.depositDate), false) +
      renderMiniRowWithLink('紹介者', getVal(FIELD_CODES.custom.introducer), true) +
      renderMiniRowWithLink('紹介料', getVal(FIELD_CODES.custom.introductionFee), true) +
      renderMiniRowWithLink('紹介料支払日', getVal(FIELD_CODES.custom.introductionPayDate), false) +
      renderMiniRowWithLink('コミッション', getVal(FIELD_CODES.custom.commission), true) +
      renderMiniRowWithLink('コミッション支払日', getVal(FIELD_CODES.custom.commissionPayDate), false)
    );
  }

  /* --- 2列目 --- */
  function renderColumn2(record, estimateRecord, constructionReportRecord) {
    return (
      '<div class="karte-column">' +
        renderBlock('受注金額', renderOrderAmount(estimateRecord), 'block-body--order-amount', 'estimate', '※見積書から転記') +
        renderBlock('粗利計算', renderGrossProfit(constructionReportRecord), 'block-body--gross-profit', true) +
        renderBlock('営業報告', '<p class="placeholder-text">顧客よりしろあり防除工事の見積依頼あり。現地調査済み。受注見込み高。</p>', 'block-body--sales-report', true) +
        renderBlock('工事報告', '<p class="placeholder-text">施工完了。薬剤散布・外周処理実施。お客様立会いのもと確認済み。</p>', 'block-body--construction-report', true) +
      '</div>'
    );
  }

  function renderOrderAmount(estimateRecord) {
    if (!estimateRecord) {
      return '<p class="placeholder-text">対応する見積がありません</p>';
    }

    var tableField = estimateRecord['見積項目_T'];
    var tableRows = tableField && Array.isArray(tableField.value) ? tableField.value : [];

    var lineHtml = tableRows.map(function (row) {
      var values = row && row.value ? row.value : {};
      var productName = getSubtableFieldValue(values, '商品名_見積_inT_js');
      var quantity = getSubtableFieldValue(values, '数量_見積_inT_js');
      var unit = getSubtableFieldValue(values, '単位_見積_inT_js');
      var unitPrice = formatAmount(getSubtableFieldValue(values, '単価_見積_inT_js'));
      var amount = formatAmount(getSubtableFieldValue(values, '小計_見積_inT'));

      return (
        '<div class="order-line">' +
          '<div class="order-line-name">【' + escapeHtml(productName) + '】</div>' +
          '<div class="order-line-detail">' +
            '<span class="order-line-calc">' + escapeHtml(quantity) + (unit ? ' ' + escapeHtml(unit) : '') + ' × ' + escapeHtml(unitPrice) + ' 円</span>' +
            '<span class="order-line-amount">' + escapeHtml(amount) + ' 円</span>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    if (!lineHtml) {
      lineHtml = '<p class="placeholder-text">見積項目がありません</p>';
    }

    return (
      '<div class="order-amount-scroll-container">' +
        '<div class="order-amount-lines">' + lineHtml + '</div>' +
        '<div class="order-amount-totals">' +
          renderOrderAmountTotalRow('お値引き', getFieldValue(estimateRecord, 'お値引き_その他_js')) +
          renderOrderAmountTotalRow('調整金', getFieldValue(estimateRecord, '調整金_js')) +
          renderOrderAmountTotalRow('税抜金額', getFieldValue(estimateRecord, '合計')) +
          renderOrderAmountTotalRow('消費税', getFieldValue(estimateRecord, '消費税')) +
          renderOrderAmountTotalRow('税込み金額', getFieldValue(estimateRecord, '税込み金額')) +
        '</div>' +
      '</div>'
    );
  }

  function renderOrderAmountTotalRow(label, rawValue) {
    var formattedVal = formatAmount(rawValue);
    return (
      '<div class="order-total-row">' +
        '<span class="order-total-label">' + escapeHtml(label) + '</span>' +
        '<span class="order-total-amount">' + escapeHtml(formattedVal ? formattedVal : '0') + ' 円</span>' +
      '</div>'
    );
  }

  /* --- 3・4列目 --- */
  function renderColumn3And4(record, constructionReportRecord, inspectionRecords) {
    return (
      '<div class="karte-column-span2">' +
        '<div class="karte-split-top">' +
          '<div class="karte-column-sub">' +
            renderBlock('建物詳細', renderBuildingDetail(constructionReportRecord), 'block-body--building-detail', true) +
            renderBlock('各工程の作業者', renderWorkers(constructionReportRecord), 'block-body--workers', true) +
          '</div>' +
          '<div class="karte-column-sub">' +
            renderBlock('施工履歴', '<div class="mini-row"><span class="mini-row-label">2026/03</span><span class="mini-row-value">5年点検・追加処理</span></div>', 'block-body--history', true, '※最新(1件)のみ') +
            renderBlock('点検状況', renderInspectionStatus(inspectionRecords), 'block-body--inspection', 'inspection', '※最新(1件)のみ') +
            renderBlock('モニタリング状況', '<div class="mini-row"><span class="mini-row-label">最終確認</span><span class="mini-row-value">2026/03/05 捕獲0</span></div>', 'block-body--monitoring', true, '※最新(1件)のみ') +
            renderBlock('現場地図', renderFileImages(constructionReportRecord, '現場地図', '現場地図未登録'), 'block-body--map block-body--map-small', true, '※表示は小さめ') +
          '</div>' +
        '</div>' +
        renderBlock('間取図', renderFileImages(constructionReportRecord, '間取図', '間取図未登録'), 'block-body--floorplan block-body--floorplan-large', true) +
        renderBlock('特記事項', renderSpecialNotes(constructionReportRecord), 'block-body--notes', true) +
      '</div>'
    );
  }

  /* --- 各工程の作業者 帳票レイアウト描画関数 --- */
  function renderWorkers(record) {
    return (
      '<div class="karte-workers">' +
        '<div class="karte-workers-head">' +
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
            { item: '穿 孔', code: FIELD_CODES.workers.entranceDrill },
            { item: '注 入', code: FIELD_CODES.workers.entranceInject },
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
            { item: '散 布', code: FIELD_CODES.workers.charcoalSpray }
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
          'ソーラー\n［ 電 気 ］',
          [
            { item: '配 線', code: FIELD_CODES.workers.solarWiring },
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

  /* --- 共通パーツ関数群 --- */
  function renderBuildingDetail(record) {
    return (
      '<div class="building-detail-text">' +
        '<p>床高/築年数/種別（持家・貸家）</p>' +
        '<p>消毒歴（有・無 他社〇年前）</p>' +
        '<p>床下（コンクリート・土）/換気（良・普・悪）</p>' +
        '<p>カビ（多・中・少）/湿気（多・中・少）</p>' +
        '<p>水漏れ（有・無）/井戸（有・無）/池（有・無）</p>' +
        '<p>動物（有（犬・猫・鳥・魚）・無）</p>' +
        '<p>ねがらみ（有・無）</p>' +
      '</div>'
    );
  }

  function renderBillingDestination(record) {
    if (!record) return renderMissingRecordMessage();
    return (
      renderMiniRow('請求先ご氏名', getFieldValue(record, FIELD_CODES.billing.name)) +
      renderMiniRow('郵便番号', getFieldValue(record, FIELD_CODES.billing.postalCode)) +
      renderMiniRow('住所', getFieldValue(record, FIELD_CODES.billing.address), true) +
      renderMiniRow('電話番号', getFieldValue(record, FIELD_CODES.billing.phone))
    );
  }

  function renderConstructionSite(record) {
    if (!record) return renderMissingRecordMessage();
    return (
      renderMiniRow('工事先ご氏名', getFieldValue(record, FIELD_CODES.constructionSite.name)) +
      renderMiniRow('郵便番号', getFieldValue(record, FIELD_CODES.constructionSite.postalCode)) +
      renderMiniRow('住所', getFieldValue(record, FIELD_CODES.constructionSite.address), true) +
      renderMiniRow('電話番号', getFieldValue(record, FIELD_CODES.constructionSite.phone))
    );
  }

  function renderMailingAddress(record) {
    if (!record) return '<p class="placeholder-text">別住所への郵送時のみ表示</p>';
    var addr = getFieldValue(record, FIELD_CODES.custom.mailingAddress);
    return addr ? renderMiniRow('郵送先住所', addr, true) : '<p class="placeholder-text">別住所への郵送時のみ表示</p>';
  }

  function renderGrossProfit(constructionReportRecord) {
    return (
      '<div class="gross-profit-compact">' +
        '<div>売上（税抜）: ￥150,000</div>' +
        '<div>原価合計: ￥45,000</div>' +
        '<div><b>粗利益: ￥105,000 (70%)</b></div>' +
      '</div>'
    );
  }

  function renderSpecialNotes(record) {
    if (!record) return '<p class="placeholder-text">未登録</p>';
    var notes = getFieldValue(record, FIELD_CODES.specialNotes);
    return notes ? '<p class="notes-text">' + escapeHtml(notes).replace(/\r?\n/g, '<br>') + '</p>' : '<p class="placeholder-text">未登録</p>';
  }

  function renderFileImages(record, fieldCode, emptyText) {
    if (!record || !record[fieldCode] || !Array.isArray(record[fieldCode].value) || !record[fieldCode].value.length) {
      return '<p class="placeholder-text">' + escapeHtml(emptyText || '未登録') + '</p>';
    }
    var fileEndpoint = kintone.api.url('/k/v1/file', true);
    return (
      '<div class="karte-image-list">' +
        record[fieldCode].value.map(function (file) {
          var url = fileEndpoint + '?fileKey=' + encodeURIComponent(file.fileKey);
          return '<button type="button" class="karte-image-thumb js-karte-image-zoom"><img src="' + escapeHtml(url) + '" loading="lazy" /></button>';
        }).join('') +
      '</div>'
    );
  }

  function renderInspectionStatus(inspectionRecords) {
    if (!Array.isArray(inspectionRecords) || !inspectionRecords.length) return '<p class="placeholder-text">対応する点検完了日はありません</p>';
    return renderMiniRow('点検完了日', getFieldValue(inspectionRecords[0], '点検完了日'));
  }

  function renderBlock(title, bodyHtml, bodyClass, linkKind, titleNote) {
    var linkHtml = linkKind ? renderConstructionReportLink(title) : '';
    var titleNoteHtml = titleNote ? '<span class="block-title-note">' + escapeHtml(titleNote) + '</span>' : '';
    return (
      '<section class="karte-block">' +
        '<div class="block-title">' +
          '<span class="block-title-text">' + escapeHtml(title) + '</span>' +
          titleNoteHtml +
          linkHtml +
        '</div>' +
        '<div class="block-body ' + (bodyClass || '') + '">' + bodyHtml + '</div>' +
      '</section>'
    );
  }

  function renderConstructionReportLink(title) {
    var karteTarget = KARTE_TARGET_BY_TITLE[title] || '';
    return '<a href="#" class="icon-link js-construction-report-link karte-construction-report-link--disabled" data-karte-target="' + escapeHtml(karteTarget) + '"><span class="icon-link-line"></span></a>';
  }

  function renderMiniRow(label, value, preserveLineBreaks) {
    var val = (value == null || String(value).trim() === '') ? '未登録' : String(value).trim();
    var valHtml = escapeHtml(val);
    if (preserveLineBreaks) valHtml = valHtml.replace(/\r?\n/g, '<br>');
    return '<div class="mini-row"><span class="mini-row-label">' + escapeHtml(label) + '</span><span class="mini-row-value">' + valHtml + '</span></div>';
  }

  function renderMiniRowWithLink(label, value, hasLink) {
    var val = (value == null || String(value).trim() === '') ? '未登録' : String(value).trim();
    var linkHtml = hasLink ? renderConstructionReportLink(label) : '';
    return '<div class="mini-row mini-row--with-link"><span class="mini-row-label">' + escapeHtml(label) + '</span><span class="mini-row-value">' + escapeHtml(val) + '</span>' + linkHtml + '</div>';
  }

  function renderMissingRecordMessage() {
    return '<div class="mini-row"><span class="mini-row-label">情報</span><span class="mini-row-value">未登録</span></div>';
  }

  function getSubtableFieldValue(rowValues, fieldCode) {
    if (!rowValues || !rowValues[fieldCode] || rowValues[fieldCode].value == null) return '';
    return String(rowValues[fieldCode].value).trim();
  }

  function formatAmount(value) {
    if (value == null || String(value).trim() === '') return '';
    var normalized = String(value).replace(/,/g, '').trim();
    var number = Number(normalized);
    if (!Number.isFinite(number)) return String(value).trim();
    return Math.round(number).toLocaleString('ja-JP');
  }

  function getFieldValue(record, fieldCode) {
    if (!record || !record[fieldCode] || record[fieldCode].value == null) return '';
    var value = record[fieldCode].value;
    if (Array.isArray(value)) {
      return value.map(function (item) { return (item && typeof item === 'object') ? (item.name || item.code || item.value || '') : String(item); }).filter(Boolean).join('、');
    }
    return String(value).trim();
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  window.KarteDetailRenderer = {
    render: function (data) { return renderKarteDashboard(data); }
  };
})();