(function () {
  'use strict';

  /**
   * カルテアプリ
   */
  var TARGET_APP_ID = 318;

  /**
   * 工事報告アプリ
   */
  var CONSTRUCTION_REPORT_APP_ID = 294;

  /**
   * カルテ318と工事報告294を紐づけるフィールドコード
   */
  var CONSTRUCTION_ID_FIELD_CODE = '工事ID';

  /**
   * モーダルID
   */
  var MODAL_ID = 'karte-list-modal-overlay';

  /**
   * 読み込み確認用
   */
  window.__karteListModalVersion =
    'karte-list-modal-construction-link-2026-07-10-v1';

  /**
   * 現在一覧に表示されているレコード
   */
  var latestIndexRecords = [];

  /**
   * 一覧表示時にレコードを保持
   */
  kintone.events.on(
    'app.record.index.show',
    function (event) {
      latestIndexRecords = event.records || [];

      console.log(
        '[karte-list-modal] index.show records:',
        latestIndexRecords.length
      );

      return event;
    }
  );

  /**
   * イベント多重登録防止
   */
  if (!window.__karteListModalEventsBound) {
    window.__karteListModalEventsBound = true;

    /**
     * kintone標準詳細遷移より先に止めるため、
     * captureフェーズで取得する。
     */
    [
      'pointerdown',
      'mousedown',
      'click'
    ].forEach(function (eventName) {
      document.addEventListener(
        eventName,
        function (event) {
          handleDetailIconEvent(
            event,
            eventName
          );
        },
        true
      );
    });
  }

  /**
   * 一覧詳細アイコン押下処理
   *
   * @param {Event} event
   * @param {string} eventName
   */
  function handleDetailIconEvent(
    event,
    eventName
  ) {
    if (!isTargetApp()) {
      return;
    }

    /**
     * モーダル内の工事報告リンクは
     * 一覧詳細アイコン処理の対象外
     */
    if (
      event.target &&
      event.target.closest &&
      event.target.closest(
        '.js-construction-report-link'
      )
    ) {
      return;
    }

    var detailIcon =
      findDetailIconFromEvent(event);

    if (!detailIcon) {
      return;
    }

    /**
     * kintone標準の詳細画面遷移を停止
     */
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();

    console.log(
      '[karte-list-modal] blocked standard detail event:',
      eventName,
      detailIcon
    );

    /**
     * pointerdownとmousedownは止めるだけ。
     * click時のみモーダルを開く。
     */
    if (eventName !== 'click') {
      return;
    }

    var record =
      getRecordFromClickedDetailIcon(
        detailIcon
      );

    if (!record) {
      openKarteModalError(
        '一覧データから対象レコードを取得できませんでした。'
      );
      return;
    }

    var recordId = getRecordId(record);

    if (!recordId) {
      openKarteModalError(
        '対象レコードIDを取得できませんでした。'
      );
      return;
    }

    openKarteModalByRecordId(recordId);
  }

  /**
   * カルテ318か判定
   *
   * @returns {boolean}
   */
  function isTargetApp() {
    try {
      return (
        Number(kintone.app.getId()) ===
        TARGET_APP_ID
      );
    } catch (error) {
      return false;
    }
  }

  /**
   * クリック位置から詳細アイコンを取得
   *
   * @param {Event} event
   * @returns {Element|null}
   */
  function findDetailIconFromEvent(event) {
    var target = event.target;

    if (!target || !target.closest) {
      return null;
    }

    /**
     * 詳細アイコン自体
     */
    var icon = target.closest(
      '.recordlist-detail-gaia'
    );

    if (icon) {
      return icon;
    }

    /**
     * 詳細アイコンが入っているtd
     */
    var cell = target.closest('td');

    if (cell) {
      icon = cell.querySelector(
        '.recordlist-detail-gaia'
      );

      if (icon) {
        return icon;
      }
    }

    /**
     * composedPathも確認
     */
    if (
      typeof event.composedPath ===
      'function'
    ) {
      var path = event.composedPath();

      for (
        var i = 0;
        i < path.length;
        i++
      ) {
        var element = path[i];

        if (
          !element ||
          !element.classList
        ) {
          continue;
        }

        if (
          element.classList.contains(
            'recordlist-detail-gaia'
          )
        ) {
          return element;
        }

        if (element.tagName === 'TD') {
          icon =
            element.querySelector &&
            element.querySelector(
              '.recordlist-detail-gaia'
            );

          if (icon) {
            return icon;
          }
        }
      }
    }

    return null;
  }

  /**
   * 押された行に対応するレコードを取得
   *
   * @param {Element} detailIcon
   * @returns {Object|null}
   */
  function getRecordFromClickedDetailIcon(
    detailIcon
  ) {
    var row = detailIcon.closest('tr');

    if (!row) {
      return null;
    }

    /**
     * 同じtbody内にある詳細アイコン付き行を取得
     */
    var tbody = row.closest('tbody');

    if (!tbody) {
      return null;
    }

    var rows = Array.from(
      tbody.querySelectorAll('tr')
    ).filter(function (tableRow) {
      return tableRow.querySelector(
        '.recordlist-detail-gaia'
      );
    });

    var rowIndex = rows.indexOf(row);

    console.log(
      '[karte-list-modal] rowIndex:',
      rowIndex,
      'records:',
      latestIndexRecords.length
    );

    if (rowIndex < 0) {
      return null;
    }

    return latestIndexRecords[rowIndex] || null;
  }

  /**
   * レコードID取得
   *
   * @param {Object} record
   * @returns {string|null}
   */
  function getRecordId(record) {
    if (!record) {
      return null;
    }

    if (
      record.$id &&
      record.$id.value != null &&
      record.$id.value !== ''
    ) {
      return String(record.$id.value);
    }

    if (
      record.レコード番号 &&
      record.レコード番号.value != null &&
      record.レコード番号.value !== ''
    ) {
      return String(
        record.レコード番号.value
      );
    }

    if (
      record.recordId &&
      record.recordId.value != null &&
      record.recordId.value !== ''
    ) {
      return String(
        record.recordId.value
      );
    }

    return null;
  }

  /**
   * カルテ318のレコードを取得してモーダル表示
   *
   * @param {string} recordId
   */
  async function openKarteModalByRecordId(
    recordId
  ) {
    openKarteModalLoading();

    try {
      var response = await kintone.api(
        kintone.api.url(
          '/k/v1/record.json',
          true
        ),
        'GET',
        {
          app: TARGET_APP_ID,
          id: recordId
        }
      );

      await openKarteModalByRecord(
        response.record
      );
    } catch (error) {
      console.error(
        '[karte-list-modal] record fetch error:',
        error
      );

      openKarteModalError(
        'レコード取得時にエラーが発生しました。Consoleを確認してください。'
      );
    }
  }

  /**
   * カルテモーダル表示
   *
   * @param {Object} record
   */
  async function openKarteModalByRecord(
    record
  ) {
    closeKarteModal();

    var html =
      buildKarteHtmlForModal(record);

    var overlay =
      document.createElement('div');

    overlay.id = MODAL_ID;
    overlay.className =
      'karte-list-modal-overlay';

    overlay.innerHTML =
      '<div class="karte-list-modal">' +

        '<div class="karte-list-modal-header">' +
          '<button ' +
            'type="button" ' +
            'class="karte-list-modal-close" ' +
            'aria-label="閉じる"' +
          '>' +
            '×' +
          '</button>' +
        '</div>' +

        '<div class="karte-list-modal-body">' +
          html +
        '</div>' +

      '</div>';

    document.body.appendChild(overlay);

    bindModalCloseEvents(overlay);

    /**
     * モーダル内の3つの青いアイコンへ
     * 工事報告294の詳細URLを設定
     */
    await setupConstructionReportLinks(
      overlay,
      record
    );
  }

  /**
   * 読み込み中モーダル
   */
  function openKarteModalLoading() {
    closeKarteModal();

    var overlay =
      document.createElement('div');

    overlay.id = MODAL_ID;
    overlay.className =
      'karte-list-modal-overlay';

    overlay.innerHTML =
      '<div class="karte-list-modal">' +

        '<div class="karte-list-modal-header">' +
          '<button ' +
            'type="button" ' +
            'class="karte-list-modal-close" ' +
            'aria-label="閉じる"' +
          '>' +
            '×' +
          '</button>' +
        '</div>' +

        '<div class="karte-list-modal-body">' +
          '<div class="karte-render-loading">' +
            'カルテを読み込み中です...' +
          '</div>' +
        '</div>' +

      '</div>';

    document.body.appendChild(overlay);

    bindModalCloseEvents(overlay);
  }

  /**
   * エラーモーダル
   *
   * @param {string} message
   */
  function openKarteModalError(message) {
    closeKarteModal();

    var overlay =
      document.createElement('div');

    overlay.id = MODAL_ID;
    overlay.className =
      'karte-list-modal-overlay';

    overlay.innerHTML =
      '<div class="karte-list-modal">' +

        '<div class="karte-list-modal-header">' +
          '<button ' +
            'type="button" ' +
            'class="karte-list-modal-close" ' +
            'aria-label="閉じる"' +
          '>' +
            '×' +
          '</button>' +
        '</div>' +

        '<div class="karte-list-modal-body">' +
          '<div class="karte-render-error">' +
            escapeHtml(message) +
          '</div>' +
        '</div>' +

      '</div>';

    document.body.appendChild(overlay);

    bindModalCloseEvents(overlay);
  }

  /**
   * モーダルを閉じる
   */
  function closeKarteModal() {
    var current =
      document.getElementById(MODAL_ID);

    if (current) {
      current.remove();
    }
  }

  /**
   * モーダル閉じるイベント
   *
   * @param {Element} overlay
   */
  function bindModalCloseEvents(overlay) {
    var closeButton =
      overlay.querySelector(
        '.karte-list-modal-close'
      );

    if (closeButton) {
      closeButton.addEventListener(
        'click',
        closeKarteModal
      );
    }

    /**
     * モーダル外側を押した場合も閉じる
     */
    overlay.addEventListener(
      'click',
      function (event) {
        if (event.target === overlay) {
          closeKarteModal();
        }
      }
    );
  }

  /**
   * 青いアイコンへ工事報告リンクを設定
   *
   * 請求先・営業報告・工事報告の3つとも、
   * 同じ工事報告294の詳細レコードへ遷移する。
   *
   * @param {Element} overlay
   * @param {Object} karteRecord
   */
  async function setupConstructionReportLinks(
    overlay,
    karteRecord
  ) {
    var links = overlay.querySelectorAll(
      '.js-construction-report-link'
    );

    if (!links.length) {
      console.warn(
        '[karte-list-modal] ' +
        '.js-construction-report-link が見つかりません。'
      );
      return;
    }

    disableConstructionReportLinks(
      links,
      '工事報告を確認中です'
    );

    var constructionId = getFieldValue(
      karteRecord,
      CONSTRUCTION_ID_FIELD_CODE
    );

    if (!constructionId) {
      console.error(
        '[karte-list-modal] ' +
        'カルテレコードに工事IDがありません。',
        karteRecord
      );

      disableConstructionReportLinks(
        links,
        'カルテに工事IDが登録されていません'
      );

      return;
    }

    try {
      var constructionReportRecord =
        await getConstructionReportRecordByConstructionId(
          constructionId
        );

      if (!constructionReportRecord) {
        console.error(
          '[karte-list-modal] ' +
          '対応する工事報告レコードが見つかりません。',
          {
            constructionId:
              constructionId,
            appId:
              CONSTRUCTION_REPORT_APP_ID
          }
        );

        disableConstructionReportLinks(
          links,
          '対応する工事報告レコードが見つかりません'
        );

        return;
      }

      var constructionReportRecordId =
        getRecordId(
          constructionReportRecord
        );

      if (!constructionReportRecordId) {
        console.error(
          '[karte-list-modal] ' +
          '工事報告のレコードIDを取得できません。',
          constructionReportRecord
        );

        disableConstructionReportLinks(
          links,
          '工事報告のレコードIDを取得できません'
        );

        return;
      }

      var detailUrl =
        location.origin +
        '/k/' +
        CONSTRUCTION_REPORT_APP_ID +
        '/show#record=' +
        encodeURIComponent(
          constructionReportRecordId
        );

      enableConstructionReportLinks(
        links,
        detailUrl
      );

      console.log(
        '[karte-list-modal] ' +
        '工事報告リンク設定完了:',
        {
          constructionId:
            constructionId,
          recordId:
            constructionReportRecordId,
          url:
            detailUrl,
          linkCount:
            links.length
        }
      );
    } catch (error) {
      console.error(
        '[karte-list-modal] ' +
        '工事報告リンク設定エラー:',
        error
      );

      disableConstructionReportLinks(
        links,
        '工事報告の取得に失敗しました'
      );
    }
  }

  /**
   * 工事IDで工事報告294を検索
   *
   * @param {string} constructionId
   * @returns {Object|null}
   */
  async function getConstructionReportRecordByConstructionId(
    constructionId
  ) {
    var escapedConstructionId =
      escapeKintoneQueryValue(
        constructionId
      );

    var response = await kintone.api(
      kintone.api.url(
        '/k/v1/records.json',
        true
      ),
      'GET',
      {
        app:
          CONSTRUCTION_REPORT_APP_ID,

        query:
          CONSTRUCTION_ID_FIELD_CODE +
          ' = "' +
          escapedConstructionId +
          '" limit 1',

        fields: [
          '$id',
          CONSTRUCTION_ID_FIELD_CODE
        ]
      }
    );

    return response.records[0] || null;
  }

  /**
   * リンクを有効化
   *
   * @param {NodeList|Array} links
   * @param {string} detailUrl
   */
  function enableConstructionReportLinks(
    links,
    detailUrl
  ) {
    Array.from(links).forEach(function (link) {
      link.setAttribute('href', detailUrl);
      link.setAttribute('target', '_blank');
      link.setAttribute('rel', 'noopener noreferrer');
  
      link.title =
        '工事報告の詳細を新しいタブで開く';
  
      link.classList.remove(
        'karte-construction-report-link--disabled'
      );
  
      link.removeAttribute('aria-disabled');
  
      /*
       * 以前のクリック処理が残っている可能性を避ける。
       */
      link.onclick = null;
  
      /*
       * 青いアイコンを押したとき、
       * 工事報告294の詳細画面を新しいタブで開く。
       */
      link.addEventListener(
        'click',
        function (event) {
          event.preventDefault();
          event.stopPropagation();
          event.stopImmediatePropagation();
  
          console.log(
            '[karte-list-modal] 工事報告リンククリック:',
            detailUrl
          );
  
          var openedWindow = window.open(
            detailUrl,
            '_blank'
          );
  
          /*
           * ブラウザで新規タブがブロックされた場合の予備処理。
           */
          if (!openedWindow) {
            console.warn(
              '[karte-list-modal] 新しいタブがブロックされました。'
            );
  
            location.href = detailUrl;
            return;
          }
  
          try {
            openedWindow.opener = null;
          } catch (error) {
            console.warn(
              '[karte-list-modal] opener設定を変更できませんでした。',
              error
            );
          }
        },
        true
      );
    });
  }

  /**
   * リンクを無効化
   *
   * @param {NodeList|Array} links
   * @param {string} message
   */
  function disableConstructionReportLinks(
    links,
    message
  ) {
    Array.from(links).forEach(
      function (link) {
        link.removeAttribute('href');
        link.removeAttribute('target');
        link.removeAttribute('rel');

        link.title = message;

        link.setAttribute(
          'aria-disabled',
          'true'
        );

        link.classList.add(
          'karte-construction-report-link--disabled'
        );
      }
    );
  }

  /**
   * カルテHTML生成
   *
   * @param {Object} record
   * @returns {string}
   */
  function buildKarteHtmlForModal(record) {
    if (
      window.KarteDetailRenderer &&
      typeof window.KarteDetailRenderer.render ===
        'function'
    ) {
      return window.KarteDetailRenderer.render(
        record
      );
    }

    return (
      '<div class="karte-render-error">' +
        '<p>' +
          'カルテHTML生成関数が見つかりません。' +
        '</p>' +
        '<p>' +
          'pc-detail.js が先に読み込まれているか確認してください。' +
        '</p>' +
      '</div>'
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

    return String(
      record[fieldCode].value
    ).trim();
  }

  /**
   * kintoneクエリ用エスケープ
   *
   * @param {*} value
   * @returns {string}
   */
  function escapeKintoneQueryValue(value) {
    return String(value)
      .replace(/\\/g, '\\\\')
      .replace(/"/g, '\\"');
  }

  /**
   * HTMLエスケープ
   *
   * @param {*} value
   * @returns {string}
   */
  function escapeHtml(value) {
    return String(
      value == null ? '' : value
    )
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
})();