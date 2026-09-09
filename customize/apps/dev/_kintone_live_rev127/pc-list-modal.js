(function () {
  'use strict';

  var TARGET_APP_ID = Number(kintone.app.getId());
  var CONSTRUCTION_REPORT_APP_ID = 294;
  var INSPECTION_APP_ID = 290;
  var ESTIMATE_APP_ID = 289;
  var CONSTRUCTION_ID_FIELD_CODE = '工事ID';
  var INSPECTION_CONSTRUCTION_ID_FIELD_CODE = '数値';
  var INSPECTION_COMPLETED_DATE_FIELD_CODE = '点検完了日';
  var ESTIMATE_CONSTRUCTION_ID_FIELD_CODE = '工事ID';
  var MODAL_ID = 'karte-list-modal-overlay';

  var ESTIMATE_FIELDS = [
    '$id',
    ESTIMATE_CONSTRUCTION_ID_FIELD_CODE,
    '見積項目_T',
    'お値引き_その他_js',
    '調整金_js',
    '合計',
    '消費税',
    '税込み金額'
  ];

  var CONSTRUCTION_REPORT_FIELDS = [
    '$id',
    CONSTRUCTION_ID_FIELD_CODE,
    '請求先ご氏名',
    '担当者名',
    '文字列__1行__7',
    '文字列__複数行__0',
    '電話番号',
    '顧客名',
    '現場場所',
    'コミッション',
    'コミッション率_js',
    'コミッション_分割1',
    'コミッション_担当1',
    'コミッション_分割2',
    'コミッション_担当2',
    'コミッション_分割3',
    'コミッション_担当3',
    '紹介元',
    '紹介料',
    '入金日',
    '保証書番号',
    '保証書作成日',
    '報告書作成日',
    '請求書作成日',
    '書類郵送日_請求',
    '書類郵送日_保証',
    '紹介料支払日',
    'コミッション支払日',
    '文字列__複数行__1',
    '_1_工事契約区分',
    '_2_害虫',
    'その他の場合入力',
    '_3_建物',
    '_4_建物の構造',
    '階建の場合のみ記入',
    '_5_面積',
    '_6_床高',
    '_7_築年',
    '_8_種別',
    '_9_消毒歴',
    '他社',
    '_10_床下',
    '_11_換気',
    '_12_カビ',
    '_13_湿気',
    '_14_水漏れ',
    '_15_井戸',
    '_16_池',
    '_17_動物',
    '_18_動物詳細',
    '_19_ねがらみ',
    'テーブル_15',
    '間取図',
    '現場地図',
    '特記事項等',
    '計算_25',
    '数値_28',
    '数値_29',
    '計算_32',
    '計算_33',
    '材料費計算_T2',
    '人件費計算_T2',
    '薬剤代計算_T2',
    '保険代計算_T2',
    '車代計算_T2',
    'ベイトシステム代計算_T2',
    '付属手当計算_T2'
  ];

  window.__karteListModalVersion = 'karte-list-modal-open-from-351-2026-08-28-v26';

  /** この幅以下で縦積みレスポンシブ表示（デスクトップ4列は変更しない） */
  var RESPONSIVE_MAX_WIDTH = 900;

  /**
   * 旧HTML（data-karte-target なし）向けフォールバック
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
  var latestIndexRecords = [];

  kintone.events.on('app.record.index.show', function (event) {
    latestIndexRecords = event.records || [];
    maybeOpenKarteFromQuery();
    return event;
  });

  if (!window.__karteListModalEventsBound) {
    window.__karteListModalEventsBound = true;
    ['pointerdown', 'mousedown', 'click'].forEach(function (eventName) {
      document.addEventListener(eventName, function (event) { handleDetailIconEvent(event, eventName); }, true);
    });
  }

  function handleDetailIconEvent(event, eventName) {
    if (!isTargetApp()) return;
    if (event.target && event.target.closest && (
      event.target.closest('.js-construction-report-link') ||
      event.target.closest('.js-inspection-link') ||
      event.target.closest('.js-estimate-link') ||
      event.target.closest('.js-karte-image-zoom') ||
      event.target.closest('.js-karte-stack-jump') ||
      event.target.closest('.karte-image-lightbox')
    )) return;

    var detailIcon = findDetailIconFromEvent(event);
    if (!detailIcon) return;

    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();

    if (eventName !== 'click') return;

    var record = getRecordFromClickedDetailIcon(detailIcon);
    if (!record) { openKarteModalError('対象レコードを取得できませんでした。'); return; }

    var recordId = getRecordId(record);
    if (!recordId) { openKarteModalError('対象レコードIDを取得できませんでした。'); return; }

    openKarteModalByRecordId(recordId);
  }

  function isTargetApp() {
    try { return Number(kintone.app.getId()) === TARGET_APP_ID; } catch (error) { return false; }
  }

  function findDetailIconFromEvent(event) {
    var target = event.target;
    if (!target || !target.closest) return null;
    var icon = target.closest('.recordlist-detail-gaia');
    if (icon) return icon;
    var cell = target.closest('td');
    if (cell) {
      icon = cell.querySelector('.recordlist-detail-gaia');
      if (icon) return icon;
    }
    return null;
  }

  function getRecordFromClickedDetailIcon(detailIcon) {
    var row = detailIcon.closest('tr');
    if (!row) return null;
    var tbody = row.closest('tbody');
    if (!tbody) return null;
    var rows = Array.from(tbody.querySelectorAll('tr')).filter(function (tableRow) {
      return tableRow.querySelector('.recordlist-detail-gaia');
    });
    var rowIndex = rows.indexOf(row);
    return rowIndex < 0 ? null : (latestIndexRecords[rowIndex] || null);
  }


  function maybeOpenKarteFromQuery() {
    try {
      var params = new URLSearchParams(location.search);
      var recordId = params.get('openKarte');
      if (!recordId) return;
      if (window.__karteAutoOpened === recordId) return;
      window.__karteAutoOpened = recordId;
      params.delete('openKarte');
      var nextSearch = params.toString();
      history.replaceState(null, '', location.pathname + (nextSearch ? '?' + nextSearch : '') + location.hash);
      openKarteModalByRecordId(recordId);
    } catch (error) {
      console.warn('[karte-list-modal] openKarte query failed', error);
    }
  }

  function getRecordId(record) {
    if (!record) return null;
    if (record.$id && record.$id.value != null && record.$id.value !== '') return String(record.$id.value);
    return null;
  }

  async function openKarteModalByRecordId(recordId) {
    openKarteModalLoading();
    try {
      var response = await kintone.api(kintone.api.url('/k/v1/record.json', true), 'GET', { app: TARGET_APP_ID, id: recordId });
      var karteRecord = response.record;
      var constructionId = getFieldValue(karteRecord, CONSTRUCTION_ID_FIELD_CODE);
      var constructionReportRecord = null;
      var estimateRecord = null;
      var inspectionRecords = [];

      if (constructionId) {
        constructionReportRecord = await getConstructionReportRecordByConstructionId(constructionId);
        try {
          estimateRecord = await getEstimateRecordByConstructionId(constructionId);
        } catch (estimateError) {
          console.warn('[karte-list-modal] estimate fetch failed', estimateError);
          estimateRecord = null;
        }
        try {
          inspectionRecords = await getInspectionRecordsByConstructionId(constructionId);
        } catch (inspectionError) {
          console.warn('[karte-list-modal] inspection fetch failed', inspectionError);
          inspectionRecords = [];
        }
      }
      openKarteModalByRecord(karteRecord, constructionReportRecord, inspectionRecords, estimateRecord);
    } catch (error) {
      openKarteModalError('レコード取得時にエラーが発生しました。');
    }
  }

  function openKarteModalByRecord(karteRecord, constructionReportRecord, inspectionRecords, estimateRecord) {
    closeKarteModal();
    var html = buildKarteHtmlForModal({
      karteRecord: karteRecord,
      constructionReportRecord: constructionReportRecord,
      inspectionRecords: inspectionRecords || [],
      estimateRecord: estimateRecord || null
    });
    var overlay = document.createElement('div');
    overlay.id = MODAL_ID;
    overlay.className = 'karte-list-modal-overlay';
    overlay.innerHTML =
      '<div class="karte-list-modal">' +
        '<div class="karte-list-modal-header">' +
          '<button type="button" class="karte-list-modal-close">×</button>' +
        '</div>' +
        '<div class="karte-list-modal-body">' +
          '<div class="karte-fit-viewport">' +
            html +
          '</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(overlay);
    bindModalCloseEvents(overlay);
    setupConstructionReportLinks(overlay, constructionReportRecord);
    setupInspectionLinks(overlay, inspectionRecords || []);
    setupEstimateLinks(overlay, estimateRecord || null);
    setupImageZoom(overlay);
    setupStackJumpNav(overlay);
    bindModalFitEvents(overlay);
    hydrateKarteImages(overlay);
  }

  function openKarteModalLoading() {
    closeKarteModal();
    var overlay = document.createElement('div');
    overlay.id = MODAL_ID;
    overlay.className = 'karte-list-modal-overlay';
    overlay.innerHTML =
      '<div class="karte-list-modal">' +
        '<div class="karte-list-modal-body">' +
          '<div class="karte-render-loading">カルテを読み込み中です...</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(overlay);
  }

  function openKarteModalError(message) {
    closeKarteModal();
    var overlay = document.createElement('div');
    overlay.id = MODAL_ID;
    overlay.className = 'karte-list-modal-overlay';
    overlay.innerHTML =
      '<div class="karte-list-modal">' +
        '<div class="karte-list-modal-body">' +
          '<div class="karte-render-error">' + escapeHtml(message) + '</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(overlay);
  }

  function closeKarteModal() {
    var current = document.getElementById(MODAL_ID);
    if (!current) return;
    if (typeof current._karteFitCleanup === 'function') {
      current._karteFitCleanup();
    }
    if (Array.isArray(current._karteImageBlobUrls)) {
      current._karteImageBlobUrls.forEach(function (url) {
        try { URL.revokeObjectURL(url); } catch (e) { /* ignore */ }
      });
    }
    closeImageLightbox();
    current.remove();
  }

  function bindModalCloseEvents(overlay) {
    var closeButton = overlay.querySelector('.karte-list-modal-close');
    if (closeButton) {
      closeButton.addEventListener('click', function (event) {
        event.preventDefault();
        event.stopPropagation();
        closeKarteModal();
      });
    }

    /**
     * 背景（カルテ本体以外）をクリック/タップしたら一覧へ戻る
     */
    overlay.addEventListener('click', function (event) {
      var target = event.target;
      if (!target || !target.closest) return;

      if (target.closest('.karte-list-modal-close')) return;
      if (target.closest('.karte-image-lightbox')) return;
      if (target.closest('.js-karte-image-zoom')) return;
      if (target.closest('.karte-dashboard-wrap')) return;
      if (target.closest('.karte-render-loading')) return;
      if (target.closest('.karte-render-error')) return;

      closeKarteModal();
    });
  }

  /**
   * 間取図・現場地図のクリックで拡大表示
   *
   * @param {HTMLElement} overlay
   */
  function setupImageZoom(overlay) {
    overlay.addEventListener('click', function (event) {
      var thumb =
        event.target &&
        event.target.closest &&
        event.target.closest('.js-karte-image-zoom');
      if (!thumb) return;

      event.preventDefault();
      event.stopPropagation();

      var img = thumb.querySelector('img');
      var src =
        (img && (img.currentSrc || img.src)) ||
        '';
      if (!src) return;

      openImageLightbox(src, thumb.getAttribute('data-filename') || '');
    }, true);
  }

  /**
   * 画像拡大ライトボックスを開く
   *
   * @param {string} src
   * @param {string} filename
   */
  function openImageLightbox(src, filename) {
    closeImageLightbox();

    var lightbox = document.createElement('div');
    lightbox.className = 'karte-image-lightbox';
    lightbox.innerHTML =
      '<div class="karte-image-lightbox-inner">' +
        '<button type="button" class="karte-image-lightbox-close" aria-label="閉じる">×</button>' +
        '<img src="' + escapeHtml(src) + '" alt="' + escapeHtml(filename || '') + '" />' +
      '</div>';

    document.body.appendChild(lightbox);

    var closeButton = lightbox.querySelector('.karte-image-lightbox-close');
    if (closeButton) {
      closeButton.addEventListener('click', function (event) {
        event.preventDefault();
        event.stopPropagation();
        closeImageLightbox();
      });
    }

    lightbox.addEventListener('click', function (event) {
      if (event.target === lightbox) closeImageLightbox();
    });
  }

  function closeImageLightbox() {
    var current = document.querySelector('.karte-image-lightbox');
    if (current) current.remove();
  }

  /**
   * 直リンク失敗時に XHR→Blob で画像を差し替える
   *
   * @param {HTMLElement} overlay
   */
  function hydrateKarteImages(overlay) {
    var imgs = Array.from(overlay.querySelectorAll('img[data-filekey]'));
    if (!imgs.length) return;

    var blobUrls = [];
    overlay._karteImageBlobUrls = blobUrls;

    imgs.forEach(function (imgEl) {
      var schedule = function () {
        if (typeof overlay._karteScheduleFit === 'function') {
          overlay._karteScheduleFit();
        } else {
          fitKarteModalContent(overlay);
        }
      };

      imgEl.addEventListener('load', schedule);
      imgEl.addEventListener('error', function () {
        tryHydrate();
      }, { once: true });

      var tryHydrate = function () {
        if (imgEl.complete && imgEl.naturalWidth > 0) {
          schedule();
          return;
        }

        var fileKey = imgEl.getAttribute('data-filekey');
        if (!fileKey) return;

        var url =
          kintone.api.url('/k/v1/file', true) +
          '?fileKey=' +
          encodeURIComponent(fileKey);

        var xhr = new XMLHttpRequest();
        xhr.open('GET', url, true);
        xhr.responseType = 'blob';
        xhr.withCredentials = true;
        xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest');
        xhr.onload = function () {
          if (xhr.status < 200 || xhr.status >= 300) {
            schedule();
            return;
          }
          var objUrl = URL.createObjectURL(xhr.response);
          blobUrls.push(objUrl);
          imgEl.src = objUrl;
          schedule();
        };
        xhr.onerror = schedule;
        xhr.send();
      };

      if (imgEl.complete) {
        if (imgEl.naturalWidth > 0) schedule();
        else tryHydrate();
      }
    });
  }

  /**
   * モーダル内カルテを画面サイズ・ブラウザ縮尺に合わせて fit
   *
   * @param {HTMLElement} overlay
   */
  function bindModalFitEvents(overlay) {
    var fitTimer = null;
    var safetyTimers = [];

    var scheduleFit = function () {
      if (fitTimer) clearTimeout(fitTimer);
      fitTimer = setTimeout(function () {
        fitTimer = null;
        if (!document.getElementById(MODAL_ID)) return;
        requestAnimationFrame(function () {
          fitKarteModalContent(overlay);
        });
      }, 32);
    };

    overlay._karteScheduleFit = scheduleFit;

    // 初回＋レイアウト安定待ち
    scheduleFit();
    safetyTimers = [80, 200, 500, 1200].map(function (ms) {
      return setTimeout(scheduleFit, ms);
    });

    window.addEventListener('resize', scheduleFit);
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', scheduleFit);
      window.visualViewport.addEventListener('scroll', scheduleFit);
    }

    var observers = [];
    if (typeof ResizeObserver !== 'undefined') {
      var body = overlay.querySelector('.karte-list-modal-body');
      var viewport = overlay.querySelector('.karte-fit-viewport');
      var content = viewport && viewport.firstElementChild;

      [body, viewport, content].forEach(function (el) {
        if (!el) return;
        var observer = new ResizeObserver(scheduleFit);
        observer.observe(el);
        observers.push(observer);
      });
    }

    overlay._karteFitCleanup = function () {
      if (fitTimer) clearTimeout(fitTimer);
      safetyTimers.forEach(function (id) { clearTimeout(id); });
      window.removeEventListener('resize', scheduleFit);
      if (window.visualViewport) {
        window.visualViewport.removeEventListener('resize', scheduleFit);
        window.visualViewport.removeEventListener('scroll', scheduleFit);
      }
      observers.forEach(function (observer) {
        observer.disconnect();
      });
      overlay._karteScheduleFit = null;
    };
  }

  /**
   * 狭い画面では縦積みスクロール、広い画面では従来の scale フィット
   *
   * @param {HTMLElement} overlay
   * @returns {boolean}
   */
  function syncResponsiveMode(overlay) {
    var narrow =
      window.innerWidth <= RESPONSIVE_MAX_WIDTH ||
      (
        window.matchMedia &&
        window.matchMedia('(max-width: ' + RESPONSIVE_MAX_WIDTH + 'px)').matches
      );
    overlay.classList.toggle('karte-list-modal--responsive', narrow);
    return narrow;
  }

  /**
   * レスポンシブ時のページ内ジャンプ
   *
   * @param {HTMLElement} overlay
   */
  function setupStackJumpNav(overlay) {
    overlay.addEventListener('click', function (event) {
      var button =
        event.target &&
        event.target.closest &&
        event.target.closest('.js-karte-stack-jump');
      if (!button) return;

      event.preventDefault();
      event.stopPropagation();

      var targetId = button.getAttribute('data-karte-stack-target');
      if (!targetId) return;

      var target = overlay.querySelector('#' + targetId);
      var viewport = overlay.querySelector('.karte-fit-viewport');
      if (!target || !viewport) return;

      if (typeof target.scrollIntoView === 'function') {
        target.scrollIntoView({
          behavior: 'smooth',
          block: 'start'
        });
      } else {
        viewport.scrollTop = Math.max(0, target.offsetTop - 8);
      }
    });
  }

  /**
   * カルテHTMLをモーダル表示領域に収まるよう scale する
   * （レスポンシブ縦積み時は scale せずスクロール表示）
   *
   * @param {HTMLElement} overlay
   */
  function fitKarteModalContent(overlay) {
    if (!overlay || overlay._karteFitting) return;

    var viewport = overlay.querySelector('.karte-fit-viewport');
    if (!viewport) return;

    var content = viewport.firstElementChild;
    if (!content) return;

    overlay._karteFitting = true;

    try {
      content.style.transform = 'none';
      content.style.marginLeft = '0';
      content.style.marginTop = '0';

      if (syncResponsiveMode(overlay)) {
        content.style.transformOrigin = 'top left';
        return;
      }

      var availW = viewport.clientWidth;
      var availH = viewport.clientHeight;
      var contentW = Math.max(
        content.scrollWidth,
        content.offsetWidth,
        content.getBoundingClientRect().width
      );
      var contentH = Math.max(
        content.scrollHeight,
        content.offsetHeight,
        content.getBoundingClientRect().height
      );

      if (!availW || !availH || !contentW || !contentH) return;

      // わずかに余裕を見て切り出しを防ぐ
      var scale = Math.min(availW / contentW, availH / contentH) * 0.99;
      if (!isFinite(scale) || scale <= 0) scale = 1;

      var scaledW = contentW * scale;
      var scaledH = contentH * scale;
      var offsetX = Math.max(0, (availW - scaledW) / 2);
      var offsetY = Math.max(0, (availH - scaledH) / 2);

      content.style.transformOrigin = 'top left';
      content.style.transform = 'scale(' + scale + ')';
      content.style.marginLeft = offsetX + 'px';
      content.style.marginTop = offsetY + 'px';
    } finally {
      overlay._karteFitting = false;
    }
  }

  function setupConstructionReportLinks(overlay, constructionReportRecord) {
    var links = overlay.querySelectorAll('.js-construction-report-link');
    if (!links.length) return;

    if (!constructionReportRecord) {
      disableAppLinks(links, '対応する工事報告レコードが見つかりません');
      return;
    }

    var constructionReportRecordId = getRecordId(constructionReportRecord);
    if (!constructionReportRecordId) {
      disableAppLinks(links, '工事報告のレコードIDを取得できません');
      return;
    }

    /**
     * kintone はレコードIDを #record= で扱う。
     * karteTarget もハッシュに付与する（?record= だと遷移時にクエリが消えることがある）。
     * 例: /k/294/show#record=2&karteTarget=billing
     */
    var detailUrl =
      location.origin +
      '/k/' +
      CONSTRUCTION_REPORT_APP_ID +
      '/show#record=' +
      encodeURIComponent(constructionReportRecordId);
    enableAppLinks(links, detailUrl, '工事報告の詳細を新しいタブで開く');
  }

  /**
   * 点検状況リンク: 点検・アフター290の最新レコード（点検完了日が最新）へ
   *
   * @param {HTMLElement} overlay
   * @param {Array<Object>} inspectionRecords
   */
  function setupInspectionLinks(overlay, inspectionRecords) {
    var links = overlay.querySelectorAll('.js-inspection-link');
    if (!links.length) return;

    var latestRecord =
      Array.isArray(inspectionRecords) && inspectionRecords.length
        ? inspectionRecords[0]
        : null;

    if (!latestRecord) {
      disableAppLinks(links, '対応する点検レコードが見つかりません');
      return;
    }

    var inspectionRecordId = getRecordId(latestRecord);
    if (!inspectionRecordId) {
      disableAppLinks(links, '点検レコードのIDを取得できません');
      return;
    }

    var detailUrl =
      location.origin +
      '/k/' +
      INSPECTION_APP_ID +
      '/show#record=' +
      encodeURIComponent(inspectionRecordId);

    enableAppLinks(links, detailUrl, '点検レコードの詳細を新しいタブで開く');
  }

  /**
   * 受注金額リンク: 見積289の最新レコードへ
   *
   * @param {HTMLElement} overlay
   * @param {Object|null} estimateRecord
   */
  function setupEstimateLinks(overlay, estimateRecord) {
    var links = overlay.querySelectorAll('.js-estimate-link');
    if (!links.length) return;

    var estimateId = estimateRecord && estimateRecord.$id
      ? String(estimateRecord.$id.value || '')
      : '';

    if (!estimateId) {
      disableAppLinks(links, '対応する見積がありません');
      return;
    }

    var detailUrl =
      location.origin +
      '/k/' +
      ESTIMATE_APP_ID +
      '/show#record=' +
      encodeURIComponent(estimateId);

    enableAppLinks(links, detailUrl, '見積レコードの詳細を新しいタブで開く');
  }

  async function getConstructionReportRecordByConstructionId(constructionId) {
    var escapedConstructionId = escapeKintoneQueryValue(constructionId);
    var response = await kintone.api(kintone.api.url('/k/v1/records.json', true), 'GET', {
      app: CONSTRUCTION_REPORT_APP_ID,
      query: CONSTRUCTION_ID_FIELD_CODE + ' = "' + escapedConstructionId + '" limit 1',
      fields: CONSTRUCTION_REPORT_FIELDS
    });
    return response.records[0] || null;
  }

  /**
   * 点検・アフター290から、同一工事IDかつ点検完了日ありの最新3件を取得
   *
   * @param {string} constructionId
   * @returns {Promise<Array<Object>>}
   */
  async function getInspectionRecordsByConstructionId(constructionId) {
    var normalizedId = String(constructionId == null ? '' : constructionId).trim();
    if (!normalizedId || !/^\d+(\.\d+)?$/.test(normalizedId)) {
      return [];
    }

    var response = await kintone.api(kintone.api.url('/k/v1/records.json', true), 'GET', {
      app: INSPECTION_APP_ID,
      query:
        INSPECTION_CONSTRUCTION_ID_FIELD_CODE + ' = ' + normalizedId +
        ' and ' + INSPECTION_COMPLETED_DATE_FIELD_CODE + ' != ""' +
        ' order by ' + INSPECTION_COMPLETED_DATE_FIELD_CODE + ' desc' +
        ' limit 3',
      fields: [
        '$id',
        INSPECTION_CONSTRUCTION_ID_FIELD_CODE,
        INSPECTION_COMPLETED_DATE_FIELD_CODE
      ]
    });

    return response.records || [];
  }

  /**
   * 見積289から、同一工事IDの最新1件を取得
   *
   * @param {string} constructionId
   * @returns {Promise<Object|null>}
   */
  async function getEstimateRecordByConstructionId(constructionId) {
    var normalizedId = String(constructionId == null ? '' : constructionId).trim();
    if (!normalizedId || !/^\d+(\.\d+)?$/.test(normalizedId)) {
      return null;
    }

    var response = await kintone.api(kintone.api.url('/k/v1/records.json', true), 'GET', {
      app: ESTIMATE_APP_ID,
      query:
        ESTIMATE_CONSTRUCTION_ID_FIELD_CODE + ' = ' + normalizedId +
        ' order by $id desc limit 1',
      fields: ESTIMATE_FIELDS
    });

    return response.records[0] || null;
  }

  function resolveKarteTarget(link) {
    var karteTarget = link.getAttribute('data-karte-target') || '';
    if (karteTarget) return karteTarget;

    var linkTitle = link.getAttribute('data-link-title') || '';
    return KARTE_TARGET_BY_TITLE[linkTitle] || '';
  }

  var KARTE_JUMP_STORAGE_KEY = 'karteJumpTarget';

  function stashKarteTarget(karteTarget) {
    if (!karteTarget) return;
    try {
      sessionStorage.setItem(KARTE_JUMP_STORAGE_KEY, karteTarget);
    } catch (error) {
      console.warn('[karte-list-modal] sessionStorage 保存失敗:', error);
    }
  }

  function enableAppLinks(links, detailUrl, titleText) {
    Array.from(links).forEach(function (link) {
      var karteTarget = resolveKarteTarget(link);
      var targetUrl = detailUrl;

      if (karteTarget) {
        targetUrl += '&karteTarget=' + encodeURIComponent(karteTarget);
      }

      link.setAttribute('href', targetUrl);
      link.setAttribute('target', '_blank');
      link.setAttribute('rel', 'noopener noreferrer');
      link.title = titleText || '詳細を新しいタブで開く';
      link.classList.remove('karte-construction-report-link--disabled');
      link.removeAttribute('aria-disabled');
      link.onclick = null;

      var newLink = link.cloneNode(true);
      newLink.addEventListener('click', function (event) {
        event.preventDefault();
        event.stopPropagation();
        stashKarteTarget(karteTarget);
        var openedWindow = window.open(targetUrl, '_blank');
        if (!openedWindow) location.href = targetUrl;
      }, true);
      
      if (link.parentNode) {
        link.parentNode.replaceChild(newLink, link);
      }
    });
  }

  function disableAppLinks(links, message) {
    Array.from(links).forEach(function (link) {
      link.removeAttribute('href');
      link.title = message;
      link.setAttribute('aria-disabled', 'true');
      link.classList.add('karte-construction-report-link--disabled');
    });
  }

  function buildKarteHtmlForModal(data) {
    if (window.KarteDetailRenderer && typeof window.KarteDetailRenderer.render === 'function') {
      return window.KarteDetailRenderer.render(data);
    }
    return '<div class="karte-render-error"><p>カルテHTML生成関数が見つかりません。</p></div>';
  }

  function getFieldValue(record, fieldCode) {
    if (!record || !record[fieldCode] || record[fieldCode].value == null) return '';
    return String(record[fieldCode].value).trim();
  }

  function escapeKintoneQueryValue(value) { return String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"'); }
  function escapeHtml(value) { return String(value == null ? '' : value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
})();