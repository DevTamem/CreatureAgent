import { useEffect, useMemo } from 'react';
import * as THREE from 'three';

/** Creates the 2-step cel-shading ramp used by every cat / cat house toon material. */
export function createToonGradientTexture(): THREE.DataTexture {
  const texture = new THREE.DataTexture(new Uint8Array([180, 255]), 2, 1, THREE.RedFormat);
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

/** Memoized 2-tone gradient `DataTexture`, disposed on unmount. */
export function useToonGradient(): THREE.DataTexture {
  const texture = useMemo(() => createToonGradientTexture(), []);
  useEffect(
    () => () => {
      texture.dispose();
    },
    [texture]
  );
  return texture;
}
