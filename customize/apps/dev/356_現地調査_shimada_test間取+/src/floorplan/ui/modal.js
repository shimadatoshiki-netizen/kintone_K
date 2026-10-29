(function (root) {
  'use strict';

  var FP = root.SurveyFloorplan = root.SurveyFloorplan || {};

  FP.mountModal = function () {
    var rootEl = document.createElement('div');
    rootEl.className = 'fp-modal';
    rootEl.style.setProperty('position', 'fixed', 'important');
    rootEl.style.setProperty('top', '0', 'important');
    rootEl.style.setProperty('right', '0', 'important');
    rootEl.style.setProperty('bottom', '0', 'important');
    rootEl.style.setProperty('left', '0', 'important');
    rootEl.style.setProperty('z-index', '2147483646', 'important');
    rootEl.style.setProperty('display', 'flex', 'important');
    rootEl.style.setProperty('flex-direction', 'column', 'important');
    rootEl.style.setProperty('background', '#eceff3', 'important');
    rootEl.style.setProperty('width', '100vw', 'important');
    rootEl.style.setProperty('height', '100vh', 'important');
    rootEl.innerHTML =
      '<div class="fp-bar">' +
        '<div class="fp-tools"></div>' +
        '<div class="fp-actions"></div>' +
      '</div>' +
      '<div class="fp-body">' +
        '<div class="fp-stage"><svg class="fp-svg" xmlns="http://www.w3.org/2000/svg"></svg></div>' +
        '<aside class="fp-props"></aside>' +
      '</div>' +
      '<div class="fp-status"></div>';
    return {
      root: rootEl,
      tools: rootEl.querySelector('.fp-tools'),
      actions: rootEl.querySelector('.fp-actions'),
      svg: rootEl.querySelector('.fp-svg'),
      props: rootEl.querySelector('.fp-props'),
      status: rootEl.querySelector('.fp-status')
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
