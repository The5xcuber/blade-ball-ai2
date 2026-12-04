import * as THREE from 'three';
import { ArenaId, LOBBY_PORTALS } from './types';
import { createPortalSignTexture, ProceduralTexturePack } from './textures';
import { buildCourtyardTree, buildFireBrazier } from './models';

export interface WorldHandle {
  group: THREE.Group;
  skyColor: THREE.Color;
  fogColor: THREE.Color;
  arenaRadius: number;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

function createCloudInstancedMesh(count: number, yMin: number, yMax: number, spread: number): {
  mesh: THREE.InstancedMesh;
  data: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; speed: number }>;
} {
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const mat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.92,
    metalness: 0.0,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;
  const dummy = new THREE.Object3D();
  const data: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; speed: number }> = [];

  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (i % 5) * 0.45;
    const dist = 36 + (i % 7) * (spread / 7);
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    const y = yMin + ((i * 19) % 100) / 100 * (yMax - yMin);
    const sx = 4.2 + (i % 4) * 1.9;
    const sy = 1.6 + (i % 3) * 0.65;
    const sz = 3.2 + ((i + 1) % 4) * 1.4;
    const speed = 0.55 + (i % 5) * 0.22;
    data.push({ x, y, z, sx, sy, sz, speed });
    dummy.position.set(x, y, z);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  return { mesh, data };
}

function buildSatelliteIsland(withShrine: boolean, marbleMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const rockMat = new THREE.MeshStandardMaterial({ color: '#6b7280', roughness: 0.92, metalness: 0.04 });
  const grassMat = new THREE.MeshStandardMaterial({ color: '#4d8b55', roughness: 0.85, metalness: 0.0 });

  // Tapered floating rock underside
  const under = new THREE.Mesh(new THREE.ConeGeometry(7.2, 11.5, 9), rockMat);
  under.rotation.x = Math.PI;
  under.position.y = -5.8;
  g.add(under);

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(7.4, 6.8, 1.3, 12), grassMat);
  cap.position.y = 0.4;
  g.add(cap);

  if (withShrine) {
    // Crimson shrine pavilion
    const crimsonMat = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.45, metalness: 0.15 });
    const slateRoofMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.55, metalness: 0.25 });
    const goldMat = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.25, metalness: 0.8 });

    const dais = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.7, 5.2), marbleMat);
    dais.position.y = 1.35;
    g.add(dais);

    const pillarGeo = new THREE.CylinderGeometry(0.24, 0.28, 3.8, 8);
    [
      [-1.8, -1.8],
      [1.8, -1.8],
      [-1.8, 1.8],
      [1.8, 1.8],
    ].forEach(([px, pz]) => {
      const p = new THREE.Mesh(pillarGeo, crimsonMat);
      p.position.set(px, 3.55, pz);
      g.add(p);
    });

    const roof1 = new THREE.Mesh(new THREE.ConeGeometry(4.6, 1.8, 4), slateRoofMat);
    roof1.position.y = 6.2;
    roof1.rotation.y = Math.PI * 0.25;
    g.add(roof1);

    const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.16, 1.2, 6), goldMat);
    finial.position.y = 7.5;
    g.add(finial);
  } else {
    const tree = buildCourtyardTree('courtyard');
    tree.position.set(0, 1.0, 0);
    tree.scale.setScalar(1.05);
    g.add(tree);
  }

  return g;
}

export function buildSkyLobbyWorld(textures: ProceduralTexturePack): WorldHandle {
  const group = new THREE.Group();
  const flames: THREE.Mesh[] = [];
  const portalVeils: THREE.Mesh[] = [];
  const disposableTextures: THREE.Texture[] = [];

  const marbleFloorMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: textures.marbleMap,
    bumpMap: textures.marbleBump,
    bumpScale: 0.08,
    roughness: 0.42,
    metalness: 0.05,
  });
  const marbleTrimMat = new THREE.MeshStandardMaterial({
    color: '#d8d0c0',
    roughness: 0.42,
    metalness: 0.08,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: '#c89b3c',
    roughness: 0.24,
    metalness: 0.85,
  });
  const rockUnderMat = new THREE.MeshStandardMaterial({
    color: '#5b6472',
    roughness: 0.94,
    metalness: 0.03,
  });

  // Main floating sky-island marble deck (radius 30, top flush at y=0)
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(30, 28.8, 2.2, 48), marbleFloorMat);
  deck.position.y = -1.1;
  deck.receiveShadow = true;
  group.add(deck);

  // Outer carved stone rim
  const rim = new THREE.Mesh(new THREE.TorusGeometry(29.8, 0.55, 10, 48), marbleTrimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.05;
  rim.receiveShadow = true;
  group.add(rim);

  // Tapered rocky floating island underside
  const underside = new THREE.Mesh(new THREE.ConeGeometry(28.5, 24, 18), rockUnderMat);
  underside.rotation.x = Math.PI;
  underside.position.y = -14.1;
  group.add(underside);

  // Stepped central royal dais with inlaid brass compass medallion
  const step1 = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 8.8, 0.35, 36), marbleTrimMat);
  step1.position.y = 0.175;
  step1.receiveShadow = true;
  group.add(step1);

  const step2 = new THREE.Mesh(new THREE.CylinderGeometry(6.6, 7.1, 0.35, 36), marbleTrimMat);
  step2.position.y = 0.525;
  step2.receiveShadow = true;
  group.add(step2);

  const compassMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: textures.compassMap,
    bumpMap: textures.compassBump,
    bumpScale: 0.06,
    roughness: 0.36,
    metalness: 0.32,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const compassDisc = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 5.6, 0.08, 36), compassMat);
  compassDisc.position.y = 0.72;
  compassDisc.receiveShadow = true;
  group.add(compassDisc);

  const compassRing = new THREE.Mesh(new THREE.TorusGeometry(5.7, 0.16, 10, 36), brassMat);
  compassRing.rotation.x = Math.PI / 2;
  compassRing.position.y = 0.74;
  group.add(compassRing);

  // InstancedMesh perimeter colonnade (24 marble columns around outer ring, leaving portal gaps)
  const colPositions: Array<[number, number]> = [];
  for (let i = 0; i < 28; i++) {
    const angle = (i / 28) * Math.PI * 2;
    const x = Math.cos(angle) * 27.6;
    const z = Math.sin(angle) * 27.6;
    // Skip right behind portals
    const nearPortal = LOBBY_PORTALS.some(
      (p) => Math.hypot(p.position[0] - x, p.position[2] - z) < 5.2
    );
    if (!nearPortal) colPositions.push([x, z]);
  }
  const colGeo = new THREE.CylinderGeometry(0.46, 0.56, 6.2, 12);
  const colInst = new THREE.InstancedMesh(colGeo, marbleTrimMat, colPositions.length);
  colInst.castShadow = true;
  colInst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  colPositions.forEach(([x, z], idx) => {
    dummy.position.set(x, 3.1, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    colInst.setMatrixAt(idx, dummy.matrix);
  });
  colInst.instanceMatrix.needsUpdate = true;
  colInst.computeBoundingSphere();
  group.add(colInst);

  // 5 Grand Portals + Color-Coded Walkways + Flanking Fire Braziers
  LOBBY_PORTALS.forEach((portal) => {
    const px = portal.position[0];
    const pz = portal.position[2];
    const dist = Math.hypot(px, pz);
    const dirX = px / dist;
    const dirZ = pz / dist;

    // Color-coded walkway slab from central dais edge to portal threshold
    const walkLen = dist - 8.2;
    const walkway = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.1, walkLen),
      new THREE.MeshStandardMaterial({
        color: portal.walkwayColor,
        roughness: 0.55,
        metalness: 0.15,
      })
    );
    walkway.position.set(dirX * (8.2 + walkLen * 0.5), 0.06, dirZ * (8.2 + walkLen * 0.5));
    walkway.rotation.y = Math.atan2(dirX, dirZ);
    walkway.receiveShadow = true;
    group.add(walkway);

    // Walkway brass trim strips
    const borderMat = brassMat;
    [-1.4, 1.4].forEach((side) => {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, walkLen), borderMat);
      const perpX = -dirZ * side;
      const perpZ = dirX * side;
      curb.position.set(
        dirX * (8.2 + walkLen * 0.5) + perpX,
        0.08,
        dirZ * (8.2 + walkLen * 0.5) + perpZ
      );
      curb.rotation.y = Math.atan2(dirX, dirZ);
      group.add(curb);
    });

    // Portal arch assembly
    const pGroup = new THREE.Group();
    pGroup.position.set(px, 0, pz);
    pGroup.rotation.y = portal.yaw;

    const frameMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.4 });
    const accentMat = new THREE.MeshStandardMaterial({
      color: portal.color,
      roughness: 0.35,
      metalness: 0.35,
    });

    // Plinth threshold
    const threshold = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.3, 2.2), marbleTrimMat);
    threshold.position.y = 0.15;
    pGroup.add(threshold);

    // Left & right monumental jamb pillars
    [-2.25, 2.25].forEach((sx) => {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.85, 5.4, 1.1), frameMat);
      pillar.position.set(sx, 2.85, 0);
      pillar.castShadow = true;
      pGroup.add(pillar);

      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.4, 1.2), accentMat);
      trim.position.set(sx, 5.45, 0);
      pGroup.add(trim);
    });

    // Upper lintel & keystone
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.85, 1.25), frameMat);
    lintel.position.set(0, 5.95, 0);
    lintel.castShadow = true;
    pGroup.add(lintel);

    const keystone = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.05, 1.38), accentMat);
    keystone.position.set(0, 6.05, 0);
    pGroup.add(keystone);

    // Translucent color veil inside arch
    const veil = new THREE.Mesh(
      new THREE.PlaneGeometry(3.65, 5.2),
      new THREE.MeshBasicMaterial({
        color: portal.color,
        transparent: true,
        opacity: 0.38,
        side: THREE.DoubleSide,
      })
    );
    veil.position.set(0, 2.85, 0);
    pGroup.add(veil);
    portalVeils.push(veil);

    // Crisp signboard plaque above arch
    const signTex = createPortalSignTexture(portal.shortLabel, portal.color);
    disposableTextures.push(signTex);
    const signBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(4.8, 1.2),
      new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide })
    );
    signBoard.position.set(0, 7.25, 0.1);
    pGroup.add(signBoard);

    // Flanking flickering fire braziers
    const bLeft = buildFireBrazier(flames);
    bLeft.position.set(-3.35, 0, 1.05);
    const bRight = buildFireBrazier(flames);
    bRight.position.set(3.35, 0, 1.05);
    pGroup.add(bLeft, bRight);

    group.add(pGroup);
  });

  // Stylized courtyard trees around southern & side gardens
  const treeCoords: Array<[number, number, number]> = [
    [-16, 0, 14],
    [16, 0, 14],
    [-22, 0, 10],
    [22, 0, 10],
    [-9, 0, 22],
    [9, 0, 22],
  ];
  treeCoords.forEach(([x, y, z], idx) => {
    const t = buildCourtyardTree(idx % 3 === 0 ? 'sakura' : 'courtyard');
    t.position.set(x, y, z);
    t.rotation.y = idx * 1.1;
    t.scale.setScalar(0.92 + (idx % 3) * 0.1);
    group.add(t);
  });

  // 4 Orbiting Floating Satellite Sky-Islands (2 topped with crimson shrines)
  const satellites: Array<{ group: THREE.Group; radius: number; angle: number; yBase: number; speed: number }> = [];
  for (let i = 0; i < 4; i++) {
    const withShrine = i % 2 === 0;
    const sat = buildSatelliteIsland(withShrine, marbleTrimMat);
    const radius = 54 + (i % 2) * 10;
    const angle = (i / 4) * Math.PI * 2 + 0.4;
    const yBase = 4 + (i % 2) * 5;
    sat.position.set(Math.cos(angle) * radius, yBase, Math.sin(angle) * radius);
    group.add(sat);
    satellites.push({ group: sat, radius, angle, yBase, speed: 0.045 + i * 0.008 });
  }

  // Drifting volumetric cloud banks (InstancedMesh)
  const clouds = createCloudInstancedMesh(48, -16, 26, 95);
  group.add(clouds.mesh);

  const cloudDummy = new THREE.Object3D();

  return {
    group,
    skyColor: new THREE.Color('#7bc5f7'),
    fogColor: new THREE.Color('#a8d8f8'),
    arenaRadius: 27.5,
    update: (dt: number, elapsed: number) => {
      // Orbit floating satellite sky-islands
      for (let i = 0; i < satellites.length; i++) {
        const s = satellites[i];
        s.angle += dt * s.speed;
        s.group.position.set(
          Math.cos(s.angle) * s.radius,
          s.yBase + Math.sin(elapsed * 0.9 + i * 1.7) * 1.35,
          Math.sin(s.angle) * s.radius
        );
        s.group.rotation.y = -s.angle;
      }

      // Flickering fire braziers
      for (let i = 0; i < flames.length; i++) {
        const f = flames[i];
        const flicker = 0.85 + Math.sin(elapsed * 14 + i * 2.1) * 0.18 + Math.cos(elapsed * 23 + i) * 0.09;
        f.scale.set(0.92 + (flicker - 1) * 0.4, flicker, 0.92 + (flicker - 1) * 0.4);
      }

      // Subtle portal veil pulse
      for (let i = 0; i < portalVeils.length; i++) {
        const m = portalVeils[i].material as THREE.MeshBasicMaterial;
        m.opacity = 0.3 + Math.sin(elapsed * 2.6 + i) * 0.08;
      }

      // Drifting cloud banks
      for (let i = 0; i < clouds.data.length; i++) {
        const c = clouds.data[i];
        c.x += dt * c.speed;
        if (c.x > 120) c.x = -120;
        cloudDummy.position.set(c.x, c.y, c.z);
        cloudDummy.scale.set(c.sx, c.sy, c.sz);
        cloudDummy.updateMatrix();
        clouds.mesh.setMatrixAt(i, cloudDummy.matrix);
      }
      clouds.mesh.instanceMatrix.needsUpdate = true;
    },
    dispose: () => {
      disposableTextures.forEach((t) => t.dispose());
    },
  };
}

export function buildArenaWorld(arenaId: ArenaId, textures: ProceduralTexturePack): WorldHandle {
  const group = new THREE.Group();
  const radius = 31;
  const dummy = new THREE.Object3D();

  // Center spawn medallion ring (where the ball spawns at (0, 4.5, 0))
  const spawnPedestal = new THREE.Mesh(
    new THREE.RingGeometry(2.1, 2.7, 32),
    new THREE.MeshStandardMaterial({
      color: arenaId === 'citadel' ? '#d97706' : arenaId === 'sakura' ? '#dc2626' : '#2563eb',
      roughness: 0.35,
      metalness: 0.55,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  spawnPedestal.rotation.x = -Math.PI / 2;
  spawnPedestal.position.y = 0.03;
  group.add(spawnPedestal);

  const clouds = createCloudInstancedMesh(36, 18, 42, 110);
  group.add(clouds.mesh);

  let skyColor = new THREE.Color('#7cc4f5');
  let fogColor = new THREE.Color('#b0dcf8');

  if (arenaId === 'colosseum') {
    // 1. GRAND SUNLIT COLOSSEUM
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: textures.marbleMap,
      bumpMap: textures.marbleBump,
      bumpScale: 0.08,
      roughness: 0.45,
      metalness: 0.04,
    });
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#e5dfd3', roughness: 0.65, metalness: 0.06 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#c49a3a', roughness: 0.28, metalness: 0.8 });
    const bannerMat = new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.82, side: THREE.DoubleSide });

    const floor = new THREE.Mesh(new THREE.CylinderGeometry(radius + 1, radius + 1.5, 1.6, 48), floorMat);
    floor.position.y = -0.8;
    floor.receiveShadow = true;
    group.add(floor);

    // Distant sunlit stone plaza surround so arena sits naturally in the world
    const outerGround = new THREE.Mesh(
      new THREE.CylinderGeometry(140, 140, 1, 32),
      new THREE.MeshStandardMaterial({ color: '#c9c2b2', roughness: 0.92 })
    );
    outerGround.position.y = -1.6;
    group.add(outerGround);

    // Tiered amphitheater seating rings
    for (let t = 0; t < 3; t++) {
      const rIn = radius + 0.8 + t * 3.0;
      const tier = new THREE.Mesh(
        new THREE.CylinderGeometry(rIn + 2.8, rIn + 3.0, 2.2 + t * 1.9, 48, 1, true),
        stoneMat
      );
      tier.position.y = (2.2 + t * 1.9) * 0.5;
      group.add(tier);

      const ledge = new THREE.Mesh(new THREE.TorusGeometry(rIn + 0.2, 0.45, 8, 48), stoneMat);
      ledge.rotation.x = Math.PI / 2;
      ledge.position.y = 2.2 + t * 1.9;
      group.add(ledge);
    }

    // InstancedMesh Fluted Colonnade Ring (32 columns) + Upper Cornice
    const colCount = 32;
    const colInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.65, 0.78, 11.5, 12), stoneMat, colCount);
    colInst.castShadow = true;
    colInst.receiveShadow = true;
    for (let i = 0; i < colCount; i++) {
      const a = (i / colCount) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * (radius + 6.5), 9.6, Math.sin(a) * (radius + 6.5));
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      colInst.setMatrixAt(i, dummy.matrix);
    }
    colInst.instanceMatrix.needsUpdate = true;
    colInst.computeBoundingSphere();
    group.add(colInst);

    const cornice = new THREE.Mesh(new THREE.TorusGeometry(radius + 6.5, 1.05, 10, 48), stoneMat);
    cornice.rotation.x = Math.PI / 2;
    cornice.position.y = 15.6;
    group.add(cornice);

    // 8 Royal Colosseum Banners
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 5.2), bannerMat);
      banner.position.set(Math.cos(a) * (radius + 5.2), 11.2, Math.sin(a) * (radius + 5.2));
      banner.lookAt(0, 11.2, 0);
      group.add(banner);
    }

    const innerRim = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.3, 0.4, 8, 48), trimMat);
    innerRim.rotation.x = Math.PI / 2;
    innerRim.position.y = 0.25;
    group.add(innerRim);
  } else if (arenaId === 'citadel') {
    // 2. SUNKEN SANDSTONE CITADEL
    skyColor = new THREE.Color('#e8c18b');
    fogColor = new THREE.Color('#e2be8d');

    const sandFloorMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: textures.sandstoneMap,
      bumpMap: textures.sandstoneBump,
      bumpScale: 0.12,
      roughness: 0.78,
      metalness: 0.03,
    });
    const masonryMat = new THREE.MeshStandardMaterial({ color: '#c49660', roughness: 0.84, metalness: 0.04 });
    const darkSandMat = new THREE.MeshStandardMaterial({ color: '#9c7142', roughness: 0.88, metalness: 0.04 });
    const goldMat = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.24, metalness: 0.85 });

    const floor = new THREE.Mesh(new THREE.CylinderGeometry(radius + 1, radius + 1.5, 1.6, 40), sandFloorMat);
    floor.position.y = -0.8;
    floor.receiveShadow = true;
    group.add(floor);

    // Vast sunlit desert sands beyond citadel
    const desertPlane = new THREE.Mesh(
      new THREE.CylinderGeometry(165, 165, 1, 32),
      new THREE.MeshStandardMaterial({ color: '#d6ac76', roughness: 0.95 })
    );
    desertPlane.position.y = -1.6;
    group.add(desertPlane);

    // Low crenelated sandstone perimeter curb + InstancedMesh sandstone bastions
    const wallRing = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.7, 0.9, 8, 36), masonryMat);
    wallRing.rotation.x = Math.PI / 2;
    wallRing.position.y = 0.5;
    group.add(wallRing);

    const pillarCount = 24;
    const bastionInst = new THREE.InstancedMesh(new THREE.BoxGeometry(2.2, 4.6, 2.2), masonryMat, pillarCount);
    bastionInst.castShadow = true;
    bastionInst.receiveShadow = true;
    for (let i = 0; i < pillarCount; i++) {
      const a = (i / pillarCount) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * (radius + 2.8), 2.3, Math.sin(a) * (radius + 2.8));
      dummy.rotation.set(0, -a, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      bastionInst.setMatrixAt(i, dummy.matrix);
    }
    bastionInst.instanceMatrix.needsUpdate = true;
    bastionInst.computeBoundingSphere();
    group.add(bastionInst);

    // 4 Towering Corner Obelisks with Gold Capstones
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      const ox = Math.cos(a) * (radius + 8);
      const oz = Math.sin(a) * (radius + 8);
      const obelisk = new THREE.Group();
      obelisk.position.set(ox, 0, oz);

      const base = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.0, 4.4), darkSandMat);
      base.position.y = 1.0;
      obelisk.add(base);

      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.75, 16.5, 4), masonryMat);
      shaft.position.y = 10.25;
      shaft.rotation.y = Math.PI * 0.25;
      shaft.castShadow = true;
      obelisk.add(shaft);

      const cap = new THREE.Mesh(new THREE.ConeGeometry(1.05, 2.4, 4), goldMat);
      cap.position.y = 19.7;
      cap.rotation.y = Math.PI * 0.25;
      obelisk.add(cap);
      group.add(obelisk);
    }

    // Monumental Stepped Pyramid rising on the north horizon
    const pyramid = new THREE.Group();
    pyramid.position.set(0, -1, -78);
    for (let step = 0; step < 6; step++) {
      const w = 44 - step * 6.4;
      const tier = new THREE.Mesh(new THREE.BoxGeometry(w, 4.8, w), step % 2 === 0 ? masonryMat : darkSandMat);
      tier.position.y = step * 4.8 + 2.4;
      pyramid.add(tier);
    }
    const apex = new THREE.Mesh(new THREE.ConeGeometry(4.2, 4.5, 4), goldMat);
    apex.position.y = 6 * 4.8 + 2.25;
    apex.rotation.y = Math.PI * 0.25;
    pyramid.add(apex);
    group.add(pyramid);
  } else {
    // 3. IMPERIAL SAKURA COURTYARD
    skyColor = new THREE.Color('#9bd3f7');
    fogColor = new THREE.Color('#c5e3f8');

    const cobbleMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      map: textures.cobbleMap,
      bumpMap: textures.cobbleBump,
      bumpScale: 0.14,
      roughness: 0.72,
      metalness: 0.05,
    });
    const vermilionMat = new THREE.MeshStandardMaterial({ color: '#c82822', roughness: 0.42, metalness: 0.12 });
    const slateMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.55, metalness: 0.25 });
    const gardenMat = new THREE.MeshStandardMaterial({ color: '#588c52', roughness: 0.9 });

    const floor = new THREE.Mesh(new THREE.CylinderGeometry(radius + 1, radius + 1.5, 1.6, 48), cobbleMat);
    floor.position.y = -0.8;
    floor.receiveShadow = true;
    group.add(floor);

    // Surrounding manicured shrine meadow
    const meadow = new THREE.Mesh(new THREE.CylinderGeometry(150, 150, 1, 32), gardenMat);
    meadow.position.y = -1.6;
    group.add(meadow);

    // Low carved stone courtyard wall + stone lanterns (InstancedMesh)
    const wallRing = new THREE.Mesh(
      new THREE.TorusGeometry(radius + 0.6, 0.55, 8, 48),
      new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.82 })
    );
    wallRing.rotation.x = Math.PI / 2;
    wallRing.position.y = 0.35;
    group.add(wallRing);

    const lanternCount = 24;
    const lanternInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.45, 0.55, 2.4, 6),
      new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.78 }),
      lanternCount
    );
    lanternInst.castShadow = true;
    for (let i = 0; i < lanternCount; i++) {
      const a = (i / lanternCount) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * (radius + 2.2), 1.2, Math.sin(a) * (radius + 2.2));
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      lanternInst.setMatrixAt(i, dummy.matrix);
    }
    lanternInst.instanceMatrix.needsUpdate = true;
    lanternInst.computeBoundingSphere();
    group.add(lanternInst);

    // Iconic Vermilion Torii Gate at the North entrance
    const torii = new THREE.Group();
    torii.position.set(0, 0, -(radius + 4.5));
    [-5.2, 5.2].forEach((tx) => {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.0, 1.6, 10), slateMat);
      base.position.set(tx, 0.8, 0);
      torii.add(base);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.74, 11.2, 12), vermilionMat);
      col.position.set(tx, 6.8, 0);
      col.castShadow = true;
      torii.add(col);
    });
    const nuki = new THREE.Mesh(new THREE.BoxGeometry(13.8, 0.85, 0.75), vermilionMat);
    nuki.position.set(0, 9.8, 0);
    torii.add(nuki);
    const kasagi = new THREE.Mesh(new THREE.BoxGeometry(16.6, 1.05, 1.35), slateMat);
    kasagi.position.set(0, 12.6, 0);
    torii.add(kasagi);
    const kasagiUnder = new THREE.Mesh(new THREE.BoxGeometry(15.6, 0.6, 1.05), vermilionMat);
    kasagiUnder.position.set(0, 11.9, 0);
    torii.add(kasagiUnder);
    group.add(torii);

    // Multi-tiered Imperial Pagoda rising behind the Torii gate
    const pagoda = new THREE.Group();
    pagoda.position.set(0, 0, -(radius + 28));
    const foundation = new THREE.Mesh(new THREE.BoxGeometry(15, 2.2, 15), slateMat);
    foundation.position.y = 1.1;
    pagoda.add(foundation);
    for (let lvl = 0; lvl < 4; lvl++) {
      const bodyW = 11 - lvl * 1.7;
      const roofW = 14.5 - lvl * 2.0;
      const yBase = 2.2 + lvl * 5.2;
      const wall = new THREE.Mesh(new THREE.BoxGeometry(bodyW, 3.6, bodyW), vermilionMat);
      wall.position.y = yBase + 1.8;
      pagoda.add(wall);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(roofW * 0.74, 2.2, 4), slateMat);
      roof.position.y = yBase + 4.4;
      roof.rotation.y = Math.PI * 0.25;
      pagoda.add(roof);
    }
    const spire = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.3, 5.2, 8),
      new THREE.MeshStandardMaterial({ color: '#eab308', metalness: 0.85, roughness: 0.22 })
    );
    spire.position.y = 2.2 + 4 * 5.2 + 2.8;
    pagoda.add(spire);
    group.add(pagoda);

    // Blooming Composite Sakura Trees around the plaza perimeter
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.32;
      if (Math.abs(Math.sin(a) + 1) < 0.15 && Math.abs(Math.cos(a)) < 0.35) continue;
      const sakura = buildCourtyardTree('sakura');
      sakura.position.set(Math.cos(a) * (radius + 6.5), 0, Math.sin(a) * (radius + 6.5));
      sakura.rotation.y = i * 1.4;
      sakura.scale.setScalar(1.35 + (i % 3) * 0.2);
      group.add(sakura);
    }
  }

  return {
    group,
    skyColor,
    fogColor,
    arenaRadius: radius - 1.2,
    update: (dt: number) => {
      for (let i = 0; i < clouds.data.length; i++) {
        const c = clouds.data[i];
        c.x += dt * c.speed;
        if (c.x > 130) c.x = -130;
        dummy.position.set(c.x, c.y, c.z);
        dummy.scale.set(c.sx, c.sy, c.sz);
        dummy.updateMatrix();
        clouds.mesh.setMatrixAt(i, dummy.matrix);
      }
      clouds.mesh.instanceMatrix.needsUpdate = true;
    },
    dispose: () => {},
  };
}
