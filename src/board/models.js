import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const turned = (profile) =>
  new T.LatheGeometry(
    profile.map(([r, y]) => new T.Vector2(r, y)),
    32
  );
const foot = [
  [0.001, 0],
  [0.28, 0],
  [0.302, 0.025],
  [0.307, 0.059],
  [0.293, 0.082],
  [0.26, 0.095],
  [0.277, 0.114],
  [0.271, 0.143],
  [0.238, 0.16],
  [0.226, 0.18]
];
const collar = (h) => [
  [0.139, h],
  [0.181, h + 0.013],
  [0.186, h + 0.039],
  [0.169, h + 0.055],
  [0.146, h + 0.061]
];
function sphere(x, y, z, rx, ry = rx, rz = rx) {
  return new T.SphereGeometry(1, 24, 16).scale(rx, ry, rz).translate(x, y, z);
}
function block(x, y, z, w, h, d, angle = 0) {
  return new T.BoxGeometry(w, h, d).rotateY(angle).translate(x, y, z);
}
function core(profile) {
  return turned([...foot, ...profile]);
}
function tint(g, value = 1) {
  const attr = new Float32Array(g.attributes.position.count * 3);
  attr.fill(value);
  g.setAttribute('color', new T.BufferAttribute(attr, 3));
  return g;
}
function join(parts) {
  for (const g of parts) if (!g.attributes.color) tint(g);
  const expanded = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  const g = mergeGeometries(expanded, false);
  for (const p of new Set([...parts, ...expanded])) p.dispose();
  return g;
}
function horse() {
  const profile = new T.Shape();
  profile.moveTo(-0.23, 0.32);
  profile.bezierCurveTo(-0.18, 0.47, -0.2, 0.63, -0.165, 0.78);
  profile.bezierCurveTo(-0.147, 0.89, -0.084, 1.006, -0.018, 1.018);
  profile.lineTo(0.025, 0.997);
  profile.lineTo(0.084, 1.061);
  profile.lineTo(0.1, 0.966);
  profile.bezierCurveTo(0.17, 0.921, 0.173, 0.865, 0.214, 0.829);
  profile.lineTo(0.338, 0.729);
  profile.quadraticCurveTo(0.347, 0.689, 0.311, 0.662);
  profile.quadraticCurveTo(0.298, 0.634, 0.267, 0.64);
  profile.lineTo(0.138, 0.708);
  profile.lineTo(0.059, 0.723);
  profile.quadraticCurveTo(0.031, 0.665, 0.07, 0.595);
  profile.bezierCurveTo(0.127, 0.528, 0.18, 0.474, 0.21, 0.324);
  profile.closePath();
  const body = new T.ExtrudeGeometry(profile, {
    depth: 0.17,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: 0.025,
    bevelThickness: 0.023,
    curveSegments: 10
  }).translate(0, 0, -0.085);
  return [
    core([
      [0.178, 0.194],
      [0.168, 0.24],
      [0.217, 0.262],
      [0.229, 0.292],
      [0.218, 0.319],
      [0.19, 0.335],
      [0, 0.335]
    ]),
    body,
    tint(sphere(0.121, 0.872, 0.119, 0.025, 0.02, 0.015), 0.29),
    tint(sphere(0.121, 0.872, -0.119, 0.025, 0.02, 0.015), 0.29),
    tint(sphere(0.287, 0.715, 0.109, 0.016, 0.012, 0.01), 0.45),
    tint(sphere(0.287, 0.715, -0.109, 0.016, 0.012, 0.01), 0.45)
  ];
}
export function chessmen() {
  const pawn = [
    core([
      [0.177, 0.198],
      [0.132, 0.23],
      [0.11, 0.293],
      [0.098, 0.346],
      ...collar(0.382),
      [0.106, 0.459],
      [0.065, 0.49],
      [0, 0.49]
    ]),
    sphere(0, 0.561, 0, 0.154, 0.152)
  ];
  const knight = horse();
  const bishop = [
    core([
      [0.172, 0.203],
      [0.12, 0.296],
      [0.099, 0.399],
      [0.131, 0.488],
      ...collar(0.505),
      [0.12, 0.576],
      [0.099, 0.601],
      [0, 0.601]
    ])
  ];
  // Cut an actual diagonal slit into a lathed mitre so the highlight follows the recess.
  const mitre = turned([
    [0, 0.584],
    [0.082, 0.589],
    [0.135, 0.635],
    [0.157, 0.705],
    [0.153, 0.759],
    [0.128, 0.821],
    [0.078, 0.881],
    [0.025, 0.917],
    [0, 0.92]
  ]);
  const pos = mitre.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i);
    if (z > 0) {
      const d = Math.abs(x - (y - 0.78) * 0.78);
      const depression = Math.max(0, 1 - d / 0.056) * Math.max(0, Math.min(1, (y - 0.68) * 13));
      pos.setZ(i, z - 0.082 * depression);
    }
  }
  mitre.computeVertexNormals();
  tint(mitre);
  const colors = mitre.attributes.color;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i);
    if (z > 0 && y > 0.725 && Math.abs(x - (y - 0.78) * 0.78) < 0.027) {
      colors.setXYZ(i, 0.32, 0.32, 0.32);
    }
  }
  bishop.push(mitre, sphere(0, 0.933, 0, 0.046));
  const rook = [
    core([
      [0.194, 0.205],
      [0.171, 0.264],
      [0.142, 0.526],
      [0.163, 0.557],
      [0.207, 0.58],
      [0.214, 0.62],
      [0.207, 0.646],
      [0, 0.646]
    ])
  ];
  for (let i = 0; i < 6; i++) {
    const t = (i * Math.PI) / 3;
    rook.push(block(0.157 * Math.sin(t), 0.692, 0.157 * Math.cos(t), 0.108, 0.115, 0.083, t));
  }
  const royal = [
    [0.17, 0.206],
    [0.14, 0.249],
    [0.106, 0.399],
    [0.1, 0.497],
    [0.121, 0.558],
    ...collar(0.606)
  ];
  const queen = [
    core([
      ...royal,
      [0.118, 0.688],
      [0.133, 0.735],
      [0.181, 0.8],
      [0.19, 0.831],
      [0.164, 0.854],
      [0.087, 0.87],
      [0, 0.89]
    ]),
    sphere(0, 0.902, 0, 0.089, 0.092),
    sphere(0, 1.005, 0, 0.041)
  ];
  for (let i = 0; i < 8; i++) {
    const t = (i * Math.PI) / 4;
    queen.push(sphere(0.161 * Math.sin(t), 0.866, 0.161 * Math.cos(t), 0.031, 0.042));
  }
  const king = [
    core([
      ...royal,
      [0.127, 0.684],
      [0.122, 0.734],
      [0.151, 0.774],
      [0.166, 0.808],
      [0.158, 0.838],
      [0.136, 0.859],
      [0.08, 0.871],
      [0.068, 0.895],
      [0, 0.901]
    ]),
    sphere(0, 0.904, 0, 0.085, 0.068),
    block(0, 1.06, 0, 0.063, 0.29, 0.066),
    block(0, 1.103, 0, 0.223, 0.062, 0.067)
  ];
  return { p: join(pawn), n: join(knight), b: join(bishop), r: join(rook), q: join(queen), k: join(king) };
}
