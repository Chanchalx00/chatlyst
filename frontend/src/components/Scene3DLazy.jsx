import { lazy, Suspense, useEffect, useState } from 'react';

const LazyScene3D = lazy(() => import('./Scene3D'));

/**
 * Lazy-loads the Three.js WebGL scene ONLY on desktop devices.
 * Mobile and reduced-motion users never even download the Three.js bundle.
 */
export default function Scene3DLazy({ variant = 'ambient', className = '' }) {
  const [shouldLoad, setShouldLoad] = useState(false);

  useEffect(() => {
    const isMobile = window.matchMedia('(max-width: 768px), (pointer: coarse)').matches;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!isMobile && !reduced) {
      setShouldLoad(true);
    }
  }, []);

  if (!shouldLoad) return null;

  return (
    <Suspense fallback={null}>
      <LazyScene3D variant={variant} className={className} />
    </Suspense>
  );
}
