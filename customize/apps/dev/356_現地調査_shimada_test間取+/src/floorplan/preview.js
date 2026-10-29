(function () {
  'use strict';

  if (typeof kintone === 'undefined') return;
  if (window.__surveyFloorplanBound) return;
  window.__surveyFloorplanBound = true;

  var FP = window.SurveyFloorplan;
  var OPEN_FLAG = 'surveyFloorplanOpen';
  var session = { editable: false };
  var observer = null;
  var latest = { key: '', url: '', pending: '', failed: '' };
  var seenRecordId;
  var shownRecord = null;
  var renderToken = 0;
  var lookedUpDoc = false;

  function hideFields() {
    [FP.FIELD_JSON, FP.FIELD_PNG].forEach(function (code) {
      try { kintone.app.record.setFieldShown(code, false); } catch (error) {}
    });
  }

  function currentRecord() {
    try {
      var app = kintone.app.record.get();
      if (app && app.record) return app.record;
    } catch (error) {}
    return shownRecord;
  }

  function rememberUrl(key, blob) {
    if (latest.url) URL.revokeObjectURL(latest.url);
    latest.key = key;
    latest.failed = '';
    latest.url = URL.createObjectURL(blob);
  }

  function usableImage(blob) {
    if (!blob || blob.size < 32) return false;
    var type = blob.type || '';
    if (type.indexOf('json') !== -1 || type.indexOf('text') !== -1 || type.indexOf('html') !== -1) return false;
    return true;
  }

  function pageHasPlan(doc) {
    var page = doc && FP.activePage ? FP.activePage(doc) : null;
    if (!page) return false;
    return !!((page.walls && page.walls.length) || (page.strokes && page.strokes.length) || (page.tatami && page.tatami.length) || (page.symbols && page.symbols.length) || (page.texts && page.texts.length));
  }

  function showRendered(img, doc) {
    if (!pageHasPlan(doc) || !FP.buildPlanSvg) return;
    var built = FP.buildPlanSvg(doc);
    var blob = new Blob([built.svg], { type: 'image/svg+xml;charset=utf-8' });
    rememberUrl(latest.failed || 'rendered', blob);
    img.src = latest.url;
    var box = document.getElementById('paper-floorplan');
    if (box) box.classList.add('fp-has-plan');
    var work = document.querySelector('#survey-root .work-floor-body');
    var workImg = work && work.querySelector('.fp-generated-work');
    if (work && workImg) {
      work.classList.add('fp-has-plan');
      workImg.src = latest.url;
    }
  }

  function renderFromDocument(img) {
    if (lookedUpDoc || latest.pending === 'doc') return;
    latest.pending = 'doc';
    var token = ++renderToken;
    FP.loadDocument(currentRecord()).then(function (doc) {
      if (token !== renderToken) return;
      if (latest.pending === 'doc') latest.pending = '';
      lookedUpDoc = true;
      showRendered(img, doc);
    }).catch(function () {
      if (token !== renderToken) return;
      if (latest.pending === 'doc') latest.pending = '';
      lookedUpDoc = true;
    });
  }

  function applyImage(img, key) {
    if (!key) {
      if (latest.url && latest.key === 'rendered') {
        img.src = latest.url;
        return;
      }
      renderFromDocument(img);
      return;
    }
    if (latest.url && (latest.key === key || latest.failed === key)) {
      img.src = latest.url;
      return;
    }
    if (latest.pending === key) return;
    latest.pending = key;
    var xhr = new XMLHttpRequest();
    xhr.open('GET', FP.floorplanFileUrl(key));
    xhr.responseType = 'blob';
    xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest');
    xhr.withCredentials = true;
    xhr.onload = function () {
      if (latest.pending === key) latest.pending = '';
      if (xhr.status === 200 && usableImage(xhr.response)) {
        rememberUrl(key, xhr.response);
        img.src = latest.url;
        var work = document.querySelector('#survey-root .work-floor-body');
        var workImg = work && work.querySelector('.fp-generated-work');
        if (workImg) workImg.src = latest.url;
        return;
      }
      latest.failed = key;
      renderFromDocument(img);
    };
    xhr.onerror = function () {
      if (latest.pending === key) latest.pending = '';
      latest.failed = key;
      renderFromDocument(img);
    };
    xhr.send();
  }

  function ensureImage(parent, className) {
    var img = parent.querySelector('.' + className);
    if (img) return img;
    img = document.createElement('img');
    img.className = className;
    img.alt = '間取り図';
    parent.appendChild(img);
    return img;
  }

  function isEditorScreen() {
    var hash = String(location.hash || '');
    if (hash.indexOf('mode=edit') !== -1 || hash.indexOf('mode=new') !== -1) return true;
    return !!document.querySelector([
      '.editablelayout-gaia',
      '.record-edit-contents-gaia',
      '.record-edit-content-gaia',
      '.record-edit-gaia',
      '.record-create-contents-gaia',
      '.record-create-content-gaia',
      '.record-create-gaia'
    ].join(', '));
  }

  function openModal() {
    if (!FP || typeof FP.openEditor !== 'function') {
      throw new Error('間取りエディタが読み込まれていません。ページを再読み込みしてください。');
    }
    var record = null;
    try { record = currentRecord(); } catch (error) { record = null; }
    FP.openEditor({
      record: record,
      editable: true,
      onSaved: function (keys, png) {
        if (png) {
          if (latest.url) URL.revokeObjectURL(latest.url);
          latest.key = keys && keys.pngKey ? keys.pngKey : '';
          latest.url = URL.createObjectURL(png);
        }
        paint();
      }
    });
  }

  function buttonFromEvent(event) {
    var node = event && event.target;
    if (node && node.nodeType === 3) node = node.parentElement;
    if (node && node.closest) {
      var found = node.closest('.fp-edit-btn');
      if (found) return found;
    }
    if (!event || typeof event.clientX !== 'number') return null;
    var list = document.querySelectorAll('.fp-edit-btn');
    var i;
    var rect;
    for (i = 0; i < list.length; i++) {
      rect = list[i].getBoundingClientRect();
      if (event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom) {
        return list[i];
      }
    }
    return null;
  }

  function openFromButton(event) {
    if (!session.editable) return;
    var button = buttonFromEvent(event);
    if (!button || button.disabled) return;
    if (event.cancelable) event.preventDefault();
    event.stopPropagation();
    try {
      if (!isEditorScreen()) {
        var id = null;
        try { id = kintone.app.record.getId(); } catch (error) {}
        var next = id ? location.pathname + '#record=' + id + '&mode=edit' : '';
        if (next && next !== location.pathname + location.hash) {
          goEdit();
          return;
        }
      }
      openModal();
    } catch (error) {
      console.error(error);
      alert((error && error.message) || '間取りを開けませんでした');
    }
  }

  function bindEditButton(button) {
    if (!button || button.getAttribute('data-fp-bound') === '1') return;
    button.setAttribute('data-fp-bound', '1');
    button.addEventListener('pointerdown', openFromButton);
    button.addEventListener('mousedown', openFromButton);
    button.addEventListener('click', openFromButton);
  }

  function goEdit() {
    var id = kintone.app.record.getId();
    if (!id) return;
    try { sessionStorage.setItem(OPEN_FLAG, '1'); } catch (error) {}
    location.href = location.pathname + '#record=' + id + '&mode=edit';
  }

  function shownKey(record) {
    var recordKey = record ? FP.previewFileKey(record) : '';
    if (latest.url && (!recordKey || recordKey === latest.key)) return latest.key;
    if (recordKey) return recordKey;
    return FP.previewFallbackKey ? (FP.previewFallbackKey() || '') : '';
  }

  var painting = false;

  function paint() {
    if (painting) return;
    painting = true;
    try { paintNow(); } catch (error) { console.error(error); }
    painting = false;
  }

  function paintNow() {
    var recordId = null;
    try { recordId = kintone.app.record.getId(); } catch (error) {}
    if (seenRecordId !== undefined && seenRecordId !== recordId) {
      if (latest.url) URL.revokeObjectURL(latest.url);
      latest.url = '';
      latest.key = '';
      latest.pending = '';
      latest.failed = '';
      renderToken += 1;
      lookedUpDoc = false;
    }
    seenRecordId = recordId;

    var record = null;
    try { record = currentRecord(); } catch (error) {}
    var key = shownKey(record);
    var box = document.getElementById('paper-floorplan');
    if (box) {
      var bar = box.querySelector('.fp-preview-bar');
      if (!session.editable) {
        if (bar) bar.remove();
      } else {
        var button = bar && bar.querySelector('.fp-edit-btn');
        if (!button) {
          bar = document.createElement('div');
          bar.className = 'fp-preview-bar survey-no-print';
          button = document.createElement('button');
          button.type = 'button';
          button.className = 'fp-edit-btn';
          button.tabIndex = -1;
          button.textContent = '間取りを編集';
          bar.appendChild(button);
          box.appendChild(bar);
        }
        bindEditButton(button);
      }
      var img = ensureImage(box, 'fp-generated');
      if (key) box.classList.add('fp-has-plan');
      applyImage(img, key);
      if (!key && !(latest.url && latest.key === 'rendered') && !latest.pending) box.classList.remove('fp-has-plan');
    }

    var work = document.querySelector('#survey-root .work-floor-body');
    if (work) {
      var workImg = ensureImage(work, 'fp-generated-work');
      var planImg = box && box.querySelector('.fp-generated');
      var planSrc = (planImg && planImg.getAttribute('src')) || latest.url;
      if (planSrc) {
        work.classList.add('fp-has-plan');
        workImg.src = planSrc;
      } else if (key || latest.pending) {
        work.classList.add('fp-has-plan');
      } else {
        work.classList.remove('fp-has-plan');
        workImg.removeAttribute('src');
      }
    }
  }

  function scrollFormToTop() {
    if (document.querySelector('.fp-modal')) return;
    var active = document.activeElement;
    if (active && active !== document.body && active.getBoundingClientRect) {
      var inModal = active.closest && active.closest('.fp-modal');
      var top = active.getBoundingClientRect().top;
      if (!inModal && (top > 180 || top < 0)) {
        try { active.blur(); } catch (error) {}
      }
    }
    window.scrollTo(0, 0);
    if (document.scrollingElement) document.scrollingElement.scrollTop = 0;
    var root = document.getElementById('survey-root');
    var node = root && root.parentElement;
    while (node && node !== document.documentElement) {
      if (node.scrollTop) node.scrollTop = 0;
      node = node.parentElement;
    }
  }

  function holdFormTop() {
    var until = Date.now() + 1200;
    var stopped = false;
    function stop() {
      stopped = true;
    }
    window.addEventListener('pointerdown', stop, true);
    window.addEventListener('wheel', stop, { capture: true, passive: true });
    window.addEventListener('touchmove', stop, { capture: true, passive: true });
    function tick() {
      if (stopped || Date.now() > until || document.querySelector('.fp-modal')) {
        window.removeEventListener('pointerdown', stop, true);
        window.removeEventListener('wheel', stop, true);
        window.removeEventListener('touchmove', stop, true);
        return;
      }
      scrollFormToTop();
      setTimeout(tick, 80);
    }
    tick();
  }

  function watch() {
    var space = kintone.app.record.getSpaceElement('report_paper');
    if (!space) return;
    if (observer) observer.disconnect();
    observer = new MutationObserver(function () { paint(); });
    observer.observe(space, { childList: true, subtree: true });
    paint();
  }

  kintone.events.on([
    'app.record.create.show',
    'app.record.edit.show',
    'app.record.detail.show',
    'app.record.print.show'
  ], function (event) {
    hideFields();
    shownRecord = event.record || null;
    session.editable = event.type === 'app.record.create.show' || event.type === 'app.record.edit.show';
    if (session.editable) {
      var flag = '';
      try { flag = sessionStorage.getItem(OPEN_FLAG) || ''; } catch (error) {}
      if (flag === '1') {
        try { sessionStorage.removeItem(OPEN_FLAG); } catch (error2) {}
        setTimeout(openModal, 350);
      }
    }
    setTimeout(watch, 0);
    setTimeout(watch, 500);
    if (event.type === 'app.record.create.show' || event.type === 'app.record.edit.show') {
      holdFormTop();
    }
    return event;
  });

  window.addEventListener('pointerdown', openFromButton, true);
  window.addEventListener('click', openFromButton, true);
})();
