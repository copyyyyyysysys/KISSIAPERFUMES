import * as THREE from 'three';

export function initHeroThree(canvas: HTMLCanvasElement, reducedMotion: boolean): () => void {
  if (reducedMotion) {
    return () => {};
  }

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'low-power',
    });
  } catch {
    return () => {};
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.z = 7;

  const count = 56;
  const positions = new Float32Array(count * 3);
  const phases = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 10;
    positions[i * 3 + 1] = (Math.random() - 0.5) * 6;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 3;
    phases[i] = Math.random() * Math.PI * 2;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const material = new THREE.PointsMaterial({
    color: 0xc99d4e,
    size: 0.085,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });

  const points = new THREE.Points(geometry, material);
  scene.add(points);

  const resize = () => {
    const parent = canvas.parentElement;
    if (!parent) return;
    const width = parent.clientWidth || window.innerWidth;
    const height = parent.clientHeight || 520;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  };
  resize();

  let isVisible = true;
  let rafId = 0;
  const clock = new THREE.Clock();

  const observer = new IntersectionObserver(
    (entries) => {
      isVisible = Boolean(entries[0]?.isIntersecting);
    },
    { threshold: 0.05 }
  );
  observer.observe(canvas);

  const animate = () => {
    rafId = window.requestAnimationFrame(animate);
    if (!isVisible || document.hidden) return;
    const elapsed = clock.getElapsedTime();
    points.rotation.y = elapsed * 0.035;
    points.rotation.x = Math.sin(elapsed * 0.25) * 0.04;
    renderer.render(scene, camera);
  };
  rafId = window.requestAnimationFrame(animate);

  window.addEventListener('resize', resize, { passive: true });

  return () => {
    window.cancelAnimationFrame(rafId);
    window.removeEventListener('resize', resize);
    observer.disconnect();
    geometry.dispose();
    material.dispose();
    renderer.dispose();
  };
}
