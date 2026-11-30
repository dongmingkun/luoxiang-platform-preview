import * as THREE from "three";
import { bodyCurve } from "./body-paths.js";
import { settleViewMotion } from "./view-navigation.js";

const TONES = { day: 0xffc66d, night: 0x7fd8ff, rise: 0xffc470, fall: 0x76ebd0 };
const UP = new THREE.Vector3(0, 1, 0);
const ROUTE_RADIUS = 0.0056;

export class LessonRoutes {
  constructor(scene, reducedMotion) {
    this.scene = scene;
    this.reducedMotion = reducedMotion;
    this.group = new THREE.Group();
    this.group.name = "Lesson routes";
    scene.scene.add(this.group);
    this.routes = [];
    this.elapsed = 0;
  }

  clear() {
    for (const mesh of [...this.group.children]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.removeFromParent();
    }
    this.routes = [];
    this.elapsed = 0;
  }

  setSurfacePaths(entries, tone) {
    this.clear();
    for (const entry of entries) this.addCurve(entry.curve,tone ?? (entry.isYin ? 0x40e5d5 : 0xffae51),100);
    this.update(0,false);
  }

  setStep(step) {
    if (step.meridian || step.route==="day") {
      const id=step.meridian || "BL";
      this.setSurfacePaths(this.scene.meridians.meridians.filter(m=>m.referenceId===id),step.route==="day" ? TONES.day : undefined);
      return;
    }
    this.clear();
    const color = TONES[step.tone || step.phase];
    for (const points of this.pointsFor(step)) {
      if (points.length < 2) continue;
      // At the medial foot use transverse slices to keep the trace on its own foot.
      const footRange = step.from === "foot" ? this.scene.modelHeight * 0.10 : 0;
      const curve = bodyCurve(points, this.scene.bodySurface, 0.013, footRange);
      // pointsFor appends hip, waist and kidney after the final channel guide.
      // Only the sourced channel portion is solid. Internal links are diagrammatic.
      const boundary = step.from === "foot" ? points.at(-4).y : -Infinity;
      this.addCurve(curve,color,Number.isFinite(boundary) ? boundary : Math.sign(boundary)*100);
    }
    this.update(0, false);
  }

  addCurve(curve, color, cutoff) {
    const material = new THREE.ShaderMaterial({
      uniforms: {
        tint:{value:new THREE.Color(color)}, cutoff:{value:cutoff},
        arcLength:{value:curve.getLength()}, cursor:{value:0}, radiusOffset:{value:0},
      },
      vertexShader:`uniform float radiusOffset; varying float along, elevation; varying vec3 N, eye;
        void main(){
          along=uv.x; elevation=position.y; N=normalMatrix*normal;
          vec4 mv=modelViewMatrix*vec4(position+normal*radiusOffset,1.0);
          eye=-mv.xyz; gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader:`uniform vec3 tint; uniform float cutoff, arcLength, cursor;
        varying float along, elevation; varying vec3 N, eye;
        void main(){
          if(elevation>cutoff && fract(along*arcLength/0.035)>0.60) discard;
          float facing=clamp(dot(normalize(N),normalize(eye)),0.0,1.0);
          float light=max(0.0,dot(normalize(N),normalize(vec3(-0.35,0.55,0.75))));
          float trail=smoothstep(-0.095,0.0,along-cursor)*(1.0-smoothstep(0.0,0.014,along-cursor));
          vec3 base=tint*(0.46+0.36*facing+0.30*light);
          gl_FragColor=vec4(mix(base,vec3(0.94,1.0,0.89),trail*(0.52+0.46*facing)),0.96);
          #include <colorspace_fragment>
        }`,
      transparent:true, depthWrite:false, depthTest:false,
    });
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, Math.max(96,Math.ceil(curve.getLength()*185)), ROUTE_RADIUS, 12),material,
    );
    const arrow = new THREE.Mesh(
      new THREE.ConeGeometry(0.013,0.034,12),
      new THREE.MeshBasicMaterial({color,transparent:true,depthWrite:false,depthTest:false}),
    );
    const end = new THREE.Mesh(
      new THREE.SphereGeometry(0.0075,12,8),
      new THREE.MeshBasicMaterial({color,transparent:true,depthWrite:false,depthTest:false}),
    );
    curve.getPointAt(1,end.position);
    tube.renderOrder=15;
    arrow.renderOrder=end.renderOrder=16;
    this.group.add(tube,arrow,end);
    this.routes.push({curve,tube,arrow,material});
  }

  pointsFor(step) {
    const paths = this.scene.data?.meridians || [];
    const end = this.scene.organs.get(step.to)?.center;
    if (step.from === "foot" && end) {
      const kidneys = paths.filter(path => path.baseId === "KI" && path.points.length > 1);
      const path = kidneys.find(path => Math.sign(path.points[0].x) === Math.sign(end.x)) || kidneys[0];
      if (!path) return [];
      const guides = path.points.map(({ x, y, z }) => new THREE.Vector3(x, y, z));
      if (guides[0].y > guides.at(-1).y) guides.reverse();
      const join = guides.findIndex(point => point.y >= end.y * 0.66);
      if (join < 1) return [];
      const thigh = guides[join];
      const side = Math.sign(thigh.x);
      const hip = new THREE.Vector3(side * Math.max(Math.abs(end.x), 0.048), end.y * 0.79, -0.015);
      const waist = hip.clone().lerp(end, 0.54);
      return [[...guides.slice(0, join + 1), hip, waist, end.clone()]];
    }
    const start = this.scene.organs.get(step.from)?.center;
    if (!start) return [];
    if (step.to === "below") {
      return [[start.clone(), start.clone().add(new THREE.Vector3(0.01, -0.18, 0.04))]];
    }
    if (!end) return [];
    const bend = start.clone().lerp(end, 0.5);
    bend.z -= 0.026;
    return [[start.clone(), bend, end.clone()]];
  }

  frameStep(step) {
    if (!this.routes.length) return;
    const scene=this.scene, box=new THREE.Box3();
    for (const route of this.routes) box.expandByObject(route.tube);
    for (const key of [step.from,step.to]) {
      const organ=scene.organs.get(key);
      if (organ) box.expandByObject(organ.mesh);
    }
    const target=box.getCenter(new THREE.Vector3()), size=box.getSize(new THREE.Vector3());
    const span=Math.max(size.y,size.x/scene.camera.aspect,scene.modelHeight*.23);
    const distance=.62*span/Math.tan(THREE.MathUtils.degToRad(scene.camera.fov/2))+size.z*.5;
    const back=step.route==="day" || ["BL","SI","TE","DU"].includes(step.meridian);
    const direction=new THREE.Vector3(back?-.2:.14,.02,back?-1:1).normalize();
    scene.setAutoRotate(false);settleViewMotion(scene.controls);scene._cameraTween=null;
    scene.controls.target.copy(target);
    scene.camera.position.copy(target).addScaledVector(direction,distance);
    scene.controls.update();
  }

  update(dt, playing) {
    const still = this.reducedMotion.matches;
    const {speed,width} = this.scene.flowDisplay;
    if (playing && !still) this.elapsed += dt*speed;
    const cycle = (this.elapsed % 3.6) / 3.6;
    const t = still ? 0.68 : 0.025 + cycle * 0.95;
    for (const { curve, arrow, material } of this.routes) {
      material.uniforms.cursor.value=t;
      material.uniforms.radiusOffset.value=ROUTE_RADIUS*(width-1);
      arrow.scale.setScalar(Math.sqrt(width));
      curve.getPointAt(t, arrow.position);
      arrow.quaternion.setFromUnitVectors(UP, curve.getTangentAt(t));
      arrow.material.opacity = still ? 1 : Math.min(1, cycle * 9, (1 - cycle) * 9);
    }
  }
}
