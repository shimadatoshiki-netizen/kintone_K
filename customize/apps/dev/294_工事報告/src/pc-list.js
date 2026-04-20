(function() {
    'use strict';
  
    var FIELD_CUSTOMER = '顧客名';
    var FIELD_ADDRESS  = '現場場所';
    var SPACE_ID = 'custom-search-area';
  
    var STORAGE_KEY_CUSTOMER = 'kintone_search_history_customer';
    var STORAGE_KEY_ADDRESS  = 'kintone_search_history_address';
    var HISTORY_LIMIT = 10;
    var SUGGEST_LIMIT = 5;
  
    function escapeQueryValue(value) {
      return String(value)
        .replace(/\\/g, '\\\\')
        .replace(/"/g, '\\"');
    }
  
    function unescapeQueryValue(value) {
      return String(value)
        .replace(/\\"/g, '"')
        .replace(/\\\\/g, '\\');
    }
  
    function getCurrentViewId() {
      var params = new URLSearchParams(window.location.search);
      return params.get('view');
    }
  
    function buildQuery(customer, address) {
      var conditions = [];
  
      if (customer) {
        conditions.push(FIELD_CUSTOMER + ' like "' + escapeQueryValue(customer) + '"');
      }
  
      if (address) {
        conditions.push(FIELD_ADDRESS + ' like "' + escapeQueryValue(address) + '"');
      }
  
      return conditions.join(' and ');
    }
  
    function moveToFilteredList(query) {
      var url = new URL(window.location.href);
      var viewId = getCurrentViewId();
  
      if (viewId) {
        url.searchParams.set('view', viewId);
      }
  
      if (query) {
        url.searchParams.set('query', query);
      } else {
        url.searchParams.delete('query');
      }
  
      window.location.href = url.toString();
    }
  
    function restoreInputValues(customerInput, addressInput) {
      var params = new URLSearchParams(window.location.search);
      var query = params.get('query') || '';
  
      var customerRegex = new RegExp(FIELD_CUSTOMER + '\\s+like\\s+"((?:\\\\.|[^"])*)"');
      var addressRegex  = new RegExp(FIELD_ADDRESS + '\\s+like\\s+"((?:\\\\.|[^"])*)"');
  
      var customerMatch = query.match(customerRegex);
      var addressMatch = query.match(addressRegex);
  
      if (customerMatch) {
        customerInput.value = unescapeQueryValue(customerMatch[1]);
      }
  
      if (addressMatch) {
        addressInput.value = unescapeQueryValue(addressMatch[1]);
      }
    }
  
    function loadHistory(key) {
      try {
        var raw = localStorage.getItem(key);
        if (!raw) return [];
        var list = JSON.parse(raw);
        return Array.isArray(list) ? list : [];
      } catch (e) {
        return [];
      }
    }
  
    function saveHistory(key, value) {
      var text = String(value || '').trim();
      if (!text) return;
  
      var list = loadHistory(key).filter(function(item) {
        return item !== text;
      });
  
      list.unshift(text);
  
      if (list.length > HISTORY_LIMIT) {
        list = list.slice(0, HISTORY_LIMIT);
      }
  
      localStorage.setItem(key, JSON.stringify(list));
    }
  
    function createSuggestBox(input) {
      var box = document.createElement('div');
      box.style.position = 'absolute';
      box.style.top = '34px';
      box.style.left = '0';
      box.style.width = '100%';
      box.style.background = '#fff';
      box.style.border = '1px solid #d9d9d9';
      box.style.borderRadius = '4px';
      box.style.boxShadow = '0 2px 4px rgba(0, 0, 0, 0.08)';
      box.style.zIndex = '9999';
      box.style.maxHeight = '170px';
      box.style.overflowY = 'auto';
      box.style.display = 'none';
      box.style.boxSizing = 'border-box';
  
      input.parentNode.style.position = 'relative';
      input.parentNode.appendChild(box);
  
      return box;
    }
  
    function renderSuggestions(box, input, storageKey) {
      var keyword = input.value.trim().toLowerCase();
      var list = loadHistory(storageKey);
  
      if (keyword) {
        list = list.filter(function(item) {
          return item.toLowerCase().indexOf(keyword) !== -1;
        });
      }
  
      list = list.slice(0, SUGGEST_LIMIT);
  
      box.innerHTML = '';
  
      if (!list.length) {
        box.style.display = 'none';
        return;
      }
  
      list.forEach(function(item, index) {
        var row = document.createElement('div');
        row.textContent = item;
        row.style.padding = '6px 10px';
        row.style.cursor = 'pointer';
        row.style.fontSize = '13px';
        row.style.lineHeight = '1.4';
        row.style.background = '#fff';
  
        if (index > 0) {
          row.style.borderTop = '1px solid #f3f3f3';
        }
  
        row.addEventListener('mouseenter', function() {
          row.style.background = '#f5f9ff';
        });
  
        row.addEventListener('mouseleave', function() {
          row.style.background = '#fff';
        });
  
        row.addEventListener('mousedown', function(e) {
          e.preventDefault();
          input.value = item;
          box.style.display = 'none';
        });
  
        box.appendChild(row);
      });
  
      box.style.display = 'block';
    }
  
    function hideSuggestLater(box) {
      setTimeout(function() {
        box.style.display = 'none';
      }, 150);
    }
  
    function createInputWithHistory(placeholder, storageKey) {
      var wrap = document.createElement('div');
      wrap.style.position = 'relative';
      wrap.style.display = 'inline-block';
  
      var input = document.createElement('input');
      input.type = 'text';
      input.placeholder = placeholder;
      input.autocomplete = 'off';
      input.style.height = '32px';
      input.style.width = '180px';
      input.style.padding = '0 8px';
      input.style.border = '1px solid #ccc';
      input.style.borderRadius = '4px';
      input.style.boxSizing = 'border-box';
      input.style.background = '#fff';
  
      wrap.appendChild(input);
  
      var suggestBox = createSuggestBox(input);
  
      input.addEventListener('focus', function() {
        renderSuggestions(suggestBox, input, storageKey);
      });
  
      input.addEventListener('click', function() {
        renderSuggestions(suggestBox, input, storageKey);
      });
  
      input.addEventListener('input', function() {
        renderSuggestions(suggestBox, input, storageKey);
      });
  
      input.addEventListener('blur', function() {
        hideSuggestLater(suggestBox);
      });
  
      return {
        wrapper: wrap,
        input: input,
        storageKey: storageKey,
        suggestBox: suggestBox
      };
    }
  
    function createSearchUi() {
      var wrapper = document.createElement('div');
      wrapper.id = SPACE_ID;
      wrapper.style.display = 'flex';
      wrapper.style.alignItems = 'center';
      wrapper.style.gap = '8px';
      wrapper.style.marginLeft = '20px';
      wrapper.style.flexWrap = 'wrap';
  
      var customerField = createInputWithHistory('顧客名', STORAGE_KEY_CUSTOMER);
      var addressField  = createInputWithHistory('現場場所', STORAGE_KEY_ADDRESS);
  
      var searchButton = document.createElement('button');
      searchButton.type = 'button';
      searchButton.textContent = '検索';
      searchButton.className = 'kintoneplugin-button-normal';
  
      var clearButton = document.createElement('button');
      clearButton.type = 'button';
      clearButton.textContent = 'クリア';
      clearButton.className = 'kintoneplugin-button-dialog-cancel';
  
      function runSearch() {
        var customer = customerField.input.value.trim();
        var address = addressField.input.value.trim();
  
        if (customer) {
          saveHistory(STORAGE_KEY_CUSTOMER, customer);
        }
        if (address) {
          saveHistory(STORAGE_KEY_ADDRESS, address);
        }
  
        var query = buildQuery(customer, address);
        moveToFilteredList(query);
      }
  
      searchButton.onclick = runSearch;
  
      clearButton.onclick = function() {
        customerField.input.value = '';
        addressField.input.value = '';
        customerField.suggestBox.style.display = 'none';
        addressField.suggestBox.style.display = 'none';
        moveToFilteredList('');
      };
  
      customerField.input.addEventListener('keydown', function(e) {
        if (e.key === 'Enter') {
          runSearch();
        }
      });
  
      addressField.input.addEventListener('keydown', function(e) {
        if (e.key === 'Enter') {
          runSearch();
        }
      });
  
      wrapper.appendChild(customerField.wrapper);
      wrapper.appendChild(addressField.wrapper);
      wrapper.appendChild(searchButton);
      wrapper.appendChild(clearButton);
  
      return {
        wrapper: wrapper,
        customerInput: customerField.input,
        addressInput: addressField.input
      };
    }
  
    kintone.events.on('app.record.index.show', function(event) {
      var headerSpace = kintone.app.getHeaderMenuSpaceElement();
  
      if (!headerSpace) return event;
      if (document.getElementById(SPACE_ID)) return event;
  
      var ui = createSearchUi();
      headerSpace.appendChild(ui.wrapper);
      restoreInputValues(ui.customerInput, ui.addressInput);
  
      return event;
    });
  })();