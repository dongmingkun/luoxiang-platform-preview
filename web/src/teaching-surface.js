import * as THREE from "three";
import { validReference } from "./teaching-record.js";

// A reference is a triangle plus barycentric weights in the fingerprinted skin mesh.
// This preserves a teacher's exact point when the model is rotated or the lesson reopened.
export class TeachingSurface {
  constructor(scene) {
    this.scene = scene;
    this.skin = scene.skin;
    this.positions = this.skin.geometry.attributes.position;
    this.indices = this.skin.geometry.index;
    this.count = (this.indices?.count ?? this.positions.count) / 3;
    const skinBox = new THREE.Box3().setFromObject(this.skin);
    this.height = skinBox.getSize(new THREE.Vector3()).y;
    this.center = skinBox.getCenter(new THREE.Vector3());
    // Isolate the bones near the teaching point, even when the skeleton is a single mesh.
    const material=scene.skeleton?.material;
    this.boneWindow={center:{value:new THREE.Vector3()},radius:{value:0}};
    if (material) {
      const {center,radius}=this.boneWindow;
      material.onBeforeCompile=shader=>{
        shader.uniforms.uBoneCenter=center;
        shader.uniforms.uBoneRadius=radius;
        shader.vertexShader="varying vec3 vBoneWorld;\n"+shader.vertexShader.replace(
          "#include <begin_vertex>","#include <begin_vertex>\nvBoneWorld=(modelMatrix*vec4(transformed,1.0)).xyz;",
        );
        shader.fragmentShader="varying vec3 vBoneWorld; uniform vec3 uBoneCenter; uniform float uBoneRadius;\n"+
          shader.fragmentShader.replace("#include <color_fragment>",`#include <color_fragment>
            if(uBoneRadius>0.0){
              float span=length((vBoneWorld-uBoneCenter)*vec3(1.5,0.62,1.15));
              float fade=smoothstep(0.74,1.28,span/uBoneRadius);
              if(fade>0.99) discard;
              diffuseColor.a*=1.0-fade;
            }`);
      };
      material.needsUpdate=true;
    }
    this.triangle = new THREE.Triangle();
    this.ray = new THREE.Raycaster();
    this.pins = new THREE.Group();
    scene.scene.add(this.pins);
    this.materials = [0xffcf6d, 0x73e2f3].map(color =>
      new THREE.MeshBasicMaterial({ color, depthTest: false, depthWrite: false }));
    this.pinGeometry = new THREE.SphereGeometry(this.height * 0.0058, 16, 12);
    this.haloGeometry = new THREE.RingGeometry(this.height * 0.009, this.height * 0.011, 48);
    this.markers = this.materials.map(material => {
      const marker = new THREE.Mesh(this.pinGeometry, material);
      const ring = new THREE.Mesh(this.haloGeometry, material);
      marker.renderOrder = ring.renderOrder = 30;
      marker.add(ring);
      marker.visible = false;
      this.pins.add(marker);
      return marker;
    });
    const lineMaterial = new THREE.LineDashedMaterial({ color: 0xf2edce, dashSize: .019, gapSize:.012, depthTest:false, depthWrite:false });
    this.line = new THREE.Line(new THREE.BufferGeometry(), lineMaterial);
    this.line.renderOrder = 28;
    this.line.visible = false;
    this.pins.add(this.line);
    this.depthLineMat = new THREE.LineBasicMaterial({ color: 0xe05252, depthTest: false, depthWrite: false, transparent: true, opacity: 0.95 });
    this.depthLine = new THREE.Line(new THREE.BufferGeometry(), this.depthLineMat);
    this.depthLine.renderOrder = 32;
    this.depthLine.visible = false;
    this.pins.add(this.depthLine);
    this.depthHitMat = new THREE.MeshBasicMaterial({ color: 0xe05252, depthTest: false, depthWrite: false });
    this.depthHitGeo = new THREE.SphereGeometry(this.height * 0.0052, 16, 12);
    this.depthHitMarker = new THREE.Mesh(this.depthHitGeo, this.depthHitMat);
    this.depthHitMarker.renderOrder = 33;
    this.depthHitMarker.visible = false;
    this.pins.add(this.depthHitMarker);
  }

  face(index) {
    const t = this.triangle;
    [t.a,t.b,t.c].forEach((v, i) => {
      const at = index * 3 + i;
      v.fromBufferAttribute(this.positions, this.indices ? this.indices.getX(at) : at).applyMatrix4(this.skin.matrixWorld);
    });
    return t;
  }

  valid(ref) {
    return validReference(ref) && ref.face < this.count;
  }

  position(ref) {
    const t = this.face(ref.face);
    return new THREE.Vector3().addScaledVector(t.a, ref.weights[0])
      .addScaledVector(t.b, ref.weights[1]).addScaledVector(t.c, ref.weights[2]);
  }

  normal(ref) {
    const p = this.position(ref);
    const n = this.face(ref.face).getNormal(new THREE.Vector3()).normalize();
    const outwardHint = new THREE.Vector3(p.x - this.center.x, 0, p.z - this.center.z);
    if (outwardHint.lengthSq() > 1e-6 && n.dot(outwardHint) < 0) n.negate();
    return n;
  }

  showDepthProbe(origin, hitPoint, riskLevel = "warn") {
    const color = riskLevel === "danger" ? 0xe05252 : riskLevel === "warn" ? 0xd99b38 : 0x3eb489;
    this.depthLineMat.color.setHex(color);
    this.depthHitMat.color.setHex(color);
    this.depthLine.geometry.dispose();
    this.depthLine.geometry = new THREE.BufferGeometry().setFromPoints([origin.clone(), hitPoint.clone()]);
    this.depthLine.visible = true;
    this.depthHitMarker.position.copy(hitPoint);
    this.depthHitMarker.visible = true;
  }

  clearDepthProbe() {
    this.depthLine.visible = false;
    this.depthHitMarker.visible = false;
  }

  reference(face, point) {
    const bary = this.face(face).getBarycoord(point, new THREE.Vector3());
    if (!bary || bary.x < -0.00001 || bary.y < -0.00001 || bary.z < -0.00001) return null;
    bary.clampScalar(0, 1);
    return { face, weights: bary.divideScalar(bary.x+bary.y+bary.z).toArray() };
  }

  nearest(point) {
    let min = Infinity, best = -1;
    const p = new THREE.Vector3(), closest = new THREE.Vector3();
    for (let i = 0; i < this.count; i++) {
      const t = this.face(i);
      if (t.getArea() === 0) continue;
      t.closestPointToPoint(point, p);
      const d = p.distanceToSquared(point);
      if (d < min) { min = d; best = i; closest.copy(p); }
    }
    return best < 0 ? null : this.reference(best, closest);
  }

  pick(x, y) {
    const box = this.scene.renderer.domElement.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(2*(x-box.left)/box.width-1, 1-2*(y-box.top)/box.height), this.scene.camera);
    const hit = this.ray.intersectObject(this.skin, false)[0];
    return hit ? this.reference(hit.faceIndex, hit.point) : null;
  }

  setBoneFocus(point) {
    if(point) this.boneWindow.center.value.copy(point);
    this.boneWindow.radius.value=point ? this.height*.10 : 0;
  }

  show(ref, answer) {
    [ref, answer].forEach((value, i) => {
      this.markers[i].visible = Boolean(value);
      if (value) this.markers[i].position.copy(this.position(value));
    });
    this.line.visible = Boolean(ref && answer);
    if (this.line.visible) {
      this.line.geometry.dispose();
      this.line.geometry = new THREE.BufferGeometry().setFromPoints(this.markers.map(marker => marker.position));
      this.line.computeLineDistances();
    }
  }

  update() {
    for (const marker of this.markers) {
      if (marker.visible) marker.quaternion.copy(this.scene.camera.quaternion);
    }
  }

  dispose() {
    this.pins.removeFromParent();
    this.pinGeometry.dispose();
    this.haloGeometry.dispose();
    this.materials.forEach(material => material.dispose());
    this.line.geometry.dispose();
    this.line.material.dispose();
    this.depthLine.geometry.dispose();
    this.depthLineMat.dispose();
    this.depthHitGeo.dispose();
    this.depthHitMat.dispose();
  }
}
