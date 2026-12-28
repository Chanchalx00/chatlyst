import { useRef, useState } from 'react';

/**
 * 3D perspective tilt card with dynamic specular spotlight glare.
 */
export default function Tilt3D({
  children,
  className = '',
  maxTilt = 8,
  glare = true,
  scale = 1.015,
  style,
}) {
  const ref = useRef(null);
  const [transform, setTransform] = useState(
    'perspective(1000px) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)'
  );
  const [glow, setGlow] = useState({ x: 50, y: 50, active: false });

  const handleMove = (e) => {
    // Skip 3D tilt calculations on touch devices to keep scrolling silky smooth
    if (e.pointerType === 'touch') return;
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const rx = (0.5 - py) * 2 * maxTilt;
    const ry = (px - 0.5) * 2 * maxTilt;
    setTransform(
      `perspective(1000px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) scale3d(${scale}, ${scale}, ${scale})`
    );
    setGlow({ x: px * 100, y: py * 100, active: true });
  };

  const handleLeave = () => {
    setTransform('perspective(1000px) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)');
    setGlow((g) => ({ ...g, active: false }));
  };

  return (
    <div
      ref={ref}
      className={`tilt3d ${className}`}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      style={{
        transform,
        transition: glow.active
          ? 'transform 0.08s ease-out'
          : 'transform 0.5s cubic-bezier(0.22, 1, 0.36, 1)',
        ...style,
      }}
    >
      {glare && (
        <span
          className="tilt3d-glare"
          aria-hidden="true"
          style={{
            opacity: glow.active ? 1 : 0,
            background: `radial-gradient(circle at ${glow.x}% ${glow.y}%, rgba(232, 194, 96, 0.22), rgba(212, 175, 55, 0.08) 38%, transparent 68%)`,
          }}
        />
      )}
      {children}
    </div>
  );
}
