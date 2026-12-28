import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeClampedToolbarPosition,
  computeViewportBoundsFromMetrics,
} from '../src/core/toolbarPosition';

describe('computeClampedToolbarPosition', () => {
  const viewport = { left: 260, top: 56, right: 1120, bottom: 820 };
  const toolbarSize = { width: 560, height: 42 };

  it('centers horizontally above the anchor when there is ample space', () => {
    const res = computeClampedToolbarPosition({
      anchorRect: { left: 600, top: 300, width: 120, height: 24 },
      toolbarSize,
      viewportBounds: viewport,
    });

    assert.equal(res.placement, 'above');
    assert.equal(res.isAnchorVisible, true);
    assert.equal(res.left, 600 + 60 - 280); // 380
    assert.equal(res.top, 300 - 42 - 8); // 250
    assert.equal(res.maxWidth, 1120 - 260 - 16); // 844
  });

  it('clamps right edge inside viewportBounds without clipping under InspectorPanel', () => {
    const res = computeClampedToolbarPosition({
      anchorRect: { left: 1020, top: 300, width: 90, height: 24 },
      toolbarSize,
      viewportBounds: viewport,
    });

    assert.equal(res.placement, 'above');
    assert.equal(res.left, 1120 - 560 - 8); // 552
    assert.ok(res.left + toolbarSize.width <= viewport.right - 8);
  });

  it('clamps left edge inside viewportBounds near Sidebar/ToolRail', () => {
    const res = computeClampedToolbarPosition({
      anchorRect: { left: 265, top: 300, width: 60, height: 24 },
      toolbarSize,
      viewportBounds: viewport,
    });

    assert.equal(res.placement, 'above');
    assert.equal(res.left, 260 + 8); // 268
    assert.ok(res.left >= viewport.left + 8);
  });

  it('flips below the anchor when near the top edge (TopBar)', () => {
    const res = computeClampedToolbarPosition({
      anchorRect: { left: 600, top: 70, width: 100, height: 22 },
      toolbarSize,
      viewportBounds: viewport,
    });

    assert.equal(res.placement, 'below');
    assert.equal(res.top, 70 + 22 + 8); // 100
  });

  it('clamps vertically inside viewportBounds when neither above nor below fits (near bottom / ViewportBar)', () => {
    const tallAnchorViewport = { left: 260, top: 56, right: 1120, bottom: 130 };
    const res = computeClampedToolbarPosition({
      anchorRect: { left: 600, top: 68, width: 100, height: 30 },
      toolbarSize,
      viewportBounds: tallAnchorViewport,
    });

    assert.equal(res.placement, 'clamped');
    assert.ok(res.top >= tallAnchorViewport.top + 8);
    assert.ok(res.top <= tallAnchorViewport.bottom - toolbarSize.height - 8);
  });

  it('caps maxWidth and effW on narrow viewports so toolbar wraps cleanly', () => {
    const narrowViewport = { left: 40, top: 56, right: 340, bottom: 700 };
    const res = computeClampedToolbarPosition({
      anchorRect: { left: 100, top: 250, width: 120, height: 24 },
      toolbarSize: { width: 560, height: 76 },
      viewportBounds: narrowViewport,
    });

    assert.equal(res.maxWidth, 300 - 16); // 284
    assert.equal(res.left, 48);
  });

  it('marks isAnchorVisible false when anchor is scrolled completely outside viewportBounds', () => {
    const scrolledAbove = computeClampedToolbarPosition({
      anchorRect: { left: 600, top: 10, width: 100, height: 20 },
      toolbarSize,
      viewportBounds: viewport,
    });
    assert.equal(scrolledAbove.isAnchorVisible, false);

    const scrolledRight = computeClampedToolbarPosition({
      anchorRect: { left: 1130, top: 300, width: 100, height: 20 },
      toolbarSize,
      viewportBounds: viewport,
    });
    assert.equal(scrolledRight.isAnchorVisible, false);
  });
});

describe('computeViewportBoundsFromMetrics', () => {
  it('excludes scrollbar tracks via clientWidth/clientHeight and applies ViewportBar clearance', () => {
    const bounds = computeViewportBoundsFromMetrics({
      containerRect: { left: 260, top: 56, width: 880, height: 760 },
      clientWidth: 865,
      clientHeight: 745,
      viewportBarTop: 740,
    });

    assert.equal(bounds.left, 260);
    assert.equal(bounds.top, 56);
    assert.equal(bounds.right, 260 + 865); // excludes 15px vertical scrollbar
    assert.equal(bounds.bottom, 740 - 8); // clears ViewportBar with 8px gap
  });

  it('falls back to 64px reserve when viewportBarTop is not provided', () => {
    const bounds = computeViewportBoundsFromMetrics({
      containerRect: { left: 0, top: 50, width: 1000, height: 700 },
      clientWidth: 1000,
      clientHeight: 700,
    });

    assert.equal(bounds.bottom, 50 + 700 - 64);
  });
});
