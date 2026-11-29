import * as THREE from "three";

const CELL = 0.045;
const SHELL_GAP = 0.006;
const cell = value => Math.floor(value / CELL);
const key = (x, y, z) => `${x}/${y}/${z}`;

// Nearest triangles in a small neighborhood, in the delivered mesh's world space.
export function createBodySurface(mesh) {
  if (!mesh?.geometry?.attributes.position) return null;
  mesh.updateWorldMatrix(true, false);
  const { index, attributes: { position } } = mesh.geometry;
  const vertices = Array.from({ length: position.count }, (_, i) =>
    new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld));
  const grid = new Map();
  const bounds = new THREE.Box3();
  const model = new THREE.Box3().setFromPoints(vertices);
  for (let i = 0; i < (index?.count ?? position.count); i += 3) {
    const triangle = new THREE.Triangle(...[0, 1, 2].map(offset => vertices[index ? index.getX(i + offset) : i + offset]));
    bounds.setFromPoints([triangle.a, triangle.b, triangle.c]);
    for (let x = cell(bounds.min.x); x <= cell(bounds.max.x); x++) {
      for (let y = cell(bounds.min.y); y <= cell(bounds.max.y); y++) {
        for (let z = cell(bounds.min.z); z <= cell(bounds.max.z); z++) {
          const id = key(x, y, z);
          if (!grid.has(id)) grid.set(id, []);
          grid.get(id).push(triangle);
        }
      }
    }
  }
  const nearest = new THREE.Vector3();
  const scratch = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const offset = new THREE.Vector3();
  const origin = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const ray = new THREE.Ray();
  const intersected = new Set();

  // The supplied skin includes an inner and outer shell. Coalesce their near-coincident
  // crossings before pairing entry and exit boundaries along this cross-section.
  function section(point, axis, inset) {
    const first = cell(model.min[axis]);
    const last = cell(model.max[axis]);
    origin.copy(point);
    origin[axis] = (first - 1) * CELL;
    direction.set(0, 0, 0);
    direction[axis] = 1;
    ray.set(origin, direction);
    intersected.clear();
    const heights = [];
    for (let cellIndex = first; cellIndex <= last; cellIndex++) {
      const x = axis === "x" ? cellIndex : cell(point.x);
      const z = axis === "z" ? cellIndex : cell(point.z);
      for (const triangle of grid.get(key(x, cell(point.y), z)) || []) {
        if (intersected.has(triangle)) continue;
        intersected.add(triangle);
        if (ray.intersectTriangle(triangle.a, triangle.b, triangle.c, false, scratch)) heights.push(scratch[axis]);
      }
    }
    heights.sort((a, b) => a - b);
    const walls = [];
    for (const value of heights) {
      const wall = walls.at(-1);
      if (wall && value - wall[1] <= SHELL_GAP) wall[1] = value;
      else walls.push([value, value]);
    }
    if (walls.length % 2) return Infinity;
    let shift = Infinity;
    for (let i = 0; i < walls.length; i += 2) {
      const low = walls[i][1], high = walls[i + 1][0];
      const margin = Math.min(inset, (high - low) / 2);
      const delta = THREE.MathUtils.clamp(point[axis], low + margin, high - margin) - point[axis];
      if (Math.abs(delta) < Math.abs(shift)) shift = delta;
    }
    return shift;
  }

  return {
    // Walk only grid cells between the eye and this marker. This also catches
    // an arm in front of the torso when both surfaces face the camera.
    occludes(eye, point) {
      direction.subVectors(point, eye).normalize();
      ray.set(eye, direction);
      const limit = eye.distanceTo(point) - 0.002;
      if (!ray.intersectBox(model, origin)) return false;
      let distance = eye.distanceTo(origin);
      const axes = ["x", "y", "z"];
      const cells = axes.map(a => cell(origin[a] + direction[a] * 1e-6));
      const step = axes.map(a => Math.sign(direction[a]));
      const increments = axes.map(a => CELL / Math.abs(direction[a]));
      const next = axes.map((a, i) => step[i]
        ? ((cells[i] + (step[i] > 0 ? 1 : 0)) * CELL - eye[a]) / direction[a] : Infinity);
      intersected.clear();
      while (distance < limit) {
        for (const triangle of grid.get(key(...cells)) || []) {
          if (intersected.has(triangle)) continue;
          intersected.add(triangle);
          if (ray.intersectTriangle(triangle.a, triangle.b, triangle.c, false, scratch) &&
              scratch.distanceToSquared(eye) < limit * limit) return true;
        }
        const axis = next.indexOf(Math.min(...next));
        distance = next[axis];
        cells[axis] += step[axis];
        next[axis] += increments[axis];
      }
      return false;
    },
    confine(point, inset = 0.009, preferTransverse = false) {
      const dx = section(point, "x", inset);
      if (!dx) return point;
      if (preferTransverse && Math.abs(dx) <= 0.06) {
        point.x += dx;
        return point;
      }
      const dz = section(point, "z", inset);
      const axis = Math.abs(dx) < Math.abs(dz) ? "x" : "z";
      const shift = axis === "x" ? dx : dz;
      if (Math.abs(shift) <= 0.085) {
        point[axis] += shift;
        return point;
      }

      let distance = Infinity;
      let face = null;
      const cx = cell(point.x), cy = cell(point.y), cz = cell(point.z);
      for (let x = cx - 1; x <= cx + 1; x++) {
        for (let y = cy - 1; y <= cy + 1; y++) {
          for (let z = cz - 1; z <= cz + 1; z++) {
            for (const triangle of grid.get(key(x, y, z)) || []) {
              triangle.closestPointToPoint(point, scratch);
              const d = point.distanceToSquared(scratch);
              if (d < distance) {
                distance = d;
                nearest.copy(scratch);
                face = triangle;
              }
            }
          }
        }
      }
      if (face) {
        face.getNormal(normal);
        if (offset.subVectors(point, nearest).dot(normal) > -inset) {
          point.copy(nearest).addScaledVector(normal, -inset);
          const correction = section(point, "x", inset);
          if (Math.abs(correction) <= 0.085) point.x += correction;
        }
      }
      return point;
    },
  };
}

// Resample after interpolation so the display tube and its particles share the same constrained path.
export function bodyCurve(points, surface, inset = 0.009, transverseBelow = 0) {
  const spline = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(p.x, p.y, p.z)));
  if (!surface) return spline;
  const count = THREE.MathUtils.clamp(Math.ceil(spline.getLength() / 0.007), 32, 420);
  const confine = point => surface.confine(point, inset, point.y < transverseBelow);
  let samples = spline.getSpacedPoints(count).map(confine);
  // Smooth small surface-projection jumps, then constrain again before rendering.
  for (let pass = 0; pass < 2; pass++) {
    samples = samples.map((point, i) => {
      if (i === 0 || i === count) return point;
      const blended = point.clone().multiplyScalar(0.5).addScaledVector(samples[i - 1], 0.25)
        .addScaledVector(samples[i + 1], 0.25);
      return confine(blended);
    });
  }
  class SampledCurve extends THREE.Curve {
    constructor() {
      super();
      this.arcLengthDivisions = count;
    }
    getPoint(t, target = new THREE.Vector3()) {
      const position = THREE.MathUtils.clamp(t, 0, 1) * count;
      const first = Math.min(count - 1, Math.floor(position));
      return target.copy(samples[first]).lerp(samples[first + 1], position - first);
    }
  }
  return new SampledCurve();
}
