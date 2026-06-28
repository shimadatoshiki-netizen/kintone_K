(function () {
    'use strict';
  
    var TARGET_APP_ID = 318;
    var MODAL_ID = 'karte-list-modal-overlay';
  
    // 読み込み確認用
    window.__karteListModalVersion = 'list-modal-2026-06-27-v2';
  
    var latestIndexRecords = [];
    var lastBlockedDetailIcon = null;
  
    kintone.events.on('app.record.index.show', function (event) {
      latestIndexRecords = event.records || [];
      console.log('[karte-list-modal] index.show records:', latestIndexRecords.length);
      return event;
    });
  
    if (!window.__karteListModalEventsBound) {
      window.__karteListModalEventsBound = true;
  
      // kintone標準詳細遷移が click より前に動く可能性があるため、
      // pointerdown / mousedown / click をすべて capture で止める
      ['pointerdown', 'mousedown', 'click'].forEach(function (eventName) {
        document.addEventListener(
          eventName,
          function (event) {
            handleDetailIconEvent(event, eventName);
          },
          true
        );
      });
    }
  
    function handleDetailIconEvent(event, eventName) {
      if (!isTargetApp()) return;
  
      var detailIcon = findDetailIconFromEvent(event);
      if (!detailIcon) return;
  
      // ここに来たら標準詳細アイコン押下と判定
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
  
      lastBlockedDetailIcon = detailIcon;
  
      console.log('[karte-list-modal] blocked standard detail event:', eventName, detailIcon);
  
      // mousedown / pointerdown では止めるだけ
      // click の時だけモーダルを開く
      if (eventName !== 'click') return;
  
      var record = getRecordFromClickedDetailIcon(detailIcon);
      if (!record) {
        openKarteModalError('一覧データから対象レコードを取得できませんでした。');
        return;
      }
  
      var recordId = getRecordId(record);
      if (!recordId) {
        openKarteModalError('対象レコードIDを取得できませんでした。');
        return;
      }
  
      openKarteModalByRecordId(recordId);
    }
  
    function isTargetApp() {
      try {
        return Number(kintone.app.getId()) === TARGET_APP_ID;
      } catch (e) {
        return false;
      }
    }
  
    /**
     * クリック対象から詳細アイコンを探す
     *
     * 実際のHTML:
     * <span class="recordlist-detail-gaia"></span>
     *
     * ただし、クリックイベントの target が span ではなく td になる場合があるため、
     * 近いセル内の .recordlist-detail-gaia も探す。
     */
    function findDetailIconFromEvent(event) {
      var target = event.target;
      if (!target || !target.closest) return null;
  
      // 1. span 自体、または子要素をクリックした場合
      var icon = target.closest('.recordlist-detail-gaia');
      if (icon) return icon;
  
      // 2. td側にイベントが来ている場合
      var cell = target.closest('td');
      if (cell) {
        icon = cell.querySelector('.recordlist-detail-gaia');
        if (icon) return icon;
      }
  
      // 3. composedPath 側も確認
      if (typeof event.composedPath === 'function') {
        var path = event.composedPath();
        for (var i = 0; i < path.length; i++) {
          var el = path[i];
          if (!el || !el.classList) continue;
  
          if (el.classList.contains('recordlist-detail-gaia')) {
            return el;
          }
  
          if (el.tagName === 'TD') {
            icon = el.querySelector && el.querySelector('.recordlist-detail-gaia');
            if (icon) return icon;
          }
        }
      }
  
      return null;
    }
  
    function getRecordFromClickedDetailIcon(detailIcon) {
      var row = detailIcon.closest('tr');
      if (!row) return null;
  
      var rows = Array.from(document.querySelectorAll('tbody tr')).filter(function (tr) {
        return tr.querySelector('.recordlist-detail-gaia');
      });
  
      var rowIndex = rows.indexOf(row);
  
      console.log('[karte-list-modal] rowIndex:', rowIndex, 'records:', latestIndexRecords.length);
  
      if (rowIndex < 0) return null;
  
      return latestIndexRecords[rowIndex] || null;
    }
  
    function getRecordId(record) {
      if (!record) return null;
  
      if (record.$id && record.$id.value) {
        return record.$id.value;
      }
  
      if (record.レコード番号 && record.レコード番号.value) {
        return record.レコード番号.value;
      }
  
      if (record.recordId && record.recordId.value) {
        return record.recordId.value;
      }
  
      return null;
    }
  
    async function openKarteModalByRecordId(recordId) {
      openKarteModalLoading();
  
      try {
        var resp = await kintone.api(
          kintone.api.url('/k/v1/record.json', true),
          'GET',
          {
            app: TARGET_APP_ID,
            id: recordId
          }
        );
  
        openKarteModalByRecord(resp.record);
      } catch (error) {
        console.error('[karte-list-modal] record fetch error:', error);
        openKarteModalError('レコード取得時にエラーが発生しました。Consoleを確認してください。');
      }
    }
  
    function openKarteModalByRecord(record) {
      closeKarteModal();
  
      var html = buildKarteHtmlForModal(record);
  
      var overlay = document.createElement('div');
      overlay.id = MODAL_ID;
      overlay.className = 'karte-list-modal-overlay';
      overlay.innerHTML =
        '<div class="karte-list-modal">' +
          '<div class="karte-list-modal-header">' +
            '<button type="button" class="karte-list-modal-close" aria-label="閉じる">×</button>' +
          '</div>' +
          '<div class="karte-list-modal-body">' +
            html +
          '</div>' +
        '</div>';
  
      document.body.appendChild(overlay);
      bindModalCloseEvents(overlay);
    }
  
    function openKarteModalLoading() {
      closeKarteModal();
  
      var overlay = document.createElement('div');
      overlay.id = MODAL_ID;
      overlay.className = 'karte-list-modal-overlay';
      overlay.innerHTML =
        '<div class="karte-list-modal">' +
          '<div class="karte-list-modal-header">' +
            '<button type="button" class="karte-list-modal-close" aria-label="閉じる">×</button>' +
          '</div>' +
          '<div class="karte-list-modal-body">' +
            '<div class="karte-render-loading">カルテを読み込み中です...</div>' +
          '</div>' +
        '</div>';
  
      document.body.appendChild(overlay);
      bindModalCloseEvents(overlay);
    }
  
    function openKarteModalError(message) {
      closeKarteModal();
  
      var overlay = document.createElement('div');
      overlay.id = MODAL_ID;
      overlay.className = 'karte-list-modal-overlay';
      overlay.innerHTML =
        '<div class="karte-list-modal">' +
          '<div class="karte-list-modal-header">' +
            '<button type="button" class="karte-list-modal-close" aria-label="閉じる">×</button>' +
          '</div>' +
          '<div class="karte-list-modal-body">' +
            '<div class="karte-render-error">' + escapeHtml(message) + '</div>' +
          '</div>' +
        '</div>';
  
      document.body.appendChild(overlay);
      bindModalCloseEvents(overlay);
    }
  
    function closeKarteModal() {
      var current = document.getElementById(MODAL_ID);
      if (current) current.remove();
    }
  
    function bindModalCloseEvents(overlay) {
      var closeButton = overlay.querySelector('.karte-list-modal-close');
      if (closeButton) {
        closeButton.addEventListener('click', closeKarteModal);
      }
  
      overlay.addEventListener('click', function (event) {
        if (event.target === overlay) {
          closeKarteModal();
        }
      });
    }
  
    function buildKarteHtmlForModal(record) {
      if (
        window.KarteDetailRenderer &&
        typeof window.KarteDetailRenderer.render === 'function'
      ) {
        return window.KarteDetailRenderer.render(record);
      }
  
      return (
        '<div class="karte-render-error">' +
          '<p>カルテHTML生成関数が見つかりません。</p>' +
          '<p>pc-detail.js 側で window.KarteDetailRenderer.render(record) を定義してください。</p>' +
        '</div>'
      );
    }
  
    function escapeHtml(value) {
      return String(value == null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }
  })();