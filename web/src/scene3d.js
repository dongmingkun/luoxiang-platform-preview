import { organAnchor } from "./organ-anchor.js";
import { viewerRelease, canLoad, verifiedAssets, ModelUnavailableError } from "./model-release.js?v=20261130fix";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { mountViewNavigation, settleViewMotion } from "./view-navigation.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { createMeridianSystem } from "./meridians.js?v=20261130audit";
import { createBodySurface } from "./body-paths.js";
import { mountFlowDisplay } from "./flow-display.js";
import { MeridianInspector } from "./model-inspector.js?v=20261130card";
import { createTaiji, createDantians, createClock, createStasis } from "./fx.js?v=20261210twin";
import { ORGAN_META, ZANG_KEYS, NORMAL_STATE } from "./knowledge.js?v=20261107defense";

const SKIN_VERT = /* glsl */ `
  varying vec3 vN;
  varying vec3 vW;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vW = wp.xyz;
    vN = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKIN_FRAG = /* glsl */ `
  uniform vec3 uRim;
  uniform vec3 uSkin;
  uniform vec3 uSkinDeep;
  uniform vec3 uLightDir;
  uniform float uOpacity;
  uniform float uBlocked;
  uniform float uInflame;
  uniform float uMode;
  uniform vec3 uFocusPoint;
  uniform float uFocusRadius;
  uniform float uTime;
  uniform float uYin;
  uniform float uYang;
  uniform float uQi;
  uniform float uQiField;
  uniform float uScanActive;
  uniform float uScanY;
  uniform float uModelHeight;
  varying vec3 vN;
  varying vec3 vW;

  // 轻量 GPU 3D 气机流场波函数（零纹理采样，60fps 集显流畅）
  float qiWave(vec3 p, float t) {
    float a = sin(p.y * 13.0 - t * 2.1 + sin(p.x * 9.0 + p.z * 7.0) * 1.4);
    float b = sin(p.y * 23.0 - t * 3.4 - cos(p.z * 11.0 - p.x * 8.0) * 1.2);
    float c = cos(p.x * 16.0 + p.z * 14.0 + t * 1.1);
    return 0.5 + 0.28 * a + 0.14 * b + 0.08 * c;
  }

  void main() {
    vec3 N = normalize(vN);
    vec3 V = normalize(cameraPosition - vW);
    float fres = pow(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 2.7);

    // 随视角转动的斜上方补光，让背部和肢体内侧也能读出体表起伏。
    vec3 viewNormal = normalize(mat3(viewMatrix) * N);
    float key = dot(viewNormal, normalize(vec3(-0.45, 0.62, 0.78)));
    float light = mix(key, dot(N, normalize(uLightDir)), 0.25);
    float ndl = clamp(light, 0.0, 1.0);
    float wrap = clamp((light + 0.55) / 1.55, 0.0, 1.0);
    vec3 col = mix(uSkinDeep, uSkin, smoothstep(0.05, 0.95, wrap));
    col *= 0.86 + ndl * 0.20;
    // 柔和次表面暖透，不泛橙红
    col += vec3(0.055, 0.032, 0.024) * pow(wrap, 2.2) * (1.0 - fres);
    col += uRim * fres * 0.28;
    col = mix(col, vec3(0.70, 0.22, 0.18), uInflame * 0.18);
    col = mix(col, vec3(0.38, 0.24, 0.48), uBlocked * 0.15);

    float alpha = uOpacity + fres * 0.48 + 0.14;

    // ✦ 高精尖特性一：GPU 阴阳三焦气机场热力着色器（Yin-Yang Volumetric Qi-Field）
    if (uQiField > 0.01) {
      float hNorm = clamp(vW.y / max(0.5, uModelHeight), 0.0, 1.0);
      // 下焦(丹田/腰肾 0.42–0.56) -> 中焦(脾胃 0.56–0.70) -> 上焦(心肺 0.70–0.85)
      float dantianMask = exp(-pow((hNorm - 0.49) / 0.14, 2.0));
      float middleMask = exp(-pow((hNorm - 0.64) / 0.13, 2.0));
      float upperMask = exp(-pow((hNorm - 0.79) / 0.14, 2.0));
      float flow = qiWave(vW, uTime * (0.7 + uQi * 0.8));

      // 局部阳气温煦指数：阳虚时下焦偏寒蓝，温阳调理后赤金阳气自丹田升腾温煦三焦
      float yangDelta = (uYang - uYin) * 1.45;
      float localHeat = clamp(
        0.50 + yangDelta * (0.78 + 0.45 * dantianMask)
        + (uYang - 0.45) * 0.65 * (dantianMask + 0.65 * middleMask)
        + uInflame * 0.42 * upperMask
        - uBlocked * 0.26 * middleMask
        + (flow - 0.5) * 0.24,
        0.0, 1.0
      );

      vec3 coldYin = vec3(0.11, 0.48, 0.78);    // 玄蓝寒阴
      vec3 calmJade = vec3(0.15, 0.76, 0.62);   // 阴平阳秘·翡翠玉青
      vec3 warmYang = vec3(0.96, 0.70, 0.24);   // 温润赤金阳气
      vec3 hotFire = vec3(0.96, 0.36, 0.20);    // 偏亢实热

      vec3 thermal = localHeat < 0.48
        ? mix(coldYin, calmJade, smoothstep(0.08, 0.48, localHeat))
        : (localHeat < 0.80
            ? mix(calmJade, warmYang, smoothstep(0.48, 0.80, localHeat))
            : mix(warmYang, hotFire, smoothstep(0.80, 1.0, localHeat)));

      // 沿经脉走向的丝状流光脉动
      float wisps = smoothstep(0.58, 0.94, flow) * (0.45 + 0.55 * uQi);
      float fieldBlend = uQiField * (0.46 + 0.34 * fres + 0.20 * wisps);
      col = mix(col, thermal * (0.76 + 0.45 * wrap) + thermal * wisps * 0.38, clamp(fieldBlend, 0.0, 0.88));
      col += mix(calmJade, warmYang, localHeat) * fres * uQiField * 0.55;
      alpha = max(alpha, clamp(0.18 + fres * 0.62 + wisps * 0.18, 0.0, 0.88) * uQiField);
    }

    // ✦ 高精尖特性二：GPU 全息三焦断层扫描光带（Holographic Cross-Section Scan Band）
    if (uScanActive > 0.01) {
      float dy = abs(vW.y - uScanY);
      float bandCore = smoothstep(0.018, 0.0, dy);
      float bandHalo = smoothstep(0.085, 0.0, dy) * 0.45;
      float scanGrid = 0.5 + 0.5 * sin(vW.x * 85.0 + uTime * 3.0) * cos(vW.z * 85.0 - uTime * 2.4);
      vec3 scanCol = mix(vec3(0.24, 0.95, 0.78), vec3(1.0, 0.82, 0.38), bandCore);
      col += scanCol * (bandCore * 1.15 + bandHalo * (0.45 + 0.55 * scanGrid)) * uScanActive;
      alpha = max(alpha, clamp((bandCore * 0.88 + bandHalo * 0.42) * uScanActive, 0.0, 0.94));
    }

    if (uFocusRadius > 0.0) {
      float outside = smoothstep(uFocusRadius * 0.70, uFocusRadius * 1.60, distance(vW, uFocusPoint));
      col = mix(col, vec3(0.10,0.21,0.19) * (0.78 + wrap * 0.68) + uRim * fres * 0.10, outside * 0.88);
    }
    gl_FragColor = vec4(col, uMode > 1.5 ? 1.0 : clamp(alpha, 0.0, 0.90));
  }
`;

// 真实解剖色：接近参考视频里的皮肤/脏器观感，不再全部用高饱和五行色。
const ANATOMY_COLORS = {
  Heart: "#9e3b35",
  Liver: "#6e4233",
  Spleen: "#7c4a52",
  Lungs: "#c99b96",
  Kidneys: "#7b4543",
  Stomach: "#c58a76",
  SmallIntestine: "#c79a7b",
  LargeIntestine: "#b98b6c",
  Gallbladder: "#597a4f",
  Bladder: "#b39c72",
  Pancreas: "#c7a07c",
  Brain: "#d6c3b1",
  Trachea: "#c9b5a7",
  Airways: "#d8bcae",
  Uterus: "#b56b78",
  Ovaries: "#c9939a",
  FallopianTubes: "#c88f98",
};

function colorOf(key) {
  return new THREE.Color(ORGAN_META[key]?.color || "#aaaaaa");
}

export class TCMScene3D {
  constructor(container, labelLayer, loadingTextEl) {
    this.container = container;
    this.flowDisplay = mountFlowDisplay(document.getElementById("flow-display"), value => this.meridians?.setFlowDisplay(value));
    this.labelLayer = labelLayer;
    this.loadingTextEl = loadingTextEl;
    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this.state = { ...NORMAL_STATE };
    this.affectedOrgans = [];
    this.affectedMeridians = [];
    this.organs = new Map();
    this.labels = new Map();
    this.skin = null;
    this.skeleton = null;
    this.glbScene = null;
    this.sex = "male";
    this.modelHeight = 1.72;
    this._loadToken = 0;
    this._sexToken = 0;
    this.layers = { skin: true, organs: true, skeleton: false, meridians: true, vessels: false, flow: true, clock: false, taiji: false };
    this.skinOpacity = 0.10;
    this.visualMode = "real";
    this.dayNight = "day";
    this.labelsVisible = true;
    this.selectedOrgan = null;
    this._cameraTween = null;
    this._orbitOffset = new THREE.Vector3();
    this._orbitFrom = new THREE.Spherical();
    this._orbitTo = new THREE.Spherical();
    this._lastClockKey = "";
    this._calloutSvg = null;
    this._calloutPaths = new Map();
    this._calloutDots = new Map();
    this.qiFieldEnabled = false;
    this.qiFieldStrength = 1.0;
    this.scanEnabled = false;
    this.scanAuto = true;
    this.scanNormY = 0.52;
    this._scanDir = 1;
    this.scanPlaneGroup = null;
  }

  async init(assets) {
    this.release = await viewerRelease;
    if (!assets && this.release?.mode === "local") {
      this.sex = [this.sex, this.sex === "male" ? "female" : "male"].find(sex => canLoad(this.release,sex));
      if (!this.sex) throw new ModelUnavailableError("三维演示需要在本机接入已核验的模型。");
      assets = await verifiedAssets(this.release,this.sex);
    }
    this._setupScene();
    await this._loadPair(this.sex, assets);
    this.setCameraPreset("front", false);
    this._setupLabels();
    this._applyOrgans();
    this.navigation.setAvailable(true);
    this._animate();
  }

  _setupScene() {
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x02070d, 0.035);
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.05, 100);
    this.camera.position.set(1.45, 1.45, 3.15);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.container.appendChild(this.renderer.domElement);
    this.meridianInspector = new MeridianInspector(this.container, this.renderer.domElement, this.camera);
    this.container.addEventListener("tcm:locate-point", event => {
      const p = event.detail;
      const direction = p.userData.normal?.clone() || this.camera.position.clone().sub(p.position).normalize();
      this.setAutoRotate(false);
      settleViewMotion(this.controls);
      this._cameraTween = null;
      this.controls.target.copy(p.position);
      this.camera.position.copy(p.position).addScaledVector(direction, Math.max(this.controls.minDistance, 0.82));
      this.controls.update();
    });

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 0.96, 0);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 0.85;
    this.controls.maxDistance = 5.8;
    this.controls.maxPolarAngle = Math.PI * 0.93;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 1.15;
    this.navigation = mountViewNavigation(this.controls, () => this.setAutoRotate(false));
    this.controls.addEventListener("start", () => {
      this._cameraTween = null;
    });

    this.hemiLight = new THREE.HemisphereLight(0xfff5ec, 0x0b1614, 1.25);
    this.scene.add(this.hemiLight);
    this.keyLight = new THREE.DirectionalLight(0xfff6ee, 2.85);
    this.keyLight.position.set(2.4, 4.2, 3.6);
    this.scene.add(this.keyLight);
    this.rimLight = new THREE.PointLight(0x88d4c8, 5.4, 9);
    this.rimLight.position.set(-2.3, 2.2, -2.3);
    this.scene.add(this.rimLight);
    this.warmLight = new THREE.PointLight(0xffcba6, 3.1, 6.5);
    this.warmLight.position.set(1.4, 1.25, 2.3);
    this.scene.add(this.warmLight);

    // Subtle calibrated medical pedestal ring visible in real mode
    this.realPlinth = new THREE.Group();
    const plinthRingOuter = new THREE.Mesh(
      new THREE.RingGeometry(0.46, 0.472, 96),
      new THREE.MeshBasicMaterial({ color: 0x6ec3a8, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false }),
    );
    plinthRingOuter.rotation.x = -Math.PI / 2;
    plinthRingOuter.position.y = 0.004;
    const plinthRingInner = new THREE.Mesh(
      new THREE.RingGeometry(0.31, 0.316, 96),
      new THREE.MeshBasicMaterial({ color: 0xc9a86a, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }),
    );
    plinthRingInner.rotation.x = -Math.PI / 2;
    plinthRingInner.position.y = 0.004;
    const plinthDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.46, 72),
      new THREE.MeshBasicMaterial({ color: 0x0f2a23, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }),
    );
    plinthDisc.rotation.x = -Math.PI / 2;
    plinthDisc.position.y = 0.002;
    this.realPlinth.add(plinthDisc, plinthRingOuter, plinthRingInner);
    this.scene.add(this.realPlinth);


    this.taiji = createTaiji({ taiji: { position: { x: 0, y: 1.02, z: 0.17 }, radius: 0.1 } });
    this.scene.add(this.taiji.group);
    this.clockRing = createClock();
    this.scene.add(this.clockRing.group);
    this.stasis = createStasis();
    this.scene.add(this.stasis.group);
    this.dantians = createDantians({ dantians: [] });
    this.scene.add(this.dantians.group);

    // ✦ 全息三焦断层扫描光环（随 scanEnabled 显示与巡航）
    this.scanPlaneGroup = new THREE.Group();
    this.scanPlaneGroup.name = "SanjiaoScanPlane";
    this.scanPlaneGroup.visible = false;
    const scanOuter = new THREE.Mesh(
      new THREE.RingGeometry(0.36, 0.378, 96),
      new THREE.MeshBasicMaterial({ color: 0x3ef0c6, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }),
    );
    scanOuter.rotation.x = -Math.PI / 2;
    const scanInner = new THREE.Mesh(
      new THREE.RingGeometry(0.24, 0.248, 72),
      new THREE.MeshBasicMaterial({ color: 0xf6cf76, transparent: true, opacity: 0.64, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }),
    );
    scanInner.rotation.x = -Math.PI / 2;
    const scanDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.36, 64),
      new THREE.MeshBasicMaterial({ color: 0x1ea88b, transparent: true, opacity: 0.10, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }),
    );
    scanDisc.rotation.x = -Math.PI / 2;
    this.scanPlaneGroup.add(scanDisc, scanOuter, scanInner);
    this.scanPlaneGroup.userData = { scanOuter, scanInner };
    this.scene.add(this.scanPlaneGroup);

    this._resize();
    new ResizeObserver(() => this._resize()).observe(this.container);
  }

  _resize() {
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  _setLoading(text) {
    if (this.loadingTextEl) this.loadingTextEl.textContent = text;
  }

  async _loadPair(sex, assets) {
    const token = ++this._loadToken;
    const female = sex === "female";
    const path = female ? "assets/anatomy_female.glb?v=20261130female2" : "assets/anatomy_male.glb?v=20261130female2";
    const loader = new GLTFLoader();
    this._setLoading(female ? "正在载入女性教学模型…" : "正在载入男性教学模型…");
    const glb = assets ? loader.parseAsync(assets.anatomy, "") : new Promise((resolve, reject) => {
      loader.load(path, resolve, xhr => {
        if (xhr.total) {
          const pct = Math.min(100, Math.round((xhr.loaded / xhr.total) * 100));
          this._setLoading(`正在载入解剖模型 ${pct}%`);
        }
      }, err => {
        this._setLoading("解剖模型加载失败");
        reject(err);
      });
    });
    const channels = assets ? assets.meridians : fetch(female ? "assets/meridians_female.json?v=20261130female2" : "assets/meridians.json?v=20261130female2")
      .then(response => {
        if (!response.ok) throw new Error("经络文件加载失败");
        return response.json();
      });
    const [model, paths] = await Promise.allSettled([glb, channels]);
    if (model.status === "rejected") throw model.reason;
    const gltf = model.value;
    if (token !== this._loadToken || paths.status !== "fulfilled" || !Array.isArray(paths.value?.meridians)) {
      this._disposeObject(gltf.scene);
      if (token === this._loadToken) throw new Error("经络文件不可用，请核对本地模型版本。");
      return false;
    }

    if (this.glbScene) {
      this.scene.remove(this.glbScene);
      this._disposeObject(this.glbScene);
    }
    this.glbScene = gltf.scene;
    this.scene.add(gltf.scene);
    this.skin = null;
    this.skeleton = null;
    this.skinMaterial = null;
    this.organs.clear();
    this.labels.forEach(el => { el.style.display = "none"; });

    gltf.scene.updateWorldMatrix(true, true);
    gltf.scene.traverse(obj => {
      if (!obj.isMesh) return;
      const name = obj.name || "";
      obj.castShadow = false;
      obj.receiveShadow = false;
      if (name === "TCM_Body" || name.startsWith("TCM_Body")) {
        this._setupSkin(obj);
      } else if (name.startsWith("ORGAN_")) {
        const key = Object.keys(ORGAN_META).find(k => name.startsWith(`ORGAN_${k}`));
        if (key) this._setupOrgan(obj, key);
      } else if (name.includes("Skeleton")) {
        this._setupSkeleton(obj);
      }
    });

    const box = new THREE.Box3().setFromObject(gltf.scene);
    this.modelHeight = Math.max(0.1, box.getSize(new THREE.Vector3()).y);
    this._updateOrganCenters();
    this.bodySurface = createBodySurface(this.skin);
    this._applyMeridians(paths.value);
    document.documentElement.dataset.loadedModel = sex;
    document.dispatchEvent(new Event("tcm:model-ready"));
    this._setLoading("");
    return true;
  }

  _disposeObject(root) {
    const geometries = new Set();
    const materials = new Set();
    root.traverse(obj => {
      if (obj.geometry) geometries.add(obj.geometry);
      if (obj.material) {
        for (const m of Array.isArray(obj.material) ? obj.material : [obj.material]) materials.add(m);
      }
    });
    geometries.forEach(g => g.dispose());
    materials.forEach(m => {
      for (const key of Object.keys(m)) {
        const value = m[key];
        if (value && value.isTexture) value.dispose();
      }
      m.dispose();
    });
  }

  _setupSkin(mesh) {
    this.skin = mesh;
    this.skinMaterial = new THREE.ShaderMaterial({
      vertexShader: SKIN_VERT,
      fragmentShader: SKIN_FRAG,
      uniforms: {
        uRim: { value: new THREE.Color("#cde6dc") },
        uSkin: { value: new THREE.Color("#ddd2c7") },
        uSkinDeep: { value: new THREE.Color("#94887f") },
        uLightDir: { value: new THREE.Vector3(2.2, 3.8, 3.4).normalize() },
        uOpacity: { value: this.skinOpacity },
        uBlocked: { value: 0 },
        uInflame: { value: 0 },
        uMode: { value: 1 },
        uFocusPoint: { value: new THREE.Vector3() },
        uFocusRadius: { value: 0 },
        uTime: { value: 0 },
        uYin: { value: this.state?.yin ?? 0.5 },
        uYang: { value: this.state?.yang ?? 0.5 },
        uQi: { value: this.state?.qi ?? 0.8 },
        uQiField: { value: this.qiFieldEnabled ? this.qiFieldStrength : 0 },
        uScanActive: { value: this.scanEnabled ? 1 : 0 },
        uScanY: { value: this.modelHeight * this.scanNormY },
        uModelHeight: { value: this.modelHeight },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    this.skin.material = this.skinMaterial;
    this.skin.renderOrder = 3;
  }

  _setupOrgan(mesh, key) {
    const color = colorOf(key);
    const anatomy = new THREE.Color(ANATOMY_COLORS[key] || "#a97f6a");
    const material = new THREE.MeshStandardMaterial({
      color: anatomy.clone(),
      emissive: anatomy.clone(),
      emissiveIntensity: 0.08,
      roughness: 0.62,
      metalness: 0.02,
    });
    mesh.material = material;
    mesh.renderOrder = 2;
    mesh.userData.organKey = key;
    this.organs.set(key, {
      mesh, material, key,
      baseColor: color,
      anatomyColor: anatomy,
      center: new THREE.Vector3(),
    });
  }

  _setupSkeleton(mesh) {
    this.skeleton = mesh;
    mesh.material = new THREE.MeshStandardMaterial({
      color: new THREE.Color("#e0d8c2"),
      emissive: new THREE.Color("#6c7b8a"),
      emissiveIntensity: 0.22,
      roughness: 0.58,
      metalness: 0.02,
      transparent: true,
      opacity: 0.82,
      depthWrite: true,
    });
    mesh.renderOrder = 1;
  }

  _applyMeridians(data) {
    this.data = data;

    const selection = this.meridianInspector.selection;
    this.meridianInspector.setSystem(null);
    if (this.meridians) {
      this.scene.remove(this.meridians.group);
      this._disposeObject(this.meridians.group);
    }
    this.meridians = createMeridianSystem(data, this.bodySurface);
    this.meridians.setFlowDisplay(this.flowDisplay);
    this.scene.add(this.meridians.group);
    this.meridianInspector.setSystem(this.meridians);
    if (this.layers.meridians) this.meridianInspector.restore(selection);
    this.meridians.setVesselsVisible(this.layers.vessels);

    if (this.taiji) {
      this.scene.remove(this.taiji.group);
      this._disposeObject(this.taiji.group);
    }
    this.taiji = createTaiji(data.taiji ? data : { taiji: { position: { x: 0, y: 1.02, z: 0.17 }, radius: 0.1 } });
    this.scene.add(this.taiji.group);

    if (this.dantians) {
      this.scene.remove(this.dantians.group);
      this._disposeObject(this.dantians.group);
    }
    this.dantians = createDantians(data);
    this.scene.add(this.dantians.group);
    this._updateOrganCenters();
  }

  _updateOrganCenters() {
    const midline = this.skin ? new THREE.Box3().setFromObject(this.skin).getCenter(new THREE.Vector3()).x : 0;
    this.organs.forEach((organ, key) => {
      organ.anchor ??= organAnchor(organ.mesh, key, midline);
      organ.mesh.localToWorld(organ.center.copy(organ.anchor));
    });
  }

  async setSex(sex, assets) {
    const next = sex === "female" ? "female" : "male";
    const token = ++this._sexToken;
    if (next === this.sex && this.glbScene) {
      this._loadToken++;
      return true;
    }
    try {
      if (!assets && this.release?.mode === "local") assets = await verifiedAssets(this.release,next);
      if (token !== this._sexToken) return false;
      const previousHeight = this.modelHeight;
      const ok = await this._loadPair(next, assets);
      if (!ok || token !== this._sexToken) return false;
      this.sex = next;
      this._applyOrgans();
      this.setLayers(this.layers);
      this.setVisualMode(this.visualMode);
      this.setSkinOpacity(this.skinOpacity);
      const ratio = this.modelHeight / previousHeight;
      this._cameraTween = null;
      this.camera.position.multiplyScalar(ratio);
      this.controls.target.multiplyScalar(ratio);
      this.controls.update();
      if (this.selectedOrgan && !this.meridianInspector.selection) this.focusOrgan(this.selectedOrgan);
      return true;
    } catch (err) {
      if (token === this._sexToken) this._setLoading("模型切换失败，已保留上次视图。");
      return false;
    }
  }

  _setupLabels() {
    if (!this.labelLayer) return;
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("class", "callout-svg");
    svg.setAttribute("aria-hidden", "true");
    this.labelLayer.appendChild(svg);
    this._calloutSvg = svg;

    for (const key of [...ZANG_KEYS, "Stomach", "Uterus", "Ovaries"]) {
      if (!ORGAN_META[key]) continue;
      const meta = ORGAN_META[key];
      const el = document.createElement("button");
      el.type = "button";
      el.className = "organ-label";
      el.dataset.organKey = key;
      el.setAttribute("aria-label", `查看${meta.zh}（五行属${meta.element}）`);
      el.innerHTML = `<span class="dot" style="background:${meta.color}"></span><span class="organ-label-zh">${meta.zh}</span><span class="organ-label-el">${meta.element}</span>`;
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        this.selectedOrgan = key;
        this.focusOrgan(key);
        this._updateLabelClasses();
        this.container?.dispatchEvent(new CustomEvent("tcm:organ-select", { detail: { key, meta } }));
      });
      this.labelLayer.appendChild(el);
      this.labels.set(key, el);

      const line = document.createElementNS(svgNS, "polyline");
      line.setAttribute("class", "callout-line");
      svg.appendChild(line);
      this._calloutPaths.set(key, line);

      const dot = document.createElementNS(svgNS, "circle");
      dot.setAttribute("class", "callout-dot");
      dot.setAttribute("r", "3.2");
      dot.style.fill = meta.color;
      svg.appendChild(dot);
      this._calloutDots.set(key, dot);
    }
  }

  _applyOrgans() {
    const s = this.state;
    for (const [key, o] of this.organs) {
      let intensity = 0.58;
      const color = o.anatomyColor.clone();
      if (key === "Heart") {
        intensity = 0.66 + s.qi * 0.12 + s.inflammation * 0.18;
        color.lerp(new THREE.Color("#b64a3d"), s.inflammation * 0.22);
      } else if (key === "Lungs") {
        intensity = 0.54 + s.qi * 0.12 - s.inflammation * 0.05;
        color.lerp(new THREE.Color("#b56b67"), s.inflammation * 0.15);
      } else if (key === "Liver") {
        const blockage = THREE.MathUtils.clamp(s.stagnation, 0, 1);
        intensity = 0.55 + s.qi * 0.12;
        color.lerp(new THREE.Color("#4b2b24"), blockage * 0.30);
      } else if (key === "Kidneys") {
        intensity = 0.48 + s.yang * 0.28 + (1 - s.yin) * 0.08;
        if (s.yang < 0.36) color.lerp(new THREE.Color("#4a3540"), 0.25);
      } else if (key === "Spleen") {
        intensity = 0.50 + s.yang * 0.24;
      } else if (key === "Brain") {
        intensity = 0.58 + s.qi * 0.12;
      } else {
        intensity = 0.55 + s.qi * 0.10;
      }
      intensity *= 1 - s.stagnation * (0.08);
      if (this.affectedOrgans.includes(key)) intensity += 0.18;
      o.material.color.copy(color);
      o.material.emissive.copy(color);
      o.material.roughness = 0.62;
      o.material.metalness = 0.01;
      o.material.emissiveIntensity = THREE.MathUtils.clamp(0.03 + intensity * 0.12, 0.02, 0.45);
      o.material.opacity = 1;
    }
    if (this.skinMaterial) {
      this.skinMaterial.uniforms.uBlocked.value = s.stagnation;
      this.skinMaterial.uniforms.uInflame.value = s.inflammation;
      this.skinMaterial.uniforms.uYin.value = s.yin ?? 0.5;
      this.skinMaterial.uniforms.uYang.value = s.yang ?? 0.5;
      this.skinMaterial.uniforms.uQi.value = s.qi ?? 0.8;
      this.skinMaterial.uniforms.uModelHeight.value = this.modelHeight;
    }
    if (this.meridians) this.meridians.update(s, this.affectedMeridians, this.dayNight);
    this._updateLabelClasses();
  }

  _updateLabelClasses() {
    for (const [key, el] of this.labels) {
      const affected = this.affectedOrgans.includes(key);
      const selected = this.selectedOrgan === key;
      el.classList.toggle("affected", affected);
      el.classList.toggle("is-selected", selected);
      this._calloutPaths.get(key)?.classList.toggle("affected", affected || selected);
      this._calloutDots.get(key)?.classList.toggle("affected", affected || selected);
    }
  }

  setLabelsVisible(visible) {
    this.labelsVisible = Boolean(visible);
    if (this.labelLayer) this.labelLayer.classList.toggle("is-hidden", !this.labelsVisible);
  }

  setCameraPreset(which = "front", animate = true) {
    const y = this.modelHeight * 0.50;
    const dist = this.modelHeight * 0.515 / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const target = new THREE.Vector3(0, y, 0);
    let pos;
    if (which === "back") pos = new THREE.Vector3(0, y + 0.05, -dist);
    else if (which === "left") pos = new THREE.Vector3(-dist, y + 0.05, 0.2);
    else if (which === "right") pos = new THREE.Vector3(dist, y + 0.05, 0.2);
    else pos = new THREE.Vector3(0, y, dist);
    this.setAutoRotate(false);
    settleViewMotion(this.controls);
    this.selectedOrgan = null;
    this._updateLabelClasses();
    if (animate) {
      this._cameraTween = { pos, target, speed: 0.14 };
    } else {
      this._cameraTween = null;
      this.controls.target.copy(target);
      this.camera.position.copy(pos);
      this.controls.update();
    }
  }

  _syncOrganVisibility() {
    for (const [key, o] of this.organs) {
      if (!this.layers.organs || (this.organFilter && !this.organFilter.includes(key))) {
        o.mesh.visible = false;
        continue;
      }
      // Show the brain with the skeleton or when explicitly focused.
      if (key === "Brain" && !this.layers.skeleton) {
        o.mesh.visible = this.affectedOrgans.includes("Brain") || this.selectedOrgan === "Brain";
      } else {
        o.mesh.visible = true;
      }
    }
  }

  setOrganFilter(keys) {
    this.organFilter = keys;
    this._syncOrganVisibility();
  }

  setMeridianFocusOnly(enabled) {
    if (this.meridians?.setFocusOnly) this.meridians.setFocusOnly(enabled);
  }

  setAffected(organs = [], meridians = []) {
    this.affectedOrgans = organs.slice();
    this.affectedMeridians = meridians.slice();
    this._syncOrganVisibility();
    this._updateLabelClasses();
    if (this.meridians) this.meridians.update(this.state, this.affectedMeridians, this.dayNight);
  }

  setState(state, affectedOrgans = [], affectedMeridians = []) {
    this.state = { ...state };
    this.affectedOrgans = affectedOrgans;
    this.affectedMeridians = affectedMeridians;
    this._syncOrganVisibility();
    this._applyOrgans();
  }

  setVisualMode(mode) {
    this.visualMode = mode === "points" ? "points" : "real";
    if (this.skinMaterial) {
      this.skinMaterial.uniforms.uMode.value = this.visualMode === "points" ? 2 : 1;
      this.skinMaterial.depthWrite = this.visualMode === "points";
      this.skinMaterial.transparent = this.visualMode !== "points";
      this.skinMaterial.uniforms.uRim.value.set("#cde6dc");
    }
    this._applyLighting();
    this._syncOrganVisibility();
    if (this.meridians) this.meridians.setStyle(this.visualMode);
    if (this.visualMode === "points") this.setAutoRotate(false);
    this.container.classList.toggle("points-view", this.visualMode === "points");
    if (this.realPlinth) this.realPlinth.visible = true;
    if (this.container) this.container.classList.add("is-real");
    this._applyOrgans();
  }

  _applyLighting() {
    const night = this.dayNight === "night";
    const dim = night ? 0.48 : 1;
    if (this.hemiLight) {
      this.hemiLight.color.set(night ? ("#8fa8c8") : ("#fff5ec"));
      this.hemiLight.groundColor.set("#0b1614");
      this.hemiLight.intensity = (1.25) * dim;
    }
    if (this.keyLight) {
      this.keyLight.color.set(night ? "#a9c4ff" : ("#fff6ee"));
      this.keyLight.intensity = (2.85) * (night ? 0.38 : 1);
    }
    if (this.rimLight) {
      this.rimLight.color.set("#88d4c8");
      this.rimLight.intensity = (5.4) * (night ? 0.55 : 1);
    }
    if (this.warmLight) {
      this.warmLight.color.set("#ffcba6");
      this.warmLight.intensity = (3.1) * (night ? 0.35 : 1);
    }
    if (this.container) this.container.classList.toggle("is-night", night);
  }

  setDayNight(phase) {
    this.dayNight = phase === "night" ? "night" : "day";
    this._applyLighting();
    this._applyOrgans();
  }


  setLayers(layers) {
    this.layers = { ...this.layers, ...layers };
    if (this.skin) this.skin.visible = this.layers.skin;
    this._syncOrganVisibility();
    if (this.skeleton) this.skeleton.visible = this.layers.skeleton;
    if (this.meridians) {
      this.meridians.setVisible(this.layers.meridians);
      this.meridianInspector.setVisible(this.layers.meridians);
      this.meridians.setVesselsVisible(this.layers.vessels);
      this.meridians.setFlowVisible(this.layers.flow !== false);
    }
    this.clockRing.group.visible = this.layers.clock;
    this.stasis.setVisible(this.layers.meridians);
    this.taiji.group.visible = this.layers.taiji;
    this.dantians.group.visible = this.layers.taiji;
  }

  setSkinOpacity(v) {
    this.skinOpacity = v;
    if (this.skinMaterial) this.skinMaterial.uniforms.uOpacity.value = v;
  }

  setQiField(enabled, strength = 1.0) {
    this.qiFieldEnabled = Boolean(enabled);
    this.qiFieldStrength = THREE.MathUtils.clamp(Number(strength) || 1.0, 0.2, 1.4);
    if (this.skinMaterial) {
      this.skinMaterial.uniforms.uQiField.value = this.qiFieldEnabled ? this.qiFieldStrength : 0;
    }
    this.container?.dispatchEvent(new CustomEvent("tcm:qifield", {
      detail: { enabled: this.qiFieldEnabled, strength: this.qiFieldStrength },
    }));
  }

  setScanPlane(enabled, options = {}) {
    this.scanEnabled = Boolean(enabled);
    if (typeof options.auto === "boolean") this.scanAuto = options.auto;
    if (typeof options.normY === "number" && Number.isFinite(options.normY)) {
      this.scanNormY = THREE.MathUtils.clamp(options.normY, 0.06, 0.94);
    }
    if (this.scanPlaneGroup) {
      this.scanPlaneGroup.visible = this.scanEnabled;
      this.scanPlaneGroup.position.y = this.modelHeight * this.scanNormY;
    }
    if (this.skinMaterial) {
      this.skinMaterial.uniforms.uScanActive.value = this.scanEnabled ? 1 : 0;
      this.skinMaterial.uniforms.uScanY.value = this.modelHeight * this.scanNormY;
    }
    this.container?.dispatchEvent(new CustomEvent("tcm:scan-telemetry", { detail: this.getScanTelemetry() }));
  }

  getScanTelemetry() {
    const h = this.scanNormY;
    const heightCm = Math.round(h * (this.sex === "female" ? 162 : 172));
    const s = this.state || NORMAL_STATE;
    let jiao = "下焦 · 肝肾丹田";
    let organs = "肾 · 膀胱 · 命门丹田";
    let channels = "足少阴肾经 · 任脉 · 督脉";
    let localWarm = Math.round(THREE.MathUtils.clamp(50 + (s.yang - s.yin) * 80 + (s.yang - 0.45) * 45, 12, 98));
    if (h >= 0.72) {
      jiao = "上焦 · 心肺清阳";
      organs = "心 · 肺 · 膻中";
      channels = "手太阴肺经 · 手少阴心经 · 督脉";
      localWarm = Math.round(THREE.MathUtils.clamp(55 + (s.yang - s.yin) * 55 + s.inflammation * 32, 18, 98));
    } else if (h >= 0.55) {
      jiao = "中焦 · 脾胃枢机";
      organs = "脾 · 胃 · 肝胆";
      channels = "足阳明胃经 · 足太阴脾经 · 足厥阴肝经";
      localWarm = Math.round(THREE.MathUtils.clamp(52 + (s.yang - s.yin) * 65 - s.stagnation * 22, 15, 98));
    } else if (h < 0.34) {
      jiao = "下肢 · 经脉末梢";
      organs = "足三阴 · 足三阳经络交汇";
      channels = "足太阳膀胱经 · 足少阴肾经 · 足阳明胃经";
      localWarm = Math.round(THREE.MathUtils.clamp(46 + (s.yang - s.yin) * 75, 10, 96));
    }
    return {
      enabled: this.scanEnabled,
      auto: this.scanAuto,
      normY: h,
      heightCm,
      jiao,
      organs,
      channels,
      warmthPct: localWarm,
      qiPct: Math.round((s.qi ?? 0.8) * 100),
    };
  }

  setShichen(hour, meridianId, showRing = true) {
    if (showRing) {
      this.setLayers({ clock: true, taiji: true });
    }
    const entry = this.clockRing?.setTimeOfDay(hour, this.state);
    const isNight = hour >= 19 || hour < 5;
    this.setDayNight(isNight ? "night" : "day");
    if (meridianId) {
      this.setAffected(this.affectedOrgans, [meridianId]);
      this.meridians?.setFocusOnly?.(false);
    }
    return entry;
  }

  setSurfaceFocus(point, radius) {
    const uniforms=this.skinMaterial?.uniforms;
    if (!uniforms) return;
    if (point) uniforms.uFocusPoint.value.copy(point);
    uniforms.uFocusRadius.value=point ? radius : 0;
  }

  focusOrgan(key) {
    const o = this.organs.get(key);
    if (!o) return;
    this.selectedOrgan = key;
    this._updateLabelClasses();
    const target = o.center.clone();
    const pos = o.center.clone().add(new THREE.Vector3(0.55, 0.14, 1.55));
    this.setAutoRotate(false);
    this._cameraTween = { pos, target, speed: 0.14 };
  }

  focusMeridian(baseId) {
    if (!this.meridians) return;
    this.meridianInspector.select(this.meridians.getMeridian(baseId));
    const center = this.meridians.centerOf(baseId);
    const target = center.clone();
    const pos = center.clone().add(new THREE.Vector3(0.85, 0.22, 1.85));
    this.setAutoRotate(false);
    this._cameraTween = { pos, target, speed: 0.14 };
  }

  resetView() {
    this.meridianInspector?.clear();
    this.setCameraPreset("front");
    this._syncOrganVisibility();
  }

  setAutoRotate(enabled) {
    if (enabled) this.navigation?.setMode("rotate");
    this.controls.autoRotate = Boolean(enabled);
    this.container.dispatchEvent(new CustomEvent("tcm:rotation", { detail: this.controls.autoRotate }));
  }

  _updateLabels() {
    if (!this.labels.size) return;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (this._calloutSvg) {
      this._calloutSvg.setAttribute("viewBox", `0 0 ${Math.max(1, w)} ${Math.max(1, h)}`);
    }
    if (!this.labelsVisible || !this.layers.organs) {
      for (const [key, el] of this.labels) {
        el.style.display = "none";
        this._calloutPaths.get(key)?.setAttribute("points", "");
        const dot = this._calloutDots.get(key);
        if (dot) dot.style.display = "none";
      }
      return;
    }

    // Project body centerline and shoulder reference to derive clean bilateral callout rails
    const torsoCenter = new THREE.Vector3(0, this.modelHeight * 0.56, 0).project(this.camera);
    const shoulderRef = new THREE.Vector3(0.24, this.modelHeight * 0.72, 0).project(this.camera);
    const cx = (torsoCenter.x * 0.5 + 0.5) * w;
    const shoulderX = (shoulderRef.x * 0.5 + 0.5) * w;
    const halfSpan = THREE.MathUtils.clamp(Math.abs(shoulderX - cx) + 46, w < 520 ? 86 : 118, w * 0.34);
    const leftRail = THREE.MathUtils.clamp(cx - halfSpan, 52, w * 0.34);
    const rightRail = THREE.MathUtils.clamp(cx + halfSpan, w * 0.66, w - 52);

    const visible = [];
    for (const [key, el] of this.labels) {
      const o = this.organs.get(key);
      if (!o || !o.mesh.visible) {
        el.style.display = "none";
        this._calloutPaths.get(key)?.setAttribute("points", "");
        const dot = this._calloutDots.get(key);
        if (dot) dot.style.display = "none";
        continue;
      }
      const p = o.center.clone().project(this.camera);
      if (p.z > 1 || p.x < -1.15 || p.x > 1.15 || p.y < -1.15 || p.y > 1.15) {
        el.style.display = "none";
        this._calloutPaths.get(key)?.setAttribute("points", "");
        const dot = this._calloutDots.get(key);
        if (dot) dot.style.display = "none";
        continue;
      }
      const ax = (p.x * 0.5 + 0.5) * w;
      const ay = (-p.y * 0.5 + 0.5) * h;
      visible.push({ key, el, ax, ay });
    }

    if (!visible.length) return;

    // Partition cleanly into left & right bilateral columns to prevent any overlapping pile-up
    const left = [];
    const right = [];
    const sortedByX = visible.slice().sort((a, b) => a.ax - b.ax);
    const split = Math.ceil(sortedByX.length / 2);
    sortedByX.forEach((item, idx) => {
      if (idx < split) left.push(item);
      else right.push(item);
    });

    const minY = 74;
    const maxY = Math.max(minY + 40, h - 104);
    const minGap = w < 520 ? 30 : 36;

    const layoutColumn = (items, side) => {
      items.sort((a, b) => a.ay - b.ay);
      // Center vertically around natural anchors while enforcing strict non-overlap spacing
      const ys = items.map(it => THREE.MathUtils.clamp(it.ay, minY, maxY));
      for (let i = 1; i < ys.length; i++) {
        if (ys[i] - ys[i - 1] < minGap) ys[i] = ys[i - 1] + minGap;
      }
      if (ys.length && ys[ys.length - 1] > maxY) {
        const overflow = ys[ys.length - 1] - maxY;
        for (let i = 0; i < ys.length; i++) ys[i] -= overflow;
        for (let i = ys.length - 2; i >= 0; i--) {
          if (ys[i + 1] - ys[i] < minGap) ys[i] = ys[i + 1] - minGap;
        }
        for (let i = 0; i < ys.length; i++) ys[i] = THREE.MathUtils.clamp(ys[i], minY, maxY);
      }

      const railX = side === "left" ? leftRail : rightRail;
      items.forEach((it, i) => {
        const ly = ys[i];
        it.el.style.display = "inline-flex";
        it.el.classList.toggle("is-left", side === "left");
        it.el.classList.toggle("is-right", side === "right");
        it.el.style.transform = side === "left"
          ? `translate(-100%, -50%) translate(${railX.toFixed(1)}px, ${ly.toFixed(1)}px)`
          : `translate(0%, -50%) translate(${railX.toFixed(1)}px, ${ly.toFixed(1)}px)`;

        const elbowX = side === "left"
          ? Math.min(it.ax - 10, railX + 18)
          : Math.max(it.ax + 10, railX - 18);
        const line = this._calloutPaths.get(it.key);
        if (line) {
          line.setAttribute(
            "points",
            `${it.ax.toFixed(1)},${it.ay.toFixed(1)} ${elbowX.toFixed(1)},${ly.toFixed(1)} ${railX.toFixed(1)},${ly.toFixed(1)}`,
          );
        }
        const dot = this._calloutDots.get(it.key);
        if (dot) {
          dot.style.display = "";
          dot.setAttribute("cx", it.ax.toFixed(1));
          dot.setAttribute("cy", it.ay.toFixed(1));
        }
      });
    };

    layoutColumn(left, "left");
    layoutColumn(right, "right");
  }

  setBoneCunOverlay(result, visible = true) {
    if (!this.boneCunGroup) {
      this.boneCunGroup = new THREE.Group();
      this.boneCunGroup.name = "BoneCunOverlay";
      this.scene.add(this.boneCunGroup);
    }
    while (this.boneCunGroup.children.length) {
      const child = this.boneCunGroup.children.pop();
      child.geometry?.dispose?.();
      child.material?.dispose?.();
    }
    if (!visible || !result?.points?.length) {
      this.boneCunGroup.visible = false;
      return;
    }
    this.boneCunGroup.visible = true;
    const snappedMat = new THREE.MeshBasicMaterial({ color: 0xf4c76b, depthTest: false, depthWrite: false });
    const fallbackMat = new THREE.MeshBasicMaterial({ color: 0x58d4b7, depthTest: false, depthWrite: false });
    const landmarkMat = new THREE.MeshBasicMaterial({ color: 0xa4e2d8, transparent: true, opacity: 0.72, depthTest: false, depthWrite: false });
    const vecMat = new THREE.LineBasicMaterial({ color: 0xf4c76b, transparent: true, opacity: 0.52, depthTest: false, depthWrite: false });
    const ptGeo = new THREE.SphereGeometry(0.011, 14, 10);
    const lmGeo = new THREE.RingGeometry(0.012, 0.016, 18);

    const linePts = [];
    for (const pt of result.points) {
      const sphere = new THREE.Mesh(ptGeo, pt.surfaceSnapped ? snappedMat : fallbackMat);
      sphere.position.copy(pt.pos);
      sphere.renderOrder = 25;
      sphere.userData = { boneCunId: pt.id, boneCunName: pt.name };
      this.boneCunGroup.add(sphere);
      if (pt.meridianPt && pt.pos.distanceToSquared(pt.meridianPt) > 1e-6) {
        linePts.push(pt.meridianPt.clone(), pt.pos.clone());
      }
    }
    if (linePts.length) {
      const segGeo = new THREE.BufferGeometry().setFromPoints(linePts);
      const segs = new THREE.LineSegments(segGeo, vecMat);
      segs.renderOrder = 24;
      this.boneCunGroup.add(segs);
    }
    if (Array.isArray(result.landmarks)) {
      for (const lm of result.landmarks) {
        if (!lm?.pos) continue;
        const ring = new THREE.Mesh(lmGeo, landmarkMat);
        ring.position.copy(lm.pos);
        ring.renderOrder = 23;
        this.boneCunGroup.add(ring);
      }
    }
  }

  _animate() {
    requestAnimationFrame(() => this._animate());
    const dt = Math.min(this.clock.getDelta(), 0.05);
    if (document.hidden) return;
    this.elapsed += dt;

    if (this._cameraTween) {
      const k = 1 - Math.exp(-dt * 7.5);
      const {pos, target} = this._cameraTween;
      const offset = this._orbitOffset;
      const from = this._orbitFrom.setFromVector3(offset.subVectors(this.camera.position, this.controls.target));
      const to = this._orbitTo.setFromVector3(offset.subVectors(pos, target));
      to.radius = THREE.MathUtils.clamp(to.radius, this.controls.minDistance, this.controls.maxDistance);
      to.phi = THREE.MathUtils.clamp(to.phi, this.controls.minPolarAngle, this.controls.maxPolarAngle);
      // 取绕身体的短弧。直线过渡到背面会被 OrbitControls 的最小距离挡住。
      const angle = Math.atan2(Math.sin(to.theta-from.theta), Math.cos(to.theta-from.theta));
      from.theta += k * angle;
      from.phi = THREE.MathUtils.lerp(from.phi, to.phi, k);
      from.radius = THREE.MathUtils.lerp(from.radius, to.radius, k);
      this.controls.target.lerp(target, k);
      if (Math.abs(angle)<0.006 && Math.abs(to.phi-from.phi)<0.006 &&
          Math.abs(to.radius-from.radius)<0.006 && this.controls.target.distanceTo(target)<0.006) {
        from.copy(to);
        this.controls.target.copy(target);
        this._cameraTween = null;
      }
      this.camera.position.copy(this.controls.target).add(offset.setFromSpherical(from));
    }
    this.controls.update();

    if (this.skinMaterial) {
      this.skinMaterial.uniforms.uTime.value = this.elapsed;
      this.skinMaterial.uniforms.uModelHeight.value = this.modelHeight;
    }
    if (this.scanEnabled && this.scanPlaneGroup) {
      if (this.scanAuto) {
        this.scanNormY += this._scanDir * dt * 0.14;
        if (this.scanNormY >= 0.90) { this.scanNormY = 0.90; this._scanDir = -1; }
        else if (this.scanNormY <= 0.14) { this.scanNormY = 0.14; this._scanDir = 1; }
      }
      const worldY = this.modelHeight * this.scanNormY;
      this.scanPlaneGroup.position.y = worldY;
      this.scanPlaneGroup.rotation.y = this.elapsed * 0.45;
      if (this.skinMaterial) {
        this.skinMaterial.uniforms.uScanY.value = worldY;
        this.skinMaterial.uniforms.uScanActive.value = 1;
      }
      if (!this._lastScanEmit || this.elapsed - this._lastScanEmit > 0.12) {
        this._lastScanEmit = this.elapsed;
        this.container?.dispatchEvent(new CustomEvent("tcm:scan-telemetry", { detail: this.getScanTelemetry() }));
      }
    }
    if (this.meridians && (this.layers.meridians || this.layers.vessels)) {
      this.meridians.update(this.state, this.affectedMeridians, this.dayNight);
      this.meridians.tick(this.elapsed, dt);
    }
    if (this.layers.taiji && this.taiji) this.taiji.update(this.state, dt, this.elapsed);
    if (this.layers.taiji && this.dantians) this.dantians.update(this.state, dt, this.elapsed);
    if (this.layers.clock && this.clockRing) {
      const entry = this.clockRing.update(this.state, dt);
      if (entry && entry.shichen !== this._lastClockKey) {
        this._lastClockKey = entry.shichen;
        const clockEl = document.getElementById("clock-text");
        if (clockEl) clockEl.textContent = `子午流注 · ${entry.shichen}（${entry.name}当令）`;
      }
    }
    if (this.layers.meridians && this.stasis && this.meridians) this.stasis.update(this.state, dt, this.meridians);

    this.meridianInspector?.tick(this.elapsed);
    this.onFrame?.(dt);
    this.renderer.render(this.scene, this.camera);
    this._updateLabels();
  }
}
