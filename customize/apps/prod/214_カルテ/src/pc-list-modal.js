(function () {
  'use strict';

  var TARGET_APP_ID = Number(kintone.app.getId());
  var CONSTRUCTION_REPORT_APP_ID = 97;
  var INSPECTION_APP_ID = 123;
  var ESTIMATE_APP_ID = 141;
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

  window.__karteListModalVersion = 'karte-list-modal-pinch-zoom-mobile-prod214-2026-08-28-v4';

  /** この幅以下で縦積みレスポンシブ表示（一覧モーダルでは未使用） */
  var RESPONSIVE_MAX_WIDTH = 900;
  var ZOOM_MIN = 0.5;
  var ZOOM_MAX = 6;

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
    if (supportsTouchPinchZoom()) {
      overlay.classList.add('karte-list-modal-overlay--touch-zoom');
    }
    bindModalCloseEvents(overlay);
    setupConstructionReportLinks(overlay, constructionReportRecord);
    setupInspectionLinks(overlay, inspectionRecords || []);
    setupEstimateLinks(overlay, estimateRecord || null);
    setupImageZoom(overlay);
    setupStackJumpNav(overlay);
    bindModalFitEvents(overlay);
    bindModalZoomGestures(overlay);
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
      var onViewportResize = function () {
        var zoomState = overlay._karteZoomState;
        if (zoomState && (zoomState.pinching || zoomState.userScale > 1.01)) return;
        scheduleFit();
      };
      window.visualViewport.addEventListener('resize', onViewportResize);
      window.visualViewport.addEventListener('scroll', onViewportResize);
      overlay._karteViewportResize = onViewportResize;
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
      if (window.visualViewport && overlay._karteViewportResize) {
        window.visualViewport.removeEventListener('resize', overlay._karteViewportResize);
        window.visualViewport.removeEventListener('scroll', overlay._karteViewportResize);
        overlay._karteViewportResize = null;
      }
      observers.forEach(function (observer) {
        observer.disconnect();
      });
      overlay._karteScheduleFit = null;
    };
  }

  /**
   * タッチ端末かどうか（ピンチズーム対象）
   *
   * @returns {boolean}
   */
  function supportsTouchPinchZoom() {
    return (
      ('ontouchstart' in window) ||
      (navigator.maxTouchPoints && navigator.maxTouchPoints > 0)
    );
  }

  /**
   * ズーム状態（自動フィット + ユーザー操作）
   *
   * @param {HTMLElement} overlay
   * @returns {Object}
   */
  function getZoomState(overlay) {
    if (!overlay._karteZoomState) {
      overlay._karteZoomState = {
        baseScale: 1,
        userScale: 1,
        offsetX: 0,
        offsetY: 0,
        panX: 0,
        panY: 0,
        pinching: false,
        panning: false,
        innerScrollTarget: null
      };
    }
    return overlay._karteZoomState;
  }

  /**
   * タッチ開始位置が縦スクロール可能な block-body か判定
   *
   * @param {EventTarget|null} target
   * @returns {HTMLElement|null}
   */
  function getScrollableTouchTarget(target) {
    var el =
      target &&
      target.closest &&
      target.closest('.karte-dashboard-wrap .block-body');
    while (el) {
      var style = window.getComputedStyle(el);
      var overflowY = style.overflowY;
      if (
        (overflowY === 'auto' || overflowY === 'scroll') &&
        el.scrollHeight > el.clientHeight + 1
      ) {
        return el;
      }
      var parent = el.parentElement;
      el =
        parent &&
        parent.closest &&
        parent.closest('.karte-dashboard-wrap .block-body');
    }
    return null;
  }

  /**
   * ピンチ中心を固定したまま userScale を変えたとき pan を補正
   *
   * @param {Object} state
   * @param {number} focalX viewport 内 X
   * @param {number} focalY viewport 内 Y
   * @param {number} prevUserScale
   * @param {number} nextUserScale
   */
  function adjustPanForPinchFocalPoint(state, focalX, focalY, prevUserScale, nextUserScale) {
    if (!prevUserScale || prevUserScale <= 0.001) return;
    if (Math.abs(nextUserScale - prevUserScale) < 0.0001) return;

    var ratio = nextUserScale / prevUserScale;
    state.panX = focalX - state.offsetX - (focalX - state.offsetX - state.panX) * ratio;
    state.panY = focalY - state.offsetY - (focalY - state.offsetY - state.panY) * ratio;
  }

  /**
   * 2本指タッチの中点を viewport 座標で返す
   *
   * @param {HTMLElement} viewport
   * @param {TouchList} touches
   * @returns {{x:number,y:number}}
   */
  function getPinchFocalPoint(viewport, touches) {
    var rect = viewport.getBoundingClientRect();
    return {
      x: (touches[0].clientX + touches[1].clientX) / 2 - rect.left,
      y: (touches[0].clientY + touches[1].clientY) / 2 - rect.top
    };
  }

  /**
   * 自動フィットとユーザー拡大を合成して反映
   *
   * @param {HTMLElement} overlay
   */
  function applyKarteTransform(overlay) {
    var viewport = overlay.querySelector('.karte-fit-viewport');
    var content = viewport && viewport.firstElementChild;
    if (!content) return;

    var state = getZoomState(overlay);
    var scale = state.baseScale * state.userScale;
    var offsetX = state.offsetX + state.panX;
    var offsetY = state.offsetY + state.panY;

    content.style.transformOrigin = 'top left';
    content.style.transform = 'scale(' + scale + ')';
    content.style.marginLeft = offsetX + 'px';
    content.style.marginTop = offsetY + 'px';

    overlay.classList.toggle('karte-list-modal--zoomed', state.userScale > 1.01);
  }

  /**
   * モバイル向けピンチズーム・ドラッグ移動
   *
   * @param {HTMLElement} overlay
   */
  function bindModalZoomGestures(overlay) {
    if (!supportsTouchPinchZoom()) return;

    var viewport = overlay.querySelector('.karte-fit-viewport');
    if (!viewport) return;

    var pinchStartDist = 0;
    var pinchStartScale = 1;
    var panStartX = 0;
    var panStartY = 0;
    var panOriginX = 0;
    var panOriginY = 0;

    var onTouchStart = function (event) {
      if (event.touches.length === 2) {
        var state = getZoomState(overlay);
        state.pinching = true;
        state.panning = false;
        state.innerScrollTarget = null;
        pinchStartScale = state.userScale;
        var dx = event.touches[0].clientX - event.touches[1].clientX;
        var dy = event.touches[0].clientY - event.touches[1].clientY;
        pinchStartDist = Math.sqrt(dx * dx + dy * dy) || 1;
        event.preventDefault();
        return;
      }

      if (event.touches.length === 1) {
        var zoomState = getZoomState(overlay);
        var scrollTarget = getScrollableTouchTarget(event.target);
        if (scrollTarget) {
          zoomState.innerScrollTarget = scrollTarget;
          zoomState.panning = false;
          return;
        }
        zoomState.innerScrollTarget = null;
        if (zoomState.userScale > 1.01) {
          zoomState.panning = true;
          panStartX = event.touches[0].clientX;
          panStartY = event.touches[0].clientY;
          panOriginX = zoomState.panX;
          panOriginY = zoomState.panY;
        }
      }
    };

    var onTouchMove = function (event) {
      var state = getZoomState(overlay);

      if (event.touches.length === 2 && state.pinching) {
        var prevUserScale = state.userScale;
        var dx = event.touches[0].clientX - event.touches[1].clientX;
        var dy = event.touches[0].clientY - event.touches[1].clientY;
        var dist = Math.sqrt(dx * dx + dy * dy) || 1;
        var nextUserScale = Math.max(
          ZOOM_MIN,
          Math.min(ZOOM_MAX, pinchStartScale * (dist / pinchStartDist))
        );
        if (nextUserScale <= 1.001) {
          state.userScale = 1;
          state.panX = 0;
          state.panY = 0;
        } else {
          var focal = getPinchFocalPoint(viewport, event.touches);
          adjustPanForPinchFocalPoint(
            state,
            focal.x,
            focal.y,
            prevUserScale,
            nextUserScale
          );
          state.userScale = nextUserScale;
        }
        applyKarteTransform(overlay);
        event.preventDefault();
        return;
      }

      if (event.touches.length === 1 && state.innerScrollTarget) {
        return;
      }

      if (event.touches.length === 1 && state.panning) {
        state.panX = panOriginX + (event.touches[0].clientX - panStartX);
        state.panY = panOriginY + (event.touches[0].clientY - panStartY);
        applyKarteTransform(overlay);
        event.preventDefault();
      }
    };

    var onTouchEnd = function (event) {
      var state = getZoomState(overlay);
      if (event.touches.length < 2) state.pinching = false;
      if (event.touches.length < 1) {
        state.panning = false;
        state.innerScrollTarget = null;
      }
    };

    viewport.addEventListener('touchstart', onTouchStart, { passive: false });
    viewport.addEventListener('touchmove', onTouchMove, { passive: false });
    viewport.addEventListener('touchend', onTouchEnd);
    viewport.addEventListener('touchcancel', onTouchEnd);

    overlay._karteZoomCleanup = function () {
      viewport.removeEventListener('touchstart', onTouchStart);
      viewport.removeEventListener('touchmove', onTouchMove);
      viewport.removeEventListener('touchend', onTouchEnd);
      viewport.removeEventListener('touchcancel', onTouchEnd);
      overlay._karteZoomCleanup = null;
      overlay._karteZoomState = null;
    };

    var prevCleanup = overlay._karteFitCleanup;
    overlay._karteFitCleanup = function () {
      if (typeof overlay._karteZoomCleanup === 'function') {
        overlay._karteZoomCleanup();
      }
      if (typeof prevCleanup === 'function') {
        prevCleanup();
      }
    };
  }

  /**
   * 一覧モーダルは常に4列 + scale フィット（縦積みレスポンシブは使わない）
   *
   * @param {HTMLElement} overlay
   * @returns {boolean}
   */
  function syncResponsiveMode(overlay) {
    overlay.classList.remove('karte-list-modal--responsive');
    return false;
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
   * block-body の高さスタイルをクリア
   *
   * @param {HTMLElement|null} body
   */
  function clearBlockBodyHeight(body) {
    if (!body) return;
    body.style.height = '';
    body.style.minHeight = '';
    body.style.maxHeight = '';
  }

  /**
   * block-body に高さを設定（最小 40px）
   *
   * @param {HTMLElement|null} body
   * @param {number} targetHeight
   */
  function applyBlockBodyHeight(body, targetHeight) {
    if (!body || !isFinite(targetHeight)) return;
    var height = Math.max(40, Math.floor(targetHeight));
    body.style.height = height + 'px';
    body.style.minHeight = height + 'px';
    body.style.maxHeight = height + 'px';
  }

  /**
   * 受注金額・建物詳細の底面をモニタリング状況の底面に揃える
   * （scale 前の layout 高さで同期）
   *
   * @param {HTMLElement} overlay
   */
  function syncOrderAndBuildingHeightsToMonitoring(overlay) {
    var orderBody = overlay.querySelector('.block-body--order-amount');
    var buildingBody = overlay.querySelector('.block-body--building-detail');
    var monitoringBody = overlay.querySelector('.block-body--monitoring');

    clearBlockBodyHeight(orderBody);
    clearBlockBodyHeight(buildingBody);

    if (!monitoringBody) {
      if (orderBody && buildingBody) {
        applyBlockBodyHeight(buildingBody, orderBody.offsetHeight);
      }
      return;
    }

    var pass;
    for (pass = 0; pass < 2; pass++) {
      var monitoringBottom = monitoringBody.getBoundingClientRect().bottom;

      if (buildingBody) {
        var buildingTop = buildingBody.getBoundingClientRect().top;
        applyBlockBodyHeight(buildingBody, monitoringBottom - buildingTop);
      }

      if (orderBody) {
        var orderTop = orderBody.getBoundingClientRect().top;
        applyBlockBodyHeight(orderBody, monitoringBottom - orderTop);
      }
    }
  }

  /**
   * 作業者タイトル上面を現場地図タイトル上面に揃える
   *
   * @param {HTMLElement} overlay
   */
  function syncWorkersTopToSiteMapTitle(overlay) {
    var workersSection = overlay.querySelector('#karte-stack-worker');
    var siteMapSection = overlay.querySelector('#karte-stack-siteMap');
    if (!workersSection || !siteMapSection) return;

    workersSection.style.marginTop = '0px';

    var workersTitle = workersSection.querySelector('.block-title');
    var siteMapTitle = siteMapSection.querySelector('.block-title');
    if (!workersTitle || !siteMapTitle) return;

    var workersTop = workersTitle.getBoundingClientRect().top;
    var siteMapTop = siteMapTitle.getBoundingClientRect().top;
    var delta = Math.round(siteMapTop - workersTop);

    if (!isFinite(delta) || Math.abs(delta) < 1) return;

    workersSection.style.marginTop = delta + 'px';
  }

  /**
   * ヘッダー右端を建物詳細セクション右端に揃える
   *
   * @param {HTMLElement} overlay
   */
  function syncHeaderWidthToBuildingDetail(overlay) {
    var headerRow = overlay.querySelector('.karte-header-row');
    var building = overlay.querySelector('#karte-stack-constructionDetail');
    if (!headerRow || !building) return;

    headerRow.style.width = '';

    var headerLeft = headerRow.getBoundingClientRect().left;
    var buildingRight = building.getBoundingClientRect().right;
    var width = Math.round(buildingRight - headerLeft);

    if (!isFinite(width) || width < 120) return;

    headerRow.style.width = width + 'px';
  }

  /**
   * 右列（施工履歴〜現場地図）の上面をヘッダー「完了日」上面に揃える
   *
   * @param {HTMLElement} overlay
   */
  function syncRightColumnTopToHeader(overlay) {
    var headerStrip = overlay.querySelector('#karte-stack-construction-dates');
    var rightCol = overlay.querySelector('.karte-column-sub--right');
    if (!headerStrip || !rightCol) return;

    rightCol.style.marginTop = '0px';

    var headerTop = headerStrip.getBoundingClientRect().top;
    var rightTop = rightCol.getBoundingClientRect().top;
    var delta = Math.round(rightTop - headerTop);

    if (!isFinite(delta) || Math.abs(delta) < 1) return;

    rightCol.style.marginTop = -delta + 'px';
  }

  /**
   * 現場地図セクションの底面を作業者セクションの底面に揃える
   *
   * @param {HTMLElement} overlay
   */
  function syncMapBottomToWorkersBottom(overlay) {
    var workers = overlay.querySelector('#karte-stack-worker');
    var mapSection = overlay.querySelector('#karte-stack-siteMap');
    var mapBody =
      (mapSection && mapSection.querySelector('.block-body--map-small')) ||
      overlay.querySelector('.block-body--map-small');
    if (!workers || !mapSection || !mapBody) return;

    mapBody.style.height = '';
    mapBody.style.minHeight = '';
    mapBody.style.maxHeight = '';

    var workersRect = workers.getBoundingClientRect();
    var mapSectionRect = mapSection.getBoundingClientRect();
    var mapBodyRect = mapBody.getBoundingClientRect();

    var titleHeight = Math.max(0, mapSectionRect.height - mapBodyRect.height);
    var targetSectionHeight = workersRect.bottom - mapSectionRect.top;
    var targetBodyHeight = Math.floor(targetSectionHeight - titleHeight);

    if (!isFinite(targetBodyHeight) || targetBodyHeight < 40) {
      targetBodyHeight = 40;
    }

    mapBody.style.height = targetBodyHeight + 'px';
    mapBody.style.minHeight = targetBodyHeight + 'px';
    mapBody.style.maxHeight = targetBodyHeight + 'px';
  }

  /**
   * 長い値テキストを1行に収めるようフォントサイズを縮小
   *
   * @param {HTMLElement} overlay
   */
  function fitShrinkValueTexts(overlay) {
    var nodes = overlay.querySelectorAll('.mini-row-value--shrink-fit');
    if (!nodes.length) return;

    Array.prototype.forEach.call(nodes, function (el) {
      el.style.fontSize = '';
      var computed = window.getComputedStyle(el);
      var baseSize = parseFloat(computed.fontSize) || 12;
      var size = baseSize;
      var minSize = 7;

      while (size > minSize && el.scrollWidth > el.clientWidth + 1) {
        size -= 0.5;
        el.style.fontSize = size + 'px';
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

    var zoomState = getZoomState(overlay);
    if (zoomState.pinching) return;

    var viewport = overlay.querySelector('.karte-fit-viewport');
    if (!viewport) return;

    var content = viewport.firstElementChild;
    if (!content) return;

    overlay._karteFitting = true;

    try {
      content.style.transform = 'none';
      content.style.marginLeft = '0';
      content.style.marginTop = '0';

      syncRightColumnTopToHeader(overlay);
      syncOrderAndBuildingHeightsToMonitoring(overlay);
      syncWorkersTopToSiteMapTitle(overlay);
      syncHeaderWidthToBuildingDetail(overlay);
      syncMapBottomToWorkersBottom(overlay);
      fitShrinkValueTexts(overlay);

      syncResponsiveMode(overlay);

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

      zoomState.baseScale = scale;
      zoomState.offsetX = offsetX;
      zoomState.offsetY = offsetY;
      applyKarteTransform(overlay);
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
     * 例: /k/97/show#record=2&karteTarget=billing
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
   * 点検状況リンク: 点検・アフター123の最新レコード（点検完了日が最新）へ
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
   * 受注金額リンク: 見積141の最新レコードへ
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
   * 点検・アフター123から、同一工事IDかつ点検完了日ありの最新3件を取得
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
   * 見積141から、同一工事IDの最新1件を取得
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