import { useFrame } from '@react-three/fiber';
import { gstime } from 'satellite.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AdditiveBlending, BufferAttribute, BufferGeometry, ShaderMaterial, type Group } from 'three';

import { loadStars, type Star } from '@/core/stars';
import { useSceneFrame } from './frame';

/** Directions, not places: the camera's position is ignored, so stars never shift. */
const starVertex = /* glsl */ `
  attribute vec3 tint;
  attribute float magnitude;
  uniform float pixelRatio;
  varying vec3 vColor;
  void main() {
    vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * mat3(modelMatrix) * position, 1.0);
    gl_Position = clip.xyww;
    float brightness = pow(10.0, -0.4 * (magnitude - 1.0) * 0.62);
    gl_PointSize = pixelRatio * clamp(1.1 + brightness * 1.3, 1.1, 3.6);
    vColor = tint * clamp(0.12 + brightness * 0.8, 0.0, 1.0);
  }
`;

const starFragment = /* glsl */ `
  varying vec3 vColor;
  void main() {
    float edge = 1.0 - smoothstep(0.25, 0.5, length(gl_PointCoord - 0.5));
    gl_FragColor = vec4(vColor * edge, 1.0);
    #include <colorspace_fragment>
  }
`;

/** B-V colour index to a gentle tint: blue-white stars to orange ones. */
function starTint(colorIndex: number): [number, number, number] {
  const t = Math.max(0, Math.min(1, (colorIndex + 0.3) / 1.9));
  return [0.72 + 0.28 * t, 0.84 - 0.06 * t, 1 - 0.42 * t];
}

function createStarGeometry(stars: readonly Star[]): BufferGeometry {
  const geometry = new BufferGeometry();
  const attribute = (values: number[], size: number) =>
    new BufferAttribute(new Float32Array(values), size);
  geometry.setAttribute('position', attribute(stars.flatMap(({ direction: d }) => [d.x, d.y, d.z]), 3));
  geometry.setAttribute('tint', attribute(stars.flatMap((s) => starTint(s.colorIndex)), 3));
  geometry.setAttribute('magnitude', attribute(stars.map((s) => s.magnitude), 1));
  return geometry;
}

/** The real sky behind the Earth. It turns once a sidereal day, because the globe does not. */
export function Stars() {
  const frame = useSceneFrame();
  const group = useRef<Group>(null);
  const [geometry, setGeometry] = useState<BufferGeometry | null>(null);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: starVertex,
        fragmentShader: starFragment,
        uniforms: { pixelRatio: { value: 1 } },
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    [],
  );

  useEffect(() => {
    let created: BufferGeometry | null = null;
    let cancelled = false;
    loadStars().then(
      (stars) => {
        if (cancelled) return;
        created = createStarGeometry(stars);
        setGeometry(created);
      },
      (error: unknown) => console.error('Could not load the stars', error),
    );
    return () => {
      cancelled = true;
      created?.dispose();
    };
  }, []);
  useEffect(() => () => material.dispose(), [material]);

  useFrame(({ gl }) => {
    material.uniforms.pixelRatio.value = gl.getPixelRatio();
    group.current?.rotation.set(0, 0, -gstime(new Date(frame.time)));
  });

  if (!geometry) return null;
  return (
    <group ref={group}>
      <points geometry={geometry} material={material} frustumCulled={false} renderOrder={-2} />
    </group>
  );
}

const sunVertex = /* glsl */ `
  uniform vec3 sun;
  uniform float pixelRatio;
  uniform float viewHeight;
  void main() {
    gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * sun, 1.0)).xyww;
    gl_PointSize = pixelRatio * viewHeight * 0.3;
  }
`;

const sunFragment = /* glsl */ `
  void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0;
    float disc = 1.0 - smoothstep(0.035, 0.05, r);
    float glow = pow(max(1.0 - r, 0.0), 5.0) * 0.55;
    gl_FragColor = vec4(vec3(1.0, 0.93, 0.8) * (disc + glow), 1.0);
    #include <colorspace_fragment>
  }
`;

export function Sun() {
  const frame = useSceneFrame();
  const { geometry, material } = useMemo(() => {
    const point = new BufferGeometry();
    point.setAttribute('position', new BufferAttribute(new Float32Array(3), 3));
    return {
      geometry: point,
      material: new ShaderMaterial({
        vertexShader: sunVertex,
        fragmentShader: sunFragment,
        uniforms: { sun: { value: frame.sun }, pixelRatio: { value: 1 }, viewHeight: { value: 1 } },
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    };
  }, [frame]);
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );
  useFrame(({ gl, size }) => {
    material.uniforms.pixelRatio.value = gl.getPixelRatio();
    material.uniforms.viewHeight.value = size.height;
  });
  return <points geometry={geometry} material={material} frustumCulled={false} renderOrder={-1} />;
}
