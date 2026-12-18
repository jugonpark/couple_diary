import * as T from 'three'

// Fine, stable fibres for the unwrapped GLBs and the instanced scenery.
// Mipmaps fade the flecks at a distance instead of letting them sparkle as the camera zooms.
function fibres() {
  const n = 128
  const bytes = new Uint8Array(n * n)
  let seed = 91
  for (let i = 0; i < bytes.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    bytes[i] = seed >>> 24
  }
  const grain = new T.DataTexture(bytes, n, n, T.RedFormat)
  grain.wrapS = grain.wrapT = T.RepeatWrapping
  grain.minFilter = T.LinearMipmapLinearFilter
  grain.magFilter = T.LinearFilter
  grain.generateMipmaps = true
  grain.needsUpdate = true
  return grain
}

const treated = new WeakSet<T.MeshStandardMaterial>()
export function felt<TMaterial extends T.MeshStandardMaterial>(mat: TMaterial, roughness = 0.94) {
  if (treated.has(mat)) return mat
  treated.add(mat)
  mat.roughness = roughness
  mat.metalness = 0
  if (mat instanceof T.MeshPhysicalMaterial) {
    mat.clearcoat = 0
    mat.specularIntensity = 0
  }
  const grain = fibres()
  mat.addEventListener('dispose', () => grain.dispose())
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.fibreNoise = { value: grain }
    shader.vertexShader =
      'varying vec3 fibrePos;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      #ifdef USE_INSTANCING
        fibrePos = (instanceMatrix * vec4(position,1.0)).xyz;
      #else
        fibrePos = position;
      #endif
    `,
      )
    shader.fragmentShader =
      'uniform sampler2D fibreNoise;\nvarying vec3 fibrePos;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        vec3 p = fibrePos * .76;
        float nap = texture2D(fibreNoise, p.xy + p.z * vec2(.36,.75)).r
                  + texture2D(fibreNoise, p.yz + p.x * vec2(-.63,.42)).r - 1.0;
        diffuseColor.rgb *= 1.0 + nap * .25;
      `,
        )
        .replace(
          '#include <lights_physical_fragment>',
          `
        #include <lights_physical_fragment>
        material.roughness = roughnessFactor;
        material.specularColor *= .14;
        material.specularF90 *= .14;
      `,
        )
  }
  mat.needsUpdate = true
  return mat
}

export function skyLight(intensity: number) {
  return new T.HemisphereLight(0xfff5e6, 0xd8c8b8, intensity)
}
export function rimLight() {
  const light = new T.DirectionalLight(0xffdfbd, 0.54)
  light.position.set(-5, 3.2, -3)
  return light
}
