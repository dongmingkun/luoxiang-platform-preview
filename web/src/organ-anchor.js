import * as THREE from "three";

// Pick an actual mesh vertex near the centre of the structure. For a bilateral
// mesh spanning the body's midline, select one half before computing the centre.
// Store the local point so structure separation and camera changes use the same landmark.
export function organAnchor(mesh, key, midline) {
  const positions = mesh.geometry.attributes.position;
  const bounds = new THREE.Box3().setFromObject(mesh);
  const bilateral = (key === "Kidneys" || key === "Lungs") && bounds.min.x < midline && bounds.max.x > midline;
  const half = new THREE.Box3(), v = new THREE.Vector3();
  if (bilateral) {
    for (let i=0; i<positions.count; i++) {
      v.fromBufferAttribute(positions,i).applyMatrix4(mesh.matrixWorld);
      if (v.x < midline) half.expandByPoint(v);
    }
  }
  const centre = (half.isEmpty() ? bounds : half).getCenter(new THREE.Vector3());
  let best = 0, nearest = Infinity;
  for (let i=0; i<positions.count; i++) {
    v.fromBufferAttribute(positions,i).applyMatrix4(mesh.matrixWorld);
    if (bilateral && v.x >= midline) continue;
    const distance = v.distanceToSquared(centre);
    if (distance < nearest) { nearest = distance; best = i; }
  }
  return new THREE.Vector3().fromBufferAttribute(positions,best);
}
