import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  ShaderMaterial,
  SRGBColorSpace,
  TextureLoader,
  type Texture,
} from 'three';

import { EARTH_RADIUS_KM, fromGeodetic } from '@/core/frames';
import { useSceneFrame } from './frame';

const COLUMNS = 192;
const ROWS = 96;

/**
 * The WGS84 ellipsoid in Earth-fixed coordinates. Vertices are placed by geodetic latitude,
 * which is what the map images use, so a ground track runs over the right towns.
 */
function createEarthGeometry(): BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let row = 0; row <= ROWS; row++) {
    const latitude = 90 - (180 * row) / ROWS;
    for (let column = 0; column <= COLUMNS; column++) {
      const longitude = -180 + (360 * column) / COLUMNS;
      const { x, y, z } = fromGeodetic(latitude, longitude);
      positions.push(x / EARTH_RADIUS_KM, y / EARTH_RADIUS_KM, z / EARTH_RADIUS_KM);
      const lat = (latitude * Math.PI) / 180;
      const lon = (longitude * Math.PI) / 180;
      normals.push(Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat));
      uvs.push(column / COLUMNS, 1 - row / ROWS);
      if (row === ROWS || column === COLUMNS) continue;
      const a = row * (COLUMNS + 1) + column;
      const b = a + COLUMNS + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geometry.setIndex(indices);
  return geometry;
}

const surfaceVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalFixed;
  varying vec3 vPosition;
  void main() {
    vUv = uv;
    vNormalFixed = normal;
    vPosition = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const surfaceFragment = /* glsl */ `
  uniform sampler2D day;
  uniform sampler2D night;
  uniform vec3 sun;
  varying vec2 vUv;
  varying vec3 vNormalFixed;
  varying vec3 vPosition;

  void main() {
    vec3 n = normalize(vNormalFixed);
    vec3 v = normalize(cameraPosition - vPosition);
    float height = dot(n, sun);   // sine of the sun's elevation at this point
    float facing = max(dot(n, v), 0.0);
    vec3 ground = texture2D(day, vUv).rgb;

    // Sunlight reddens near the horizon. Below it, the sky still scatters light until the
    // sun is about 12 degrees down, the end of nautical twilight.
    vec3 sunlight = mix(vec3(1.0, 0.56, 0.34), vec3(1.0, 0.98, 0.94), smoothstep(-0.02, 0.24, height));
    float direct = pow(max(height, 0.0), 0.75) * 1.75;
    float twilight = smoothstep(-0.21, 0.08, height) * 0.09;
    vec3 color = ground * (sunlight * direct + vec3(0.55, 0.7, 1.0) * twilight);

    // The sun's reflection on open water, which is the bluest part of the map.
    float water = smoothstep(0.004, 0.03, ground.b - ground.r * 1.15);
    float glint = max(dot(reflect(-sun, n), v), 0.0);
    color += sunlight * water * smoothstep(0.0, 0.2, height)
      * (pow(glint, 55.0) * 0.16 + pow(glint, 9.0) * 0.045);

    // City lights come on as the sun goes down.
    float dark = 1.0 - smoothstep(-0.12, 0.03, height);
    float lights = texture2D(night, vUv).r;
    color += vec3(1.0, 0.68, 0.36) * pow(lights, 1.15) * 2.1 * dark;
    color += ground * vec3(0.012, 0.019, 0.036) * dark;

    // Air between us and the ground, thickest towards the edge of the disc.
    float haze = pow(1.0 - facing, 3.2);
    color = mix(color, mix(vec3(0.5, 0.33, 0.36), vec3(0.3, 0.55, 1.0), smoothstep(-0.08, 0.2, height)),
      haze * 0.7 * smoothstep(-0.12, 0.3, height));

    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

const airVertex = /* glsl */ `
  varying vec3 vPosition;
  void main() {
    vPosition = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/**
 * The bright rim. For each pixel we find how close its line of sight comes to the ground and
 * where, so its brightness and colour follow the sun's height at that spot. The air is drawn
 * about eight times thicker than it is, or it would be thinner than a pixel.
 */
const airFragment = /* glsl */ `
  uniform vec3 sun;
  varying vec3 vPosition;
  void main() {
    vec3 ray = normalize(vPosition - cameraPosition);
    vec3 nearest = cameraPosition - ray * dot(cameraPosition, ray);
    float altitude = max(length(nearest) - 0.9985, 0.0);
    float height = dot(normalize(nearest), sun);
    float density = exp(-altitude / 0.0105);
    float lit = smoothstep(-0.22, 0.3, height);
    vec3 color = mix(vec3(1.0, 0.36, 0.14), vec3(0.32, 0.6, 1.0), smoothstep(-0.12, 0.2, height));
    gl_FragColor = vec4(color * density * lit * 1.15, 1.0);
    #include <colorspace_fragment>
  }
`;

function placeholderTexture(color: string): Texture {
  const { r, g, b } = new Color(color).convertLinearToSRGB();
  const texture = new DataTexture(new Uint8Array([r * 255, g * 255, b * 255, 255]), 1, 1);
  texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/** Shows a small map at once and swaps in the sharp one when it has arrived. */
function useEarthTextures(material: ShaderMaterial): void {
  const gl = useThree((state) => state.gl);
  useEffect(() => {
    const loader = new TextureLoader();
    let cancelled = false;
    const widths = gl.capabilities.maxTextureSize >= 4096 ? [2048, 4096] : [2048];

    async function load(name: 'day' | 'night'): Promise<void> {
      for (const width of widths) {
        const texture = await loader.loadAsync(`/earth/${name}-${width}.webp`);
        if (cancelled) return texture.dispose();
        texture.colorSpace = SRGBColorSpace;
        texture.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
        gl.initTexture(texture);
        const uniform = material.uniforms[name];
        (uniform.value as Texture).dispose();
        uniform.value = texture;
      }
    }
    // Without its maps the globe is a plain sphere; everything on top of it still works.
    Promise.all([load('day'), load('night')]).catch((error: unknown) =>
      console.error('Could not load an Earth map', error),
    );
    return () => {
      cancelled = true;
    };
  }, [gl, material]);
}

export function Earth() {
  const frame = useSceneFrame();
  const { geometry, surface, air } = useMemo(() => {
    const sun = { value: frame.sun };
    return {
      geometry: createEarthGeometry(),
      surface: new ShaderMaterial({
        vertexShader: surfaceVertex,
        fragmentShader: surfaceFragment,
        uniforms: {
          sun,
          day: { value: placeholderTexture('#0b1a2e') },
          night: { value: placeholderTexture('#000000') },
        },
      }),
      air: new ShaderMaterial({
        vertexShader: airVertex,
        fragmentShader: airFragment,
        uniforms: { sun },
        side: BackSide,
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    };
  }, [frame]);
  useEarthTextures(surface);
  useEffect(
    () => () => {
      geometry.dispose();
      surface.dispose();
      air.dispose();
    },
    [geometry, surface, air],
  );

  return (
    <>
      <mesh geometry={geometry} material={surface} />
      <mesh material={air} renderOrder={1}>
        <sphereGeometry args={[1.09, 128, 64]} />
      </mesh>
    </>
  );
}

