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
   * カルテ318と工事報告294を紐づける
   * フィールドコード
   */
  var CONSTRUCTION_ID_FIELD_CODE =
    '工事ID';

  /**
   * モーダルID
   */
  var MODAL_ID =
    'karte-list-modal-overlay';

  /**
   * 工事報告294から取得するフィールド
   *
   * 請求先・工事先表示用
   */
  var CONSTRUCTION_REPORT_FIELDS = [
    '$id',
    CONSTRUCTION_ID_FIELD_CODE,

    /**
     * 請求先
     */
    '請求先ご氏名',
    '担当者名',
    '文字列__1行__7',
    '文字列__複数行__0',
    '電話番号',

    /**
     * 工事先
     */
    '顧客名',
    '現場場所'
  ];

  /**
   * 読み込み確認用
   */
  window.__karteListModalVersion =
    'karte-list-modal-data-2026-07-13-v1';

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
      latestIndexRecords =
        event.records || [];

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
    window.__karteListModalEventsBound =
      true;

    /**
     * kintone標準詳細遷移より先に止めるため、
     * captureフェーズで取得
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
     * モーダル内の青いアイコンは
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
     * pointerdownとmousedownは止めるだけ
     * click時のみモーダルを開く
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

    var recordId =
      getRecordId(record);

    if (!recordId) {
      openKarteModalError(
        '対象レコードIDを取得できませんでした。'
      );

      return;
    }

    openKarteModalByRecordId(
      recordId
    );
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
    var target =
      event.target;

    if (
      !target ||
      !target.closest
    ) {
      return null;
    }

    /**
     * 詳細アイコン自体
     */
    var icon =
      target.closest(
        '.recordlist-detail-gaia'
      );

    if (icon) {
      return icon;
    }

    /**
     * 詳細アイコンが入っているtd
     */
    var cell =
      target.closest('td');

    if (cell) {
      icon =
        cell.querySelector(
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
      var path =
        event.composedPath();

      for (
        var i = 0;
        i < path.length;
        i++
      ) {
        var element =
          path[i];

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

        if (
          element.tagName === 'TD'
        ) {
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
   * 押された一覧行に対応するレコードを取得
   *
   * @param {Element} detailIcon
   * @returns {Object|null}
   */
  function getRecordFromClickedDetailIcon(
    detailIcon
  ) {
    var row =
      detailIcon.closest('tr');

    if (!row) {
      return null;
    }

    var tbody =
      row.closest('tbody');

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

    var rowIndex =
      rows.indexOf(row);

    console.log(
      '[karte-list-modal] rowIndex:',
      rowIndex,
      'records:',
      latestIndexRecords.length
    );

    if (rowIndex < 0) {
      return null;
    }

    return (
      latestIndexRecords[rowIndex] ||
      null
    );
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
      return String(
        record.$id.value
      );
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
   * カルテ318と工事報告294を取得して
   * モーダル表示
   *
   * @param {string} recordId
   */
  async function openKarteModalByRecordId(
    recordId
  ) {
    openKarteModalLoading();

    try {
      /**
       * カルテ318の対象レコードを取得
       */
      var response =
        await kintone.api(
          kintone.api.url(
            '/k/v1/record.json',
            true
          ),

          'GET',

          {
            app:
              TARGET_APP_ID,

            id:
              recordId
          }
        );

      var karteRecord =
        response.record;

      /**
       * カルテ318の工事ID
       */
      var constructionId =
        getFieldValue(
          karteRecord,
          CONSTRUCTION_ID_FIELD_CODE
        );

      var constructionReportRecord =
        null;

      /**
       * 同じ工事IDの工事報告294を取得
       */
      if (constructionId) {
        constructionReportRecord =
          await getConstructionReportRecordByConstructionId(
            constructionId
          );
      } else {
        console.warn(
          '[karte-list-modal] カルテに工事IDがありません。',
          karteRecord
        );
      }

      openKarteModalByRecord(
        karteRecord,
        constructionReportRecord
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
   * @param {Object} karteRecord
   * @param {Object|null} constructionReportRecord
   */
  function openKarteModalByRecord(
    karteRecord,
    constructionReportRecord
  ) {
    closeKarteModal();

    var html =
      buildKarteHtmlForModal({
        karteRecord:
          karteRecord,

        constructionReportRecord:
          constructionReportRecord
      });

    var overlay =
      document.createElement('div');

    overlay.id =
      MODAL_ID;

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

    document.body.appendChild(
      overlay
    );

    bindModalCloseEvents(
      overlay
    );

    /**
     * モーダル内の青いアイコンに
     * 工事報告294のリンクを設定
     */
    setupConstructionReportLinks(
      overlay,
      constructionReportRecord
    );
  }

  /**
   * 読み込み中モーダル
   */
  function openKarteModalLoading() {
    closeKarteModal();

    var overlay =
      document.createElement('div');

    overlay.id =
      MODAL_ID;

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

    document.body.appendChild(
      overlay
    );

    bindModalCloseEvents(
      overlay
    );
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

    overlay.id =
      MODAL_ID;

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

    document.body.appendChild(
      overlay
    );

    bindModalCloseEvents(
      overlay
    );
  }

  /**
   * モーダルを閉じる
   */
  function closeKarteModal() {
    var current =
      document.getElementById(
        MODAL_ID
      );

    if (current) {
      current.remove();
    }
  }

  /**
   * モーダルを閉じるイベント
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
        if (
          event.target === overlay
        ) {
          closeKarteModal();
        }
      }
    );
  }

  /**
   * 青いアイコンへ工事報告リンクを設定
   *
   * @param {Element} overlay
   * @param {Object|null} constructionReportRecord
   */
  function setupConstructionReportLinks(
    overlay,
    constructionReportRecord
  ) {
    var links =
      overlay.querySelectorAll(
        '.js-construction-report-link'
      );

    if (!links.length) {
      console.warn(
        '[karte-list-modal] ' +
        '.js-construction-report-link が見つかりません。'
      );

      return;
    }

    /**
     * 工事報告レコードがない場合
     */
    if (!constructionReportRecord) {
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
      '[karte-list-modal] 工事報告リンク設定完了:',
      {
        recordId:
          constructionReportRecordId,

        url:
          detailUrl,

        linkCount:
          links.length
      }
    );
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

    var response =
      await kintone.api(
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

          fields:
            CONSTRUCTION_REPORT_FIELDS
        }
      );

    return (
      response.records[0] ||
      null
    );
  }

  /**
   * 青いアイコンを有効化
   *
   * @param {NodeList|Array} links
   * @param {string} detailUrl
   */
  function enableConstructionReportLinks(
    links,
    detailUrl
  ) {
    Array.from(
      links
    ).forEach(function (link) {
      var linkTitle =
        link.getAttribute(
          'data-link-title'
        ) || '';

      /**
       * 将来、遷移先で対象箇所を
       * スクロール・強調するための値
       */
      var targetUrl =
        detailUrl +
        '&karteTarget=' +
        encodeURIComponent(
          linkTitle
        );

      link.setAttribute(
        'href',
        targetUrl
      );

      link.setAttribute(
        'target',
        '_blank'
      );

      link.setAttribute(
        'rel',
        'noopener noreferrer'
      );

      link.title =
        '工事報告の詳細を新しいタブで開く';

      link.classList.remove(
        'karte-construction-report-link--disabled'
      );

      link.removeAttribute(
        'aria-disabled'
      );

      /**
       * 以前のクリック処理が残るのを防止
       */
      link.onclick = null;

      /**
       * 青いアイコンを押したとき、
       * 工事報告294を新しいタブで開く
       */
      link.addEventListener(
        'click',

        function (event) {
          event.preventDefault();
          event.stopPropagation();
          event.stopImmediatePropagation();

          console.log(
            '[karte-list-modal] 工事報告リンククリック:',
            {
              title:
                linkTitle,

              url:
                targetUrl
            }
          );

          var openedWindow =
            window.open(
              targetUrl,
              '_blank'
            );

          /**
           * ポップアップブロック時
           */
          if (!openedWindow) {
            console.warn(
              '[karte-list-modal] 新しいタブがブロックされました。'
            );

            location.href =
              targetUrl;

            return;
          }

          try {
            openedWindow.opener =
              null;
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
   * 青いアイコンを無効化
   *
   * @param {NodeList|Array} links
   * @param {string} message
   */
  function disableConstructionReportLinks(
    links,
    message
  ) {
    Array.from(
      links
    ).forEach(function (link) {
      link.removeAttribute(
        'href'
      );

      link.removeAttribute(
        'target'
      );

      link.removeAttribute(
        'rel'
      );

      link.title =
        message;

      link.setAttribute(
        'aria-disabled',
        'true'
      );

      link.classList.add(
        'karte-construction-report-link--disabled'
      );
    });
  }

  /**
   * カルテHTML生成
   *
   * @param {Object} data
   * @returns {string}
   */
  function buildKarteHtmlForModal(data) {
    if (
      window.KarteDetailRenderer &&
      typeof window.KarteDetailRenderer.render ===
        'function'
    ) {
      return window.KarteDetailRenderer.render(
        data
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
      .replace(
        /\\/g,
        '\\\\'
      )
      .replace(
        /"/g,
        '\\"'
      );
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
})();