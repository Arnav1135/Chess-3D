import * as THREE from 'three';
import { MaterialTheme, PieceColor } from '../types';
import { createWoodNormalMap, createRoughnessMap } from './textures';

/**
 * PBR Material Manager
 * Constructs MeshPhysicalMaterials with clearcoat, metalness, roughness,
 * normal maps, and subsurface scattering (SSS) transmission properties.
 */

// Cached procedural textures
let normalMapCache: THREE.CanvasTexture | null = null;

function getNormalMap(): THREE.CanvasTexture {
  if (!normalMapCache) {
    normalMapCache = createWoodNormalMap();
  }
  return normalMapCache;
}

export function createPieceMaterial(color: PieceColor, theme: MaterialTheme): THREE.MeshPhysicalMaterial {
  const normalMap = getNormalMap();

  if (theme === 'wood-bronze') {
    if (color === 'w') {
      // White pieces: Polished Warm Sycamore / Brass Accent
      return new THREE.MeshPhysicalMaterial({
        color: 0xf3e5ab,
        roughness: 0.18,
        metalness: 0.08,
        clearcoat: 0.5,
        clearcoatRoughness: 0.1,
        normalMap: normalMap,
        normalScale: new THREE.Vector2(0.15, 0.15),
        reflectivity: 0.8,
      });
    } else {
      // Black pieces: Deep Dark Walnut / Weighted Bronze
      return new THREE.MeshPhysicalMaterial({
        color: 0x221b18,
        roughness: 0.22,
        metalness: 0.35,
        clearcoat: 0.4,
        clearcoatRoughness: 0.15,
        normalMap: normalMap,
        normalScale: new THREE.Vector2(0.2, 0.2),
        reflectivity: 0.9,
      });
    }
  } else {
    // Marble & Onyx Theme
    if (color === 'w') {
      // White Marble / Translucent Ivory (Subsurface Scattering)
      return new THREE.MeshPhysicalMaterial({
        color: 0xfaf8f5,
        roughness: 0.1,
        metalness: 0.02,
        transmission: 0.25, // SSS translucency
        thickness: 0.6,
        attenuationDistance: 1.2,
        attenuationColor: new THREE.Color(0xfff6e6),
        clearcoat: 0.85,
        clearcoatRoughness: 0.05,
        normalMap: normalMap,
        normalScale: new THREE.Vector2(0.08, 0.08),
      });
    } else {
      // Black Obsidian Onyx
      return new THREE.MeshPhysicalMaterial({
        color: 0x0f1115,
        roughness: 0.12,
        metalness: 0.15,
        transmission: 0.12,
        thickness: 0.8,
        attenuationDistance: 1.0,
        attenuationColor: new THREE.Color(0x3a2010),
        clearcoat: 0.9,
        clearcoatRoughness: 0.05,
        normalMap: normalMap,
        normalScale: new THREE.Vector2(0.1, 0.1),
      });
    }
  }
}

/**
 * Chessboard Tile Materials
 * STRICT REQUIREMENT: Dark tile = #769656, Light tile = #eeeed2
 */
export const TILE_COLORS = {
  dark: '#769656',
  light: '#eeeed2',
};

export function createTileMaterials(): { light: THREE.MeshPhysicalMaterial; dark: THREE.MeshPhysicalMaterial } {
  const normalMap = getNormalMap();

  const lightMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(TILE_COLORS.light),
    roughness: 0.25,
    metalness: 0.02,
    clearcoat: 0.2,
    clearcoatRoughness: 0.1,
    normalMap: normalMap,
    normalScale: new THREE.Vector2(0.08, 0.08),
  });

  const darkMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(TILE_COLORS.dark),
    roughness: 0.28,
    metalness: 0.02,
    clearcoat: 0.2,
    clearcoatRoughness: 0.1,
    normalMap: normalMap,
    normalScale: new THREE.Vector2(0.08, 0.08),
  });

  return { light: lightMaterial, dark: darkMaterial };
}

// Outer wooden/brass border frame material
export function createFrameMaterial(theme: MaterialTheme): THREE.MeshPhysicalMaterial {
  const normalMap = getNormalMap();
  if (theme === 'wood-bronze') {
    return new THREE.MeshPhysicalMaterial({
      color: 0x3d2314, // Dark mahogany border
      roughness: 0.3,
      metalness: 0.1,
      clearcoat: 0.4,
      normalMap: normalMap,
      normalScale: new THREE.Vector2(0.3, 0.3),
    });
  } else {
    return new THREE.MeshPhysicalMaterial({
      color: 0x181a1e, // Brushed dark titanium/onyx border
      roughness: 0.2,
      metalness: 0.6,
      clearcoat: 0.6,
      normalMap: normalMap,
      normalScale: new THREE.Vector2(0.2, 0.2),
    });
  }
}
