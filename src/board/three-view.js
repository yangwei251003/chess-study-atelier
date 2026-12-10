import * as T from 'three';
import { chessmen } from './models.js';
import { FILES, center, clamp } from './motion.js';

function boardTexture(labels) {
  const c = document.createElement('canvas');
  c.width = c.height = 1192;
  const g = c.getContext('2d'),
    k = c.width / 8.5;
  let seed = 51;
  function random() {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const wood = g.createLinearGradient(0, 0, c.width, c.height);
  wood.addColorStop(0, '#9c7351');
  wood.addColorStop(0.48, '#684733');
  wood.addColorStop(1, '#885f42');
  g.fillStyle = wood;
  g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 900; i++) {
    const n = random() * 0.105;
    g.strokeStyle = 'rgba(53,27,13,' + n + ')';
    g.lineWidth = random() * 1.9;
    const y = random() * c.height;
    g.beginPath();
    g.moveTo(0, y);
    g.bezierCurveTo(380, y - 3, 772, y + 6, c.width, y + random() * 8);
    g.stroke();
  }
  g.strokeStyle = '#c79f67';
  g.lineWidth = 2;
  g.strokeRect(0.207 * k, 0.207 * k, c.width - 0.414 * k, c.height - 0.414 * k);
  for (let row = 0; row < 8; row++)
    for (let col = 0; col < 8; col++) {
      const dark = (row + col) % 2 === 1,
        px = (col + 0.25) * k,
        py = (row + 0.25) * k;
      const tile = g.createLinearGradient(px, py, px + k, py + k);
      tile.addColorStop(0, dark ? '#80947d' : '#e8e3ce');
      tile.addColorStop(1, dark ? '#778c76' : '#ddd8bf');
      g.fillStyle = tile;
      g.fillRect(px, py, k + 0.6, k + 0.6);
      for (let i = 0; i < 75; i++) {
        g.fillStyle = 'rgba(63,57,43,' + random() * 0.034 + ')';
        g.fillRect(px + random() * k, py + random() * k, random() * 12, 0.7);
      }
    }
  if (labels) {
    g.font = '500 ' + Math.round(k * 0.16) + 'px Georgia,serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#f3e5cb';
    for (let i = 0; i < 8; i++) {
      const s = (i + 0.75) * k;
      g.fillText(FILES[i], s, 8.368 * k);
      g.fillText(String(8 - i), 0.126 * k, s);
      g.save();
      g.translate(s, 0.126 * k);
      g.rotate(Math.PI);
      g.fillText(FILES[i], 0, 0);
      g.restore();
      g.save();
      g.translate(8.368 * k, s);
      g.rotate(Math.PI);
      g.fillText(String(8 - i), 0, 0);
      g.restore();
    }
  }
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function contactTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 48;
  const g = canvas.getContext('2d'),
    v = g.createRadialGradient(24, 24, 4, 24, 24, 23);
  v.addColorStop(0, 'rgba(35,27,18,.48)');
  v.addColorStop(0.52, 'rgba(37,30,19,.28)');
  v.addColorStop(1, 'rgba(38,31,22,0)');
  g.fillStyle = v;
  g.fillRect(0, 0, 48, 48);
  return new T.CanvasTexture(canvas);
}
const groundGeometry = (g) => g.rotateX(-Math.PI / 2);
export function threeView(canvas) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'low-power'
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.VSMShadowMap;
  renderer.outputColorSpace = T.SRGBColorSpace;
  const scene = new T.Scene(),
    cam = new T.OrthographicCamera(-5, 5, 4, -4, 0.1, 80);
  scene.add(new T.HemisphereLight(0xfff8e9, 0x8a8982, 1.9));
  const sun = new T.DirectionalLight(0xfff3d9, 2.3);
  sun.position.set(-4, 11, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 26 });
  sun.shadow.bias = -0.00035;
  sun.shadow.normalBias = 0.011;
  sun.shadow.radius = 3;
  sun.shadow.blurSamples = 5;
  scene.add(sun);
  const fill = new T.DirectionalLight(0xecf6ff, 0.95);
  fill.position.set(6, 5, -6);
  scene.add(fill);
  const surface = new T.Mesh(
    new T.PlaneGeometry(40, 40).rotateX(-Math.PI / 2),
    new T.ShadowMaterial({ opacity: 0.15 })
  );
  surface.position.y = -0.215;
  surface.receiveShadow = true;
  scene.add(surface);
  const edge = new T.Mesh(
    new T.BoxGeometry(8.5, 0.207, 8.5),
    new T.MeshStandardMaterial({ color: 0x644630, roughness: 0.46 })
  );
  edge.position.y = -0.11;
  edge.castShadow = edge.receiveShadow = true;
  scene.add(edge);
  const textures = [boardTexture(false), boardTexture(true)];
  const top = new T.Mesh(
    groundGeometry(new T.PlaneGeometry(8.5, 8.5)),
    new T.MeshBasicMaterial({ map: textures[1] })
  );
  scene.add(top);
  const shadowsOnBoard = new T.Mesh(
    groundGeometry(new T.PlaneGeometry(8.5, 8.5)),
    new T.ShadowMaterial({ opacity: 0.23 })
  );
  shadowsOnBoard.position.y = 0.002;
  shadowsOnBoard.receiveShadow = true;
  scene.add(shadowsOnBoard);
  const geometries = chessmen(),
    materials = {
      w: new T.MeshStandardMaterial({
        color: 0xe3d5b8,
        roughness: 0.4,
        metalness: 0.025,
        vertexColors: true
      }),
      b: new T.MeshStandardMaterial({
        color: 0x483e37,
        roughness: 0.39,
        metalness: 0.045,
        vertexColors: true
      })
    };
  const blob = contactTexture(),
    contactGeo = groundGeometry(new T.PlaneGeometry(1, 1)),
    contactMat = new T.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false });
  const actors = [];
  function newActor() {
    const mesh = new T.Mesh(geometries.p, materials.w);
    mesh.castShadow = mesh.receiveShadow = true;
    const shade = new T.Mesh(contactGeo, contactMat);
    shade.renderOrder = 1;
    scene.add(shade, mesh);
    const actor = { mesh, shade, ghost: null };
    actors.push(actor);
    return actor;
  }
  const overlays = new T.Group();
  scene.add(overlays);
  const square = groundGeometry(new T.PlaneGeometry(0.992, 0.992)),
    disc = groundGeometry(new T.CircleGeometry(0.101, 24)),
    ring = groundGeometry(new T.RingGeometry(0.37, 0.414, 40));
  const makeMat = (color, opacity) =>
    new T.MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false, side: T.DoubleSide });
  const ink = {
    last: makeMat(0xdda545, 0.4),
    select: makeMat(0x346c56, 0.9),
    target: makeMat(0x285843, 0.77),
    check: makeMat(0xb54b37, 0.9),
    mate: makeMat(0xdba23c, 1),
    impact: makeMat(0xffdb8e, 0.75),
    arrow: makeMat(0xbb721d, 0.96)
  };
  ink.arrow.depthTest = false;
  const marks = [];
  const bolt = makeMat(0xb04c3f, 0.69),
    halo = makeMat(0xeabc64, 0.82);
  function mark(i, geo, mat, x, z, y = 0.018) {
    let m = marks[i];
    if (!m) {
      m = new T.Mesh(geo, mat);
      marks[i] = m;
      overlays.add(m);
    }
    m.visible = true;
    m.geometry = geo;
    m.material = mat;
    m.position.set(x, y, z);
    m.scale.set(1, 1, 1);
    m.rotation.set(0, 0, 0);
    m.renderOrder = 3;
    return m;
  }
  const arrowShape = new T.Shape();
  arrowShape.moveTo(0, -0.047);
  arrowShape.lineTo(1, -0.047);
  arrowShape.lineTo(1, 0.047);
  arrowShape.lineTo(0, 0.047);
  arrowShape.closePath();
  const shaft = groundGeometry(new T.ShapeGeometry(arrowShape));
  const arrowTip = new T.Shape();
  arrowTip.moveTo(0, -0.176);
  arrowTip.lineTo(0.34, 0);
  arrowTip.lineTo(0, 0.176);
  arrowTip.closePath();
  const tip = groundGeometry(new T.ShapeGeometry(arrowTip));
  let yaw = 0,
    polar = 0.71,
    scale = 1,
    width = 0,
    height = 0,
    flipped = false,
    panX = 0,
    panZ = 0;
  function camera() {
    if (!width || !height) return;
    const aspect = width / height,
      c = Math.cos(yaw),
      s = Math.sin(yaw),
      depth = Math.abs(c) + Math.abs(s);
    const span =
      Math.max((8.6 * depth + 0.15) / aspect, 8.6 * depth * Math.cos(polar) + 1.1 * Math.sin(polar) + 0.25) /
      scale;
    cam.left = (-span * aspect) / 2;
    cam.right = -cam.left;
    cam.top = span / 2;
    cam.bottom = -cam.top;
    const a = yaw + (flipped ? Math.PI : 0),
      targetY = 0.3;
    cam.position.set(
      panX + 17 * Math.sin(a) * Math.sin(polar),
      targetY + 17 * Math.cos(polar),
      panZ + 17 * Math.cos(a) * Math.sin(polar)
    );
    cam.lookAt(panX, targetY, panZ);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }
  function project(x, z, y = 0) {
    const v = new T.Vector3(x, y, z).project(cam);
    return { x: ((v.x + 1) * width) / 2, y: ((1 - v.y) * height) / 2 };
  }
  function draw(frame, opts, cfg) {
    if (!width || !height) return;
    if (flipped !== !!cfg.flipped) {
      flipped = !!cfg.flipped;
      camera();
    }
    const map = textures[Number(!!cfg.coordinates)];
    if (top.material.map !== map) {
      top.material.map = map;
      top.material.needsUpdate = true;
    }
    for (let i = 0; i < Math.max(frame.pieces.length, actors.length); i++) {
      const a = actors[i] || newActor(),
        p = frame.pieces[i];
      a.mesh.visible = a.shade.visible = !!p && p.fade > 0.002;
      if (!a.mesh.visible) continue;
      a.mesh.geometry = geometries[p.type];
      const base = materials[p.color];
      if (p.fade < 0.999) {
        if (!a.ghost) {
          a.ghost = base.clone();
          a.ghost.transparent = true;
        }
        a.ghost.color.copy(base.color);
        a.ghost.opacity = p.fade;
        a.mesh.material = a.ghost;
        a.mesh.castShadow = p.fade > 0.48;
      } else {
        a.mesh.material = base;
        a.mesh.castShadow = true;
      }
      const turn = p.type === 'n' ? (p.color === 'w' ? 0.06 : Math.PI + 0.06) : 0;
      a.mesh.position.set(p.x, 0.012 + p.y, p.z);
      a.mesh.rotation.set(0, turn, p.lean);
      a.mesh.scale.setScalar(p.scale);
      a.shade.position.set(p.x, 0.008, p.z);
      a.shade.scale.setScalar((0.79 + p.y * 0.18) * p.scale * Math.max(0.2, p.fade));
      a.shade.visible = p.fade > 0.14;
    }
    let i = 0;
    for (const name of opts.last || []) {
      const p = center(name);
      mark(i++, square, ink.last, p.x, p.z);
    }
    if (opts.selected) {
      const p = center(opts.selected);
      mark(i++, ring, ink.select, p.x, p.z, 0.022);
    }
    for (const name of opts.targets || []) {
      const p = center(name);
      const occupied = frame.pieces.some((m) => m.x === p.x && m.z === p.z);
      mark(i++, occupied ? ring : disc, ink.target, p.x, p.z, 0.024);
    }
    if (opts.check) {
      const p = center(opts.check),
        color = opts.mate ? ink.mate : ink.check;
      mark(i++, ring, color, p.x, p.z, 0.03).scale.setScalar(1.12);
      for (const sq of opts.attackers || []) {
        const a = center(sq),
          d = Math.hypot(p.x - a.x, p.z - a.z),
          count = Math.floor(d * 4);
        for (let n = 2; n < count - 1; n++) {
          const t = n / count;
          mark(i++, disc, bolt, a.x + t * (p.x - a.x), a.z + t * (p.z - a.z), 0.038).scale.setScalar(0.3);
        }
      }
      if (frame.signal >= 0 && frame.signal < 1) {
        const t = frame.signal;
        halo.color.copy(color.color);
        halo.opacity = Math.sin(Math.PI * t) * 0.86;
        mark(i++, ring, halo, p.x, p.z, 0.043).scale.setScalar(1.13 + t * (opts.mate ? 0.93 : 0.58));
      }
    }
    if (frame.impact >= 0 && frame.impact < 1 && opts.last?.[1]) {
      const p = center(opts.last[1]);
      ink.impact.opacity = 0.8 * (1 - frame.impact);
      mark(i++, ring, ink.impact, p.x, p.z, 0.034).scale.setScalar(0.69 + frame.impact * 0.72);
    }
    if (opts.arrow?.length === 2) {
      const a = center(opts.arrow[0]),
        b = center(opts.arrow[1]),
        dx = b.x - a.x,
        dz = b.z - a.z,
        d = Math.hypot(dx, dz);
      if (d > 0.51) {
        const x = dx / d,
          z = dz / d,
          angle = -Math.atan2(dz, dx);
        const source = mark(i++, disc, ink.arrow, a.x, a.z, 0.044);
        source.scale.setScalar(0.8);
        source.renderOrder = 7;
        const line = mark(i++, shaft, ink.arrow, a.x, a.z, 0.045);
        line.rotation.y = angle;
        line.scale.x = d - 0.3;
        line.renderOrder = 7;
        const head = mark(i++, tip, ink.arrow, b.x - 0.34 * x, b.z - 0.34 * z, 0.046);
        head.rotation.y = angle;
        head.renderOrder = 7;
      }
    }
    for (; i < marks.length; i++) marks[i].visible = false;
    renderer.render(scene, cam);
  }
  function reset() {
    yaw = 0;
    polar = 0.71;
    scale = 1;
    panX = panZ = 0;
    camera();
  }
  return {
    draw,
    point: project,
    resize(w, h) {
      width = w;
      height = h;
      renderer.setSize(w, h, false);
      camera();
    },
    orbit(dx, dy) {
      yaw -= dx * 0.009;
      polar = clamp(polar - dy * 0.007, 0.055, 1.3);
      camera();
    },
    zoom(amount) {
      scale = clamp(scale * amount, 0.65, 1.8);
      camera();
    },
    pan(dx, dy) {
      const a = yaw + (flipped ? Math.PI : 0);
      const unit = (cam.right - cam.left) / width;
      panX = clamp(panX - unit * (dx * Math.cos(a) + dy * Math.sin(a)), -2.8, 2.8);
      panZ = clamp(panZ - unit * (-dx * Math.sin(a) + dy * Math.cos(a)), -2.8, 2.8);
      camera();
    },
    reset,
    dispose() {
      const resources = new Set([
        ...textures,
        blob,
        ...Object.values(geometries),
        ...Object.values(ink),
        ...Object.values(materials),
        square,
        disc,
        ring,
        shaft,
        tip,
        contactGeo,
        contactMat,
        bolt,
        halo
      ]);
      scene.traverse((o) => {
        if (o.geometry) resources.add(o.geometry);
        if (o.material) resources.add(o.material);
      });
      actors.forEach((a) => {
        if (a.ghost) resources.add(a.ghost);
      });
      resources.forEach((r) => r.dispose());
      sun.shadow.map?.dispose();
      renderer.dispose();
    }
  };
}
