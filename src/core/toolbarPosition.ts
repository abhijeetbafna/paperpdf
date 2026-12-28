export interface RectBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface ViewportBounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface ToolbarPositionParams {
  anchorRect: RectBox;
  toolbarSize: { width: number; height: number };
  viewportBounds: ViewportBounds;
  padding?: number;
  gap?: number;
}

export interface ToolbarPositionResult {
  left: number;
  top: number;
  maxWidth: number;
  placement: 'above' | 'below' | 'clamped';
  isAnchorVisible: boolean;
}

export interface ViewportBoundsMetricsParams {
  containerRect: { left: number; top: number; width: number; height: number };
  clientWidth: number;
  clientHeight: number;
  viewportBarTop?: number | null;
  fallbackReserve?: number;
  barGap?: number;
}

/**
 * Compute visible workspace viewport bounds excluding scrollbar tracks (via clientWidth/clientHeight)
 * and reserving clearance above the floating bottom ViewportBar.
 */
export function computeViewportBoundsFromMetrics(params: ViewportBoundsMetricsParams): ViewportBounds {
  const { containerRect, clientWidth, clientHeight, viewportBarTop } = params;
  const fallbackReserve = params.fallbackReserve ?? 64;
  const barGap = params.barGap ?? 8;

  const left = containerRect.left;
  const top = containerRect.top;
  const right = left + clientWidth;
  const rawBottom = top + clientHeight;

  let bottom = rawBottom - fallbackReserve;
  if (
    typeof viewportBarTop === 'number' &&
    Number.isFinite(viewportBarTop) &&
    viewportBarTop > top &&
    viewportBarTop < rawBottom
  ) {
    bottom = Math.min(rawBottom, viewportBarTop - barGap);
  }

  return {
    left,
    top,
    right: Math.max(left + 200, right),
    bottom: Math.max(top + 80, bottom),
  };
}

export function computeClampedToolbarPosition(params: ToolbarPositionParams): ToolbarPositionResult {
  const { anchorRect, toolbarSize, viewportBounds } = params;
  const pad = params.padding ?? 8;
  const gap = params.gap ?? 8;

  const availW = Math.max(200, viewportBounds.right - viewportBounds.left - pad * 2);
  const effW = Math.min(toolbarSize.width, availW);

  const idealLeft = anchorRect.left + anchorRect.width / 2 - effW / 2;
  const minLeft = viewportBounds.left + pad;
  const maxLeft = Math.max(minLeft, viewportBounds.right - effW - pad);
  const left = Math.max(minLeft, Math.min(maxLeft, idealLeft));

  const aboveTop = anchorRect.top - toolbarSize.height - gap;
  const belowTop = anchorRect.top + anchorRect.height + gap;

  let top: number;
  let placement: 'above' | 'below' | 'clamped';

  if (aboveTop >= viewportBounds.top + pad) {
    top = aboveTop;
    placement = 'above';
  } else if (belowTop + toolbarSize.height <= viewportBounds.bottom - pad) {
    top = belowTop;
    placement = 'below';
  } else {
    const minTop = viewportBounds.top + pad;
    const maxTop = Math.max(minTop, viewportBounds.bottom - toolbarSize.height - pad);
    top = Math.max(minTop, Math.min(maxTop, belowTop));
    placement = 'clamped';
  }

  const isAnchorVisible =
    anchorRect.top + anchorRect.height > viewportBounds.top &&
    anchorRect.top < viewportBounds.bottom &&
    anchorRect.left + anchorRect.width > viewportBounds.left &&
    anchorRect.left < viewportBounds.right;

  return {
    left,
    top,
    maxWidth: availW,
    placement,
    isAnchorVisible,
  };
}
