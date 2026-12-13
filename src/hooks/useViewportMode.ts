import { useEffect, useState } from 'react';
import type { ViewportMode, ViewportState } from '@/types/viewport';

export function classifyViewportMode(width: number, height: number): ViewportMode {
  // Mobile Landscape: short height (< 500px) in landscape orientation
  if (height < 500 && width > height) {
    return 'mobile-landscape';
  }
  // Desktop: wide viewport >= 1200px
  if (width >= 1200) {
    return 'desktop';
  }
  // Tablet Landscape: 900~1199px in landscape
  if (width >= 900 && width >= height) {
    return 'tablet-landscape';
  }
  // Tablet Portrait: 600~1199px in portrait, or 600~899px
  if (width >= 600) {
    return 'tablet-portrait';
  }
  // Mobile Portrait: < 600px
  return 'mobile-portrait';
}

function readViewportState(): ViewportState {
  if (typeof window === 'undefined') {
    return {
      width: 1440,
      height: 900,
      mode: 'desktop',
      orientation: 'landscape',
      isTouchDevice: false,
    };
  }

  const width = window.innerWidth;
  const height = window.innerHeight;
  const mode = classifyViewportMode(width, height);
  const orientation = width >= height ? 'landscape' : 'portrait';
  const isTouchDevice =
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    window.matchMedia('(pointer: coarse)').matches;

  return { width, height, mode, orientation, isTouchDevice };
}

export function useViewportMode(): ViewportState {
  const [viewport, setViewport] = useState<ViewportState>(readViewportState);

  useEffect(() => {
    const handleResize = () => {
      setViewport(readViewportState());
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
    };
  }, []);

  return viewport;
}
