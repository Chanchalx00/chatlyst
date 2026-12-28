import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useTheme } from '../context/ThemeContext';

/**
 * Builds a rounded-rectangle chat bubble shape with an optional tail.
 */
function createBubbleShape(width, height, radius, tailSide = 'left') {
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.min(radius, hw, hh);
  const shape = new THREE.Shape();

  shape.moveTo(-hw + r, -hh);

  if (tailSide === 'left') {
    shape.lineTo(-hw + r * 0.85, -hh);
    shape.lineTo(-hw - 0.16, -hh - 0.22);
    shape.lineTo(-hw + r * 0.25, -hh + r * 0.25);
  } else if (tailSide === 'right') {
    shape.lineTo(hw - r * 1.15, -hh);
    shape.lineTo(hw + 0.16, -hh - 0.22);
    shape.lineTo(hw - r * 0.3, -hh + r * 0.25);
  }

  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  return shape;
}

/**
 * Builds a pill bar shape representing a clean message line inside a bubble.
 */
function createPillShape(width, height) {
  const hw = width / 2;
  const hh = height / 2;
  const r = hh;
  const s = new THREE.Shape();
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, 0);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, 0);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return s;
}

/**
 * Interactive Three.js 3D background tailored for a professional chat app:
 * - "hero":    Floating frosted-glass 3D message bubbles linked by real-time pulse threads
 * - "orb":     Compact layered 3D conversation bubble cluster for the Dashboard hero banner
 * - "ambient": Calm, minimal node network drifting behind workspace glass panels
 */
export default function Scene3D({ variant = 'ambient', className = '' }) {
  const hostRef = useRef(null);
  const { theme } = useTheme();

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    const isMobile =
      typeof window !== 'undefined' &&
      window.matchMedia('(max-width: 768px), (pointer: coarse)').matches;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Skip heavy WebGL on mobile / reduced-motion to prevent lag & battery drain
    if (isMobile || prefersReducedMotion) {
      container.innerHTML = '';
      return;
    }

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    const isLight = theme === 'light';
    const scene = new THREE.Scene();
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const cameraZ = variant === 'orb' ? 5.2 : variant === 'hero' ? 8.2 : 10.5;
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.z = cameraZ;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const disposables = [];
    const track = (obj) => {
      disposables.push(obj);
      return obj;
    };

    const root = new THREE.Group();
    scene.add(root);

    // Soft studio lighting (executive Apple-keynote style)
    scene.add(new THREE.AmbientLight(isLight ? 0xffffff : 0x4b4232, isLight ? 1.25 : 0.9));

    const keyLight = new THREE.DirectionalLight(isLight ? 0xfff8e6 : 0xf7df94, isLight ? 1.6 : 1.75);
    keyLight.position.set(5, 6, 8);
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(isLight ? 0xe5c158 : 0xd4af37, isLight ? 24 : 36, 30);
    rimLight.position.set(-6, 2, 5);
    scene.add(rimLight);

    const fillLight = new THREE.PointLight(isLight ? 0xffffff : 0x6b5626, isLight ? 20 : 18, 25);
    fillLight.position.set(6, -4, 4);
    scene.add(fillLight);

    const bubbles = [];
    const pulses = [];
    let ambientLines = null;
    let ambientPoints = null;

    const createBubble = ({
      w,
      h,
      radius = 0.28,
      depth = 0.14,
      tailSide = 'left',
      accent = false,
      lines = [0.68, 0.44],
      hasOnlineDot = false,
      pos = [0, 0, 0],
      rot = [0, 0, 0],
      speed = 0.6,
      phase = 0,
      amp = 0.14,
    }) => {
      const grp = new THREE.Group();

      const bodyShape = createBubbleShape(w, h, radius, tailSide);
      const geo = track(
        new THREE.ExtrudeGeometry(bodyShape, {
          depth,
          bevelEnabled: true,
          bevelThickness: 0.04,
          bevelSize: 0.035,
          bevelSegments: 4,
          curveSegments: 16,
        })
      );
      geo.center();

      const bodyMat = track(
        new THREE.MeshPhysicalMaterial({
          color: accent
            ? (isLight ? 0xf6de96 : 0x3b2d10)
            : (isLight ? 0xffffff : 0x17140f),
          emissive: accent ? (isLight ? 0x6b4e10 : 0x2f2107) : 0x000000,
          emissiveIntensity: accent ? (isLight ? 0.08 : 0.45) : 0,
          roughness: isLight ? 0.22 : 0.28,
          metalness: accent ? 0.35 : 0.18,
          clearcoat: 0.9,
          clearcoatRoughness: 0.14,
          transparent: true,
          opacity: isLight ? (accent ? 0.92 : 0.88) : (accent ? 0.9 : 0.82),
        })
      );

      const bodyMesh = new THREE.Mesh(geo, bodyMat);
      grp.add(bodyMesh);

      // Subtle brushed-gold edge outline
      const edgeGeo = track(new THREE.EdgesGeometry(geo, 32));
      const edgeMat = track(
        new THREE.LineBasicMaterial({
          color: accent ? (isLight ? 0xb8860b : 0xf7df94) : (isLight ? 0xc9a037 : 0xd4af37),
          transparent: true,
          opacity: accent ? (isLight ? 0.55 : 0.65) : (isLight ? 0.3 : 0.32),
        })
      );
      grp.add(new THREE.LineSegments(edgeGeo, edgeMat));

      // Clean rounded message line bars on front face
      const lineZ = depth / 2 + 0.048;
      const lineCount = lines.length;
      const lineGap = Math.min(0.22, h / (lineCount + 1.4));
      const startY = ((lineCount - 1) * lineGap) / 2;

      lines.forEach((ratio, idx) => {
        const barW = w * ratio;
        const barH = 0.075;
        const barGeo = track(new THREE.ShapeGeometry(createPillShape(barW, barH), 12));
        const barMat = track(
          new THREE.MeshBasicMaterial({
            color: accent
              ? (isLight ? 0x6e4e0a : 0xfae6a5)
              : (isLight ? 0xc7aa62 : 0xb89a50),
            transparent: true,
            opacity: idx === 0 ? 0.72 : 0.42,
          })
        );
        const barMesh = new THREE.Mesh(barGeo, barMat);
        barMesh.position.set(-(w * 0.34 - barW / 2), startY - idx * lineGap, lineZ);
        grp.add(barMesh);
      });

      // Minimal active status indicator dot on corner
      if (hasOnlineDot) {
        const dotGeo = track(new THREE.SphereGeometry(0.075, 16, 16));
        const dotMat = track(
          new THREE.MeshBasicMaterial({
            color: isLight ? 0x28a745 : 0x34c759,
          })
        );
        const dot = new THREE.Mesh(dotGeo, dotMat);
        dot.position.set(w / 2 - 0.1, h / 2 - 0.06, depth / 2 + 0.05);
        grp.add(dot);
      }

      grp.position.set(pos[0], pos[1], pos[2]);
      grp.rotation.set(rot[0], rot[1], rot[2]);
      root.add(grp);

      bubbles.push({
        group: grp,
        basePos: new THREE.Vector3(pos[0], pos[1], pos[2]),
        baseRot: new THREE.Euler(rot[0], rot[1], rot[2]),
        speed,
        phase,
        amp,
      });
      return grp;
    };

    const connectThread = (a, b, archY = 0.6, speed = 0.25, phase = 0) => {
      const p0 = new THREE.Vector3(...a);
      const p2 = new THREE.Vector3(...b);
      const p1 = p0.clone().lerp(p2, 0.5).add(new THREE.Vector3(0, archY, 0.4));
      const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);

      const tubeGeo = track(new THREE.TubeGeometry(curve, 36, 0.011, 8, false));
      const tubeMat = track(
        new THREE.MeshBasicMaterial({
          color: isLight ? 0xc2952c : 0xd4af37,
          transparent: true,
          opacity: isLight ? 0.26 : 0.3,
        })
      );
      root.add(new THREE.Mesh(tubeGeo, tubeMat));

      const beadGeo = track(new THREE.SphereGeometry(0.052, 12, 12));
      const beadMat = track(
        new THREE.MeshBasicMaterial({
          color: isLight ? 0xb8860b : 0xffe8a3,
        })
      );
      const bead = new THREE.Mesh(beadGeo, beadMat);
      root.add(bead);
      pulses.push({ curve, bead, speed, phase });
    };

    if (variant === 'hero') {
      // Tasteful architectural cluster of floating glass message bubbles
      createBubble({
        w: 2.3, h: 0.96, tailSide: 'left', accent: true,
        lines: [0.66, 0.45], hasOnlineDot: true,
        pos: [-3.9, 1.55, -0.6], rot: [0.1, 0.28, -0.04],
        speed: 0.55, phase: 0, amp: 0.16,
      });
      createBubble({
        w: 1.9, h: 0.82, tailSide: 'right', accent: false,
        lines: [0.58, 0.38],
        pos: [-2.85, -1.65, -0.1], rot: [-0.08, 0.22, 0.05],
        speed: 0.48, phase: 1.4, amp: 0.15,
      });
      createBubble({
        w: 2.4, h: 1.02, tailSide: 'right', accent: true,
        lines: [0.62, 0.5], hasOnlineDot: true,
        pos: [3.8, -1.35, -0.9], rot: [-0.06, -0.26, 0.03],
        speed: 0.52, phase: 2.2, amp: 0.18,
      });
      createBubble({
        w: 1.75, h: 0.72, tailSide: 'left', accent: false,
        lines: [0.6, 0.34],
        pos: [4.2, 1.9, -1.5], rot: [0.08, -0.32, -0.05],
        speed: 0.42, phase: 3.1, amp: 0.14,
      });
      createBubble({
        w: 1.35, h: 0.58, tailSide: 'left', accent: false,
        lines: [0.58],
        pos: [-0.4, 2.55, -2.4], rot: [0.12, 0.08, -0.02],
        speed: 0.38, phase: 4.0, amp: 0.13,
      });
      createBubble({
        w: 1.5, h: 0.62, tailSide: 'right', accent: false,
        lines: [0.55],
        pos: [0.65, -2.55, -2.2], rot: [-0.1, -0.08, 0.02],
        speed: 0.45, phase: 5.0, amp: 0.12,
      });

      // Subtle conversation threads with live pulse beads
      connectThread([-3.9, 1.55, -0.6], [-0.4, 2.55, -2.4], 0.5, 0.22, 0.0);
      connectThread([-0.4, 2.55, -2.4], [4.2, 1.9, -1.5], 0.4, 0.19, 0.35);
      connectThread([-2.85, -1.65, -0.1], [0.65, -2.55, -2.2], -0.35, 0.24, 0.6);
      connectThread([0.65, -2.55, -2.2], [3.8, -1.35, -0.9], -0.3, 0.21, 0.18);
      connectThread([-3.9, 1.55, -0.6], [-2.85, -1.65, -0.1], -0.2, 0.2, 0.8);
    } else if (variant === 'orb') {
      // Compact 3-bubble layered conversation sculpture for Dashboard hero card
      createBubble({
        w: 2.35, h: 1.02, radius: 0.32, depth: 0.16, tailSide: 'left', accent: true,
        lines: [0.66, 0.44], hasOnlineDot: true,
        pos: [-0.45, 0.48, 0.35], rot: [0.08, 0.22, -0.03],
        speed: 0.72, phase: 0, amp: 0.1,
      });
      createBubble({
        w: 2.05, h: 0.86, radius: 0.28, depth: 0.14, tailSide: 'right', accent: false,
        lines: [0.6, 0.38], hasOnlineDot: false,
        pos: [0.58, -0.52, -0.1], rot: [-0.06, -0.2, 0.04],
        speed: 0.64, phase: 1.9, amp: 0.1,
      });
      createBubble({
        w: 1.05, h: 0.52, radius: 0.22, depth: 0.12, tailSide: 'left', accent: false,
        lines: [0.52], hasOnlineDot: false,
        pos: [1.18, 0.72, -0.75], rot: [0.1, -0.26, -0.04],
        speed: 0.55, phase: 3.3, amp: 0.09,
      });

      connectThread([-0.45, 0.48, 0.35], [0.58, -0.52, -0.1], 0.15, 0.32, 0.0);
      connectThread([0.58, -0.52, -0.1], [1.18, 0.72, -0.75], 0.3, 0.26, 0.5);
    } else {
      // Ambient: calm, executive low-density constellation (non-distracting behind chats)
      const count = 34;
      const nodes = [];
      const positions = new Float32Array(count * 3);

      for (let i = 0; i < count; i++) {
        const x = (Math.random() - 0.5) * 18;
        const y = (Math.random() - 0.5) * 11;
        const z = (Math.random() - 0.5) * 5 - 1;
        positions[i * 3] = x;
        positions[i * 3 + 1] = y;
        positions[i * 3 + 2] = z;
        nodes.push(new THREE.Vector3(x, y, z));
      }

      const pGeo = track(new THREE.BufferGeometry());
      pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const pMat = track(
        new THREE.PointsMaterial({
          size: 0.08,
          color: isLight ? 0xc2952c : 0xe6c363,
          transparent: true,
          opacity: isLight ? 0.26 : 0.3,
          depthWrite: false,
        })
      );
      ambientPoints = new THREE.Points(pGeo, pMat);
      root.add(ambientPoints);

      const lineVerts = [];
      const maxDist = 4.2;
      for (let i = 0; i < count; i++) {
        for (let j = i + 1; j < count; j++) {
          if (nodes[i].distanceTo(nodes[j]) < maxDist) {
            lineVerts.push(
              nodes[i].x, nodes[i].y, nodes[i].z,
              nodes[j].x, nodes[j].y, nodes[j].z
            );
          }
        }
      }
      const lGeo = track(new THREE.BufferGeometry());
      lGeo.setAttribute('position', new THREE.Float32BufferAttribute(lineVerts, 3));
      const lMat = track(
        new THREE.LineBasicMaterial({
          color: isLight ? 0xc2952c : 0xd4af37,
          transparent: true,
          opacity: isLight ? 0.09 : 0.1,
        })
      );
      ambientLines = new THREE.LineSegments(lGeo, lMat);
      root.add(ambientLines);
    }

    const target = { x: 0, y: 0 };
    const current = { x: 0, y: 0 };

    const handlePointerMove = (e) => {
      target.x = (e.clientX / window.innerWidth) * 2 - 1;
      target.y = -(e.clientY / window.innerHeight) * 2 + 1;
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    const resizeObserver = new ResizeObserver(() => {
      const w = container.clientWidth || 1;
      const h = container.clientHeight || 1;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      current.x += (target.x - current.x) * 0.035;
      current.y += (target.y - current.y) * 0.035;

      bubbles.forEach((b) => {
        b.group.position.y = b.basePos.y + Math.sin(t * b.speed + b.phase) * b.amp;
        b.group.position.x = b.basePos.x + Math.cos(t * b.speed * 0.6 + b.phase) * (b.amp * 0.35);
        b.group.rotation.y = b.baseRot.y + Math.sin(t * 0.45 + b.phase) * 0.06 + current.x * 0.16;
        b.group.rotation.x = b.baseRot.x - current.y * 0.11;
      });

      pulses.forEach((p) => {
        const u = (t * p.speed + p.phase) % 1;
        p.curve.getPointAt(u, p.bead.position);
      });

      if (variant === 'hero') {
        root.rotation.y = current.x * 0.08;
        root.rotation.x = -current.y * 0.05;
      } else if (variant === 'orb') {
        root.rotation.y = current.x * 0.24 + Math.sin(t * 0.5) * 0.08;
        root.rotation.x = -current.y * 0.16;
      } else if (ambientPoints && ambientLines) {
        root.rotation.y = Math.sin(t * 0.06) * 0.05 + current.x * 0.04;
        root.rotation.x = current.y * 0.03;
      }

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      window.removeEventListener('pointermove', handlePointerMove);
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [variant, theme]);

  return <div ref={hostRef} className={`scene3d scene3d-${variant} ${className}`} aria-hidden="true" />;
}
