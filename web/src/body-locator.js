import * as THREE from "three";

// Build the overview from the loaded skin. The front projection stays fixed
// while the main camera can orbit around a wrist, ankle or back landmark.
export function makeBodyLocator(surface, img, dot) {
  const skin = surface.skin,
    positions = skin.geometry.attributes.position,
    normals = skin.geometry.attributes.normal;
  const box = new THREE.Box3().setFromObject(skin);
  const w = 82,
    h = 146,
    scale = (h - 8) / (box.max.y - box.min.y),
    cx = (box.min.x + box.max.x) / 2;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  const xyz = new THREE.Vector3(),
    n = new THREE.Vector3();
  const points = [];
  for (let i = 0; i < positions.count; i++) {
    xyz.fromBufferAttribute(positions, i).applyMatrix4(skin.matrixWorld);
    n.fromBufferAttribute(normals, i).transformDirection(skin.matrixWorld);
    if (n.z < -0.1) continue;
    points.push([
      w / 2 + (xyz.x - cx) * scale,
      4 + (box.max.y - xyz.y) * scale,
      xyz.z,
      Math.round(82 + 75 * Math.max(0, n.z)),
    ]);
  }
  points.sort((a, b) => a[2] - b[2]);
  for (const [x, y, , v] of points) {
    ctx.fillStyle = "rgb(" + Math.round(v * 0.65) + "," + v + "," + Math.round(v * 0.9) + ")";
    ctx.fillRect(x - 1, y - 1, 2, 2);
  }
  img.src = canvas.toDataURL();
  return (point) => {
    dot.style.left = ((w / 2 + (point.x - cx) * scale) * 100) / w + "%";
    dot.style.top = ((4 + (box.max.y - point.y) * scale) * 100) / h + "%";
  };
}
