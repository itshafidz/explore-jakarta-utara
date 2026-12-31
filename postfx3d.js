import * as THREE from "./vendor/three.module.min.js";

// --- 1. Shader Volumetric Light Shaft (halus, tanpa tepi keras) ---
export function createVolumetricShaftMaterial(colorHex = 0xfff3c4, intensity = 0.24) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uIntensity: { value: intensity },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uIntensity;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vec3 viewDir = normalize(vViewPos);
        // Fresnel lembut agar tepi kerucut cahaya memudar alami di udara lembap
        float edge = pow(abs(dot(vNormalView, viewDir)), 1.65);
        // Fade memanjang dari sumber lampu (vUv.y = 1) ke ujung (vUv.y = 0)
        float along = smoothstep(0.0, 0.72, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
        // Kabut tipis bergerak halus
        float mist = 0.88 + 0.12 * sin(vUv.y * 10.0 - uTime * 1.4 + vUv.x * 6.283);
        float alpha = edge * along * mist * uIntensity;
        gl_FragColor = vec4(uColor * (1.2 + along * 0.4), alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
  });
}

// --- 2. Shader Planar Reflection (pantulan cermin lembut pada aspal basah) ---
export function createPlanarReflectionMaterial(reflectionTexture) {
  return new THREE.ShaderMaterial({
    uniforms: {
      tReflection: { value: reflectionTexture },
      uOpacity: { value: 0.24 },
      uTint: { value: new THREE.Color(0xcbd5e1) },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec4 vClipPos;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vClipPos = projectionMatrix * viewMatrix * worldPos;
        gl_Position = vClipPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tReflection;
      uniform float uOpacity;
      uniform vec3 uTint;
      uniform float uTime;
      varying vec4 vClipPos;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vec2 ndc = vClipPos.xy / max(0.0001, vClipPos.w);
        vec2 screenUv = ndc * 0.5 + 0.5;
        // Distorsi riak sangat tipis seperti aspal lembap habis hujan di Jakarta
        float ripple = sin(vWorldPos.z * 0.28 + uTime * 1.2) * 0.002 +
                       cos(vWorldPos.x * 0.35 - uTime * 0.9) * 0.0018;
        vec2 reflUv = clamp(vec2(screenUv.x + ripple, 1.0 - screenUv.y - ripple), 0.002, 0.998);
        vec3 reflCol = texture2D(tReflection, reflUv).rgb;

        // Fresnel pendekatan sederhana dari jarak pandang & tepi lintasan jalan
        float edgeFade = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
        float alpha = edgeFade * uOpacity;
        gl_FragColor = vec4(reflCol * uTint, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
}

// --- 3. Pipeline Post-Processing Ringan: Emissive Bloom + ACES Filmic + Color Grading ---
export class PostFXPipeline {
  constructor(renderer, width, height) {
    this.renderer = renderer;
    this.enabled = true;

    const w = Math.max(2, width);
    const h = Math.max(2, height);
    const bw = Math.max(2, Math.floor(w / 3));
    const bh = Math.max(2, Math.floor(h / 3));

    const rtOpts = {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      depthBuffer: true,
    };

    this.sceneRT = new THREE.WebGLRenderTarget(w, h, rtOpts);
    this.brightRT = new THREE.WebGLRenderTarget(bw, bh, { ...rtOpts, depthBuffer: false });
    this.blurRT1 = new THREE.WebGLRenderTarget(bw, bh, { ...rtOpts, depthBuffer: false });
    this.blurRT2 = new THREE.WebGLRenderTarget(bw, bh, { ...rtOpts, depthBuffer: false });

    // Fullscreen quad scene
    this.quadScene = new THREE.Scene();
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quadGeo = new THREE.PlaneGeometry(2, 2);

    this.brightMat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: this.sceneRT.texture },
        uThreshold: { value: 0.62 },
        uKnee: { value: 0.25 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse;
        uniform float uThreshold;
        uniform float uKnee;
        varying vec2 vUv;
        void main() {
          vec3 col = texture2D(tDiffuse, vUv).rgb;
          float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
          float soft = clamp((lum - uThreshold + uKnee) / (2.0 * uKnee), 0.0, 1.0);
          float contrib = max(lum - uThreshold, soft * soft * uKnee) / max(0.0001, lum);
          gl_FragColor = vec4(col * clamp(contrib, 0.0, 1.8), 1.0);
        }
      `,
      depthTest: false,
      depthWrite: false,
    });

    this.blurMat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null },
        uDir: { value: new THREE.Vector2(1.0 / bw, 0.0) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse;
        uniform vec2 uDir;
        varying vec2 vUv;
        void main() {
          vec3 sum = texture2D(tDiffuse, vUv).rgb * 0.227027;
          sum += texture2D(tDiffuse, vUv + uDir * 1.384615).rgb * 0.316216;
          sum += texture2D(tDiffuse, vUv - uDir * 1.384615).rgb * 0.316216;
          sum += texture2D(tDiffuse, vUv + uDir * 3.230769).rgb * 0.070270;
          sum += texture2D(tDiffuse, vUv - uDir * 3.230769).rgb * 0.070270;
          gl_FragColor = vec4(sum, 1.0);
        }
      `,
      depthTest: false,
      depthWrite: false,
    });

    // Composite: Bloom + ACES Filmic Tone Mapping + Color Grading (Lift/Gain/Contrast/Sat/Vignette)
    this.compositeMat = new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: this.sceneRT.texture },
        tBloom: { value: this.blurRT2.texture },
        uBloomStrength: { value: 0.65 },
        uExposure: { value: 1.08 },
        uContrast: { value: 1.08 },
        uSaturation: { value: 1.14 },
        uShadowTint: { value: new THREE.Vector3(0.95, 0.98, 1.06) },
        uHighlightTint: { value: new THREE.Vector3(1.06, 1.01, 0.95) },
        uVignette: { value: 0.26 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tScene;
        uniform sampler2D tBloom;
        uniform float uBloomStrength;
        uniform float uExposure;
        uniform float uContrast;
        uniform float uSaturation;
        uniform vec3 uShadowTint;
        uniform vec3 uHighlightTint;
        uniform float uVignette;
        varying vec2 vUv;

        vec3 acesFilm(vec3 x) {
          const float a = 2.51;
          const float b = 0.03;
          const float c = 2.43;
          const float d = 0.59;
          const float e = 0.14;
          return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
        }

        void main() {
          vec3 col = texture2D(tScene, vUv).rgb;
          vec3 bloom = texture2D(tBloom, vUv).rgb;
          col = (col + bloom * uBloomStrength) * uExposure;
          col = acesFilm(col);

          // Color grading split-tone bayangan & highlight
          float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
          vec3 graded = mix(col * uShadowTint, col * uHighlightTint, smoothstep(0.18, 0.85, lum));

          // Contrast & Saturation
          graded = (graded - 0.5) * uContrast + 0.5;
          float gLum = dot(graded, vec3(0.2126, 0.7152, 0.0722));
          graded = mix(vec3(gLum), graded, uSaturation);

          // Subtle cinematic vignette
          vec2 p = vUv - 0.5;
          float vig = 1.0 - dot(p, p) * uVignette * 2.1;
          graded *= clamp(vig, 0.55, 1.0);

          gl_FragColor = vec4(clamp(graded, 0.0, 1.0), 1.0);
        }
      `,
      depthTest: false,
      depthWrite: false,
    });

    this.quadMesh = new THREE.Mesh(this.quadGeo, this.brightMat);
    this.quadScene.add(this.quadMesh);
    this._bw = bw;
    this._bh = bh;
  }

  setSize(width, height) {
    const w = Math.max(2, width);
    const h = Math.max(2, height);
    const bw = Math.max(2, Math.floor(w / 3));
    const bh = Math.max(2, Math.floor(h / 3));
    this.sceneRT.setSize(w, h);
    this.brightRT.setSize(bw, bh);
    this.blurRT1.setSize(bw, bh);
    this.blurRT2.setSize(bw, bh);
    this._bw = bw;
    this._bh = bh;
  }

  setGradingPreset(period) {
    const u = this.compositeMat.uniforms;
    if (period === "night") {
      u.uBloomStrength.value = 0.88;
      u.uExposure.value = 1.12;
      u.uContrast.value = 1.12;
      u.uSaturation.value = 1.18;
      u.uShadowTint.value.set(0.88, 0.94, 1.14);
      u.uHighlightTint.value.set(1.12, 1.03, 0.9);
      u.uVignette.value = 0.34;
      this.brightMat.uniforms.uThreshold.value = 0.52;
    } else if (period === "golden") {
      u.uBloomStrength.value = 0.72;
      u.uExposure.value = 1.06;
      u.uContrast.value = 1.1;
      u.uSaturation.value = 1.22;
      u.uShadowTint.value.set(0.9, 0.97, 1.12);
      u.uHighlightTint.value.set(1.16, 1.0, 0.84);
      u.uVignette.value = 0.28;
      this.brightMat.uniforms.uThreshold.value = 0.6;
    } else if (period === "dawn") {
      u.uBloomStrength.value = 0.55;
      u.uExposure.value = 1.05;
      u.uContrast.value = 1.05;
      u.uSaturation.value = 1.1;
      u.uShadowTint.value.set(0.94, 0.98, 1.08);
      u.uHighlightTint.value.set(1.1, 1.02, 0.92);
      u.uVignette.value = 0.22;
      this.brightMat.uniforms.uThreshold.value = 0.68;
    } else {
      // Day
      u.uBloomStrength.value = 0.38;
      u.uExposure.value = 1.03;
      u.uContrast.value = 1.07;
      u.uSaturation.value = 1.12;
      u.uShadowTint.value.set(0.96, 0.99, 1.04);
      u.uHighlightTint.value.set(1.04, 1.02, 0.98);
      u.uVignette.value = 0.16;
      this.brightMat.uniforms.uThreshold.value = 0.78;
    }
  }

  render(scene, camera) {
    if (!this.enabled) {
      this.renderer.setRenderTarget(null);
      this.renderer.render(scene, camera);
      return;
    }

    // 1. Render scene utama ke sceneRT
    this.renderer.setRenderTarget(this.sceneRT);
    this.renderer.render(scene, camera);

    // 2. Ekstrak piksel terang emissive -> brightRT
    this.quadMesh.material = this.brightMat;
    this.brightMat.uniforms.tDiffuse.value = this.sceneRT.texture;
    this.renderer.setRenderTarget(this.brightRT);
    this.renderer.render(this.quadScene, this.quadCam);

    // 3. Separable Gaussian Blur (2 iterasi: horizontal + vertical)
    this.quadMesh.material = this.blurMat;
    this.blurMat.uniforms.tDiffuse.value = this.brightRT.texture;
    this.blurMat.uniforms.uDir.value.set(1.8 / this._bw, 0.0);
    this.renderer.setRenderTarget(this.blurRT1);
    this.renderer.render(this.quadScene, this.quadCam);

    this.blurMat.uniforms.tDiffuse.value = this.blurRT1.texture;
    this.blurMat.uniforms.uDir.value.set(0.0, 1.8 / this._bh);
    this.renderer.setRenderTarget(this.blurRT2);
    this.renderer.render(this.quadScene, this.quadCam);

    // 4. Composite final: Scene + Bloom + ACES + Color Grading -> Screen
    this.quadMesh.material = this.compositeMat;
    this.compositeMat.uniforms.tScene.value = this.sceneRT.texture;
    this.compositeMat.uniforms.tBloom.value = this.blurRT2.texture;
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.quadScene, this.quadCam);
  }
}
