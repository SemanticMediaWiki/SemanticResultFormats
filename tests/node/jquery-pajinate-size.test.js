/**
 * Regression for SemanticMediaWiki/SemanticResultFormats#980
 *
 * MediaWiki 1.43 ships jQuery 3, which removed $.fn.size(). The bundled
 * jquery.pajinate plugin used .size() when building pagination, so listwidget
 * pagination threw:
 *   TypeError: $item_container.children().size is not a function
 */
'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const PAJINATE = path.resolve(__dirname, '../../resources/jquery/jquery.pajinate.js');

function jQuery3Collection(n) {
  const api = {
    length: n,
    children() {
      return jQuery3Collection(n);
    },
  };
  api.size = undefined; // removed in jQuery 3
  return api;
}

describe('jquery.pajinate jQuery 3 compatibility (#980)', () => {
  it('does not use removed .size() on collections', () => {
    const src = fs.readFileSync(PAJINATE, 'utf8');
    assert.equal((src.match(/\.size\(\)/g) || []).length, 0);
  });

  it('item-count expressions from pajinate work under jQuery 3', () => {
    const src = fs.readFileSync(PAJINATE, 'utf8');
    const itemsCmp = src.match(/options\.items_per_page\s*>=\s*(\$items\.(?:length|size\(\)))/);
    const totalExpr = src.match(/var total_items\s*=\s*(\$item_container\.children\(\)\.(?:length|size\(\)))/);
    const linksExpr = src.match(
      /total_page_no_links\s*=\s*\$page_container\.children\(options\.nav_panel_id\+':first'\)\.children\('\.page_link'\)\.(length|size\(\))/
    );
    assert.ok(itemsCmp, 'items_per_page comparison present');
    assert.ok(totalExpr, 'total_items assignment present');
    assert.ok(linksExpr, 'page_link count present');

    const $items = jQuery3Collection(6);
    const $item_container = jQuery3Collection(6);
    const $page_container = {
      children() {
        return {
          children(sel) {
            assert.equal(sel, '.page_link');
            return jQuery3Collection(4);
          },
        };
      },
    };
    const options = { items_per_page: 2, nav_panel_id: '#nav' };
    const ctx = { $items, $item_container, $page_container, options };

    assert.doesNotThrow(() => {
      assert.equal(vm.runInNewContext('options.items_per_page >= ' + itemsCmp[1], ctx), false);
    });
    assert.doesNotThrow(() => {
      assert.equal(vm.runInNewContext(totalExpr[1], ctx), 6);
    });
    assert.doesNotThrow(() => {
      assert.equal(
        vm.runInNewContext(
          "$page_container.children(options.nav_panel_id+':first').children('.page_link')." + linksExpr[1],
          ctx
        ),
        4
      );
    });
    assert.throws(() => jQuery3Collection(1).size(), TypeError);
  });

  it('registers $.fn.pajinate', () => {
    const src = fs.readFileSync(PAJINATE, 'utf8');
    const $ = () => ({});
    $.extend = Object.assign;
    $.fn = {};
    vm.runInNewContext(src, { jQuery: $, console });
    assert.equal(typeof $.fn.pajinate, 'function');
  });
});
