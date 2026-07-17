(function () {
  'use strict';

  /**
   * カルテモーダルからの遷移時、karteTarget に応じて対象フィールドへスクロール
   * URL例: /k/123/show#record=12&karteTarget=inspection
   */
  window.__karteJumpVersion = 'karte-jump-123-2026-07-17-v1';

  var KARTE_JUMP_STORAGE_KEY = 'karteJumpTarget';
  var jumpCompleted = false;
  var resolvedTarget = null;
  var targetResolved = false;

  var TARGET_FIELD_MAP = {
    inspection: '点検完了日'
  };

  var RETRY_DELAYS_MS = [300, 600, 1000, 1500, 2200];

  function readKarteTargetFromUrl() {
    var params = new URLSearchParams(window.location.search);
    var target = params.get('karteTarget');
    if (target) return target;

    var hash = (window.location.hash || '').replace(/^#/, '');
    if (!hash) return null;

    var hashParams = new URLSearchParams(hash);
    return hashParams.get('karteTarget');
  }

  function readKarteTargetFromStorage() {
    try {
      return sessionStorage.getItem(KARTE_JUMP_STORAGE_KEY);
    } catch (error) {
      console.warn('[karte-jump] sessionStorage 読取失敗:', error);
      return null;
    }
  }

  function clearKarteTargetStorage() {
    try {
      sessionStorage.removeItem(KARTE_JUMP_STORAGE_KEY);
    } catch (error) {
      console.warn('[karte-jump] sessionStorage 削除失敗:', error);
    }
  }

  function getKarteTarget() {
    if (targetResolved) return resolvedTarget;

    resolvedTarget =
      readKarteTargetFromUrl() ||
      readKarteTargetFromStorage();

    targetResolved = true;
    return resolvedTarget;
  }

  function openAllCollapsedGroups() {
    document
      .querySelectorAll('.control-group-gaia-collapsed')
      .forEach(function (group) {
        var toggle =
          group.querySelector('.control-group-label-gaia') ||
          group.querySelector('.group-label-gaia');

        if (toggle) {
          toggle.click();
        } else {
          group.classList.remove('control-group-gaia-collapsed');
        }
      });
  }

  function openParentGroups(element) {
    if (!element) return;

    var group = element.closest('.control-group-gaia');
    while (group) {
      if (group.classList.contains('control-group-gaia-collapsed')) {
        var toggle =
          group.querySelector('.control-group-label-gaia') ||
          group.querySelector('.group-label-gaia');

        if (toggle) {
          toggle.click();
        } else {
          group.classList.remove('control-group-gaia-collapsed');
        }
      }

      group =
        group.parentElement &&
        group.parentElement.closest
          ? group.parentElement.closest('.control-group-gaia')
          : null;
    }
  }

  function findFieldElement(fieldCode) {
    if (!fieldCode) return null;

    try {
      if (
        kintone.app &&
        kintone.app.record &&
        typeof kintone.app.record.getFieldElement === 'function'
      ) {
        var apiElement = kintone.app.record.getFieldElement(fieldCode);
        if (apiElement) {
          return apiElement.closest('.control-gaia') || apiElement;
        }
      }
    } catch (error) {
      console.warn('[karte-jump] getFieldElement 失敗:', fieldCode, error);
    }

    var escapedCode =
      typeof CSS !== 'undefined' && CSS.escape
        ? CSS.escape(fieldCode)
        : fieldCode.replace(/["\\]/g, '\\$&');

    var selectors = [
      '[data-field-code="' + escapedCode + '"]',
      '[data-testid="field-' + escapedCode + '"]'
    ];

    var i;
    for (i = 0; i < selectors.length; i++) {
      var byAttr = document.querySelector(selectors[i]);
      if (byAttr) {
        return byAttr.closest('.control-gaia') || byAttr;
      }
    }

    var controls = document.querySelectorAll('.control-gaia');
    for (i = 0; i < controls.length; i++) {
      var ctrl = controls[i];
      var labelEl = ctrl.querySelector('.control-label-text-gaia');
      if (labelEl && labelEl.textContent.trim() === fieldCode) {
        return ctrl;
      }
    }

    return null;
  }

  function highlightElement(element) {
    if (!element) return;

    element.classList.add('karte-jump-highlight');
    setTimeout(function () {
      element.classList.remove('karte-jump-highlight');
    }, 2500);
  }

  function scrollToKarteTarget() {
    if (jumpCompleted) return;

    var target = getKarteTarget();
    if (!target) return;

    var fieldCode = TARGET_FIELD_MAP[target];
    if (!fieldCode) {
      console.warn('[karte-jump] 未対応の karteTarget:', target);
      clearKarteTargetStorage();
      return;
    }

    openAllCollapsedGroups();

    var element = findFieldElement(fieldCode);
    if (!element) {
      return;
    }

    openParentGroups(element);
    element = findFieldElement(fieldCode) || element;

    element.scrollIntoView({
      behavior: 'smooth',
      block: 'center'
    });
    highlightElement(element);

    jumpCompleted = true;
    clearKarteTargetStorage();

    console.log('[karte-jump] スクロール完了:', target, fieldCode);
  }

  function warnIfJumpFailed() {
    if (jumpCompleted || !getKarteTarget()) return;

    var target = getKarteTarget();
    var fieldCode = TARGET_FIELD_MAP[target];
    console.warn(
      '[karte-jump] フィールド要素を取得できません:',
      target,
      fieldCode
    );
    clearKarteTargetStorage();
  }

  kintone.events.on('app.record.detail.show', function (event) {
    jumpCompleted = false;
    resolvedTarget = null;
    targetResolved = false;

    RETRY_DELAYS_MS.forEach(function (delayMs) {
      setTimeout(function () {
        try {
          scrollToKarteTarget();
        } catch (error) {
          console.warn('[karte-jump] スクロール処理で例外:', error);
        }
      }, delayMs);
    });

    setTimeout(warnIfJumpFailed, RETRY_DELAYS_MS[RETRY_DELAYS_MS.length - 1] + 300);

    return event;
  });
})();
