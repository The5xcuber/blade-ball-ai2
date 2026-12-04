import * as THREE from 'three';
import { ARMOR_THEMES, SWORDS, SwordDef } from './types';
import { createNameplateTexture } from './textures';

export interface FighterRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  swordMount: THREE.Group;
  capeMesh: THREE.Mesh;
  shieldMesh: THREE.Mesh;
  targetRing: THREE.Mesh;
  nameSprite: THREE.Sprite;
  armorMeshes: THREE.Mesh[];
  trimMeshes: THREE.Mesh[];
  capeMaterial: THREE.MeshStandardMaterial;
  armorMaterial: THREE.MeshStandardMaterial;
  trimMaterial: THREE.MeshStandardMaterial;
  setAppearance: (username: string, armorId: string, swordId: string, isBot: boolean, isLocal: boolean) => void;
  setCloaked: (cloaked: boolean) => void;
  setHitFlash: (active: boolean) => void;
  dispose: () => void;
}

export function buildSwordMesh(swordId: string): THREE.Group {
  const def: SwordDef = SWORDS.find((s) => s.id === swordId) ?? SWORDS[0];
  const group = new THREE.Group();

  const bladeMat = new THREE.MeshStandardMaterial({
    color: def.bladeColor,
    metalness: def.style === 'reaper' ? 0.65 : 0.9,
    roughness: def.style === 'reaper' ? 0.25 : 0.16,
  });
  const edgeMat = new THREE.MeshStandardMaterial({
    color: def.edgeColor,
    metalness: 0.85,
    roughness: 0.12,
    emissive: def.style === 'reaper' || def.style === 'claymore' ? def.edgeColor : '#000000',
    emissiveIntensity: def.style === 'reaper' ? 0.35 : def.style === 'claymore' ? 0.22 : 0,
  });
  const guardMat = new THREE.MeshStandardMaterial({
    color: def.guardColor,
    metalness: 0.82,
    roughness: 0.28,
  });
  const gripMat = new THREE.MeshStandardMaterial({
    color: def.gripColor,
    metalness: 0.1,
    roughness: 0.82,
  });
  const pommelMat = new THREE.MeshStandardMaterial({
    color: def.pommelColor,
    metalness: 0.78,
    roughness: 0.25,
  });

  // Grip (handle)
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.046, 0.44, 10), gripMat);
  grip.position.y = 0.02;
  group.add(grip);

  // Pommel
  const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), pommelMat);
  pommel.position.y = -0.22;
  group.add(pommel);

  if (def.style === 'katana') {
    // Round bronze tsuba disc
    const tsuba = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.03, 16), guardMat);
    tsuba.position.y = 0.25;
    group.add(tsuba);

    // Sleek slightly angled katana blade + edge spine + tip
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.045, 1.55, 0.095), bladeMat);
    blade.position.set(0, 1.04, 0.01);
    blade.rotation.x = -0.025;
    group.add(blade);

    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.018, 1.52, 0.03), edgeMat);
    edge.position.set(0, 1.04, 0.055);
    edge.rotation.x = -0.025;
    group.add(edge);

    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.24, 4), bladeMat);
    tip.position.set(0, 1.9, -0.01);
    tip.rotation.y = Math.PI * 0.25;
    group.add(tip);
  } else if (def.style === 'broadsword') {
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.07, 0.11), guardMat);
    guard.position.y = 0.26;
    group.add(guard);

    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), pommelMat);
    gem.position.set(0, 0.26, 0.06);
    group.add(gem);

    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.45, 0.05), bladeMat);
    blade.position.y = 1.02;
    group.add(blade);

    const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.045, 1.2, 0.06), edgeMat);
    fuller.position.y = 0.96;
    group.add(fuller);

    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.28, 4), bladeMat);
    tip.position.y = 1.88;
    tip.rotation.y = Math.PI * 0.25;
    group.add(tip);
  } else if (def.style === 'claymore') {
    // Winged solar crossguard
    const guardCenter = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.14), guardMat);
    guardCenter.position.y = 0.26;
    group.add(guardCenter);
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.08), guardMat);
    wingL.position.set(-0.22, 0.34, 0);
    wingL.rotation.z = 0.45;
    group.add(wingL);
    const wingR = wingL.clone();
    wingR.position.x = 0.22;
    wingR.rotation.z = -0.45;
    group.add(wingR);

    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.72, 0.055), bladeMat);
    blade.position.y = 1.15;
    group.add(blade);

    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.56, 0.075), edgeMat);
    spine.position.y = 1.12;
    group.add(spine);

    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.32, 4), edgeMat);
    tip.position.y = 2.16;
    tip.rotation.y = Math.PI * 0.25;
    group.add(tip);
  } else if (def.style === 'reaper') {
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 0.14), guardMat);
    guard.position.y = 0.25;
    group.add(guard);

    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.17, 1.55, 0.06), bladeMat);
    blade.position.y = 1.08;
    group.add(blade);

    // Jagged crimson bevel teeth
    for (let i = 0; i < 4; i++) {
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 4), edgeMat);
      tooth.position.set(0.11, 0.65 + i * 0.32, 0);
      tooth.rotation.z = -Math.PI * 0.42;
      group.add(tooth);
    }

    const hook = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.36, 4), bladeMat);
    hook.position.set(0.04, 1.98, 0);
    hook.rotation.z = -0.22;
    group.add(hook);
  } else {
    // Celestial Rapier with swept basket guard
    const basket = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.022, 8, 18), guardMat);
    basket.position.set(0, 0.24, 0.04);
    basket.rotation.x = Math.PI * 0.5;
    group.add(basket);

    const knuckleBow = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.018, 8, 16, Math.PI), guardMat);
    knuckleBow.position.set(0, 0.06, 0.05);
    knuckleBow.rotation.y = Math.PI * 0.5;
    group.add(knuckleBow);

    const blade = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.045, 1.78, 8), bladeMat);
    blade.position.y = 1.15;
    group.add(blade);

    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.022, 1.68, 6), edgeMat);
    core.position.set(0, 1.12, 0.025);
    group.add(core);
  }

  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
    }
  });
  return group;
}

export function buildFighterRig(
  username: string,
  armorId: string,
  swordId: string,
  isBot: boolean,
  isLocal: boolean,
  contactShadowMap: THREE.CanvasTexture
): FighterRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const theme = ARMOR_THEMES.find((t) => t.id === armorId) ?? ARMOR_THEMES[0];

  const armorMaterial = new THREE.MeshStandardMaterial({
    color: theme.primary,
    metalness: 0.45,
    roughness: 0.34,
  });
  const trimMaterial = new THREE.MeshStandardMaterial({
    color: theme.trim,
    metalness: 0.78,
    roughness: 0.24,
  });
  const capeMaterial = new THREE.MeshStandardMaterial({
    color: theme.cape,
    metalness: 0.05,
    roughness: 0.85,
    side: THREE.DoubleSide,
  });
  const underSuitMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    metalness: 0.15,
    roughness: 0.78,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    metalness: 0.9,
    roughness: 0.12,
  });

  const armorMeshes: THREE.Mesh[] = [];
  const trimMeshes: THREE.Mesh[] = [];

  // Grounded contact shadow disc
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.95, 20),
    new THREE.MeshBasicMaterial({
      map: contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.025;
  root.add(shadowDisc);

  // Target lock-on ring on ground
  const targetRing = new THREE.Mesh(
    new THREE.RingGeometry(1.05, 1.32, 28),
    new THREE.MeshBasicMaterial({
      color: '#ef4444',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    })
  );
  targetRing.rotation.x = -Math.PI / 2;
  targetRing.position.y = 0.04;
  targetRing.visible = false;
  root.add(targetRing);

  // Legs (grounded at y=0, pivot at hip y=0.95)
  const legGeo = new THREE.BoxGeometry(0.32, 0.9, 0.34);
  legGeo.translate(0, -0.45, 0);
  const leftLeg = new THREE.Mesh(legGeo, underSuitMat);
  leftLeg.position.set(-0.22, 0.92, 0);
  const leftBoot = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.34, 0.4), armorMaterial);
  leftBoot.position.set(0, -0.73, 0.03);
  leftLeg.add(leftBoot);
  armorMeshes.push(leftBoot);

  const rightLeg = new THREE.Mesh(legGeo, underSuitMat);
  rightLeg.position.set(0.22, 0.92, 0);
  const rightBoot = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.34, 0.4), armorMaterial);
  rightBoot.position.set(0, -0.73, 0.03);
  rightLeg.add(rightBoot);
  armorMeshes.push(rightBoot);

  bodyGroup.add(leftLeg, rightLeg);

  // Torso cuirass + belt + chest emblem
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.96, 0.48), armorMaterial);
  torso.position.set(0, 1.4, 0);
  armorMeshes.push(torso);
  bodyGroup.add(torso);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.14, 0.52), trimMaterial);
  belt.position.set(0, 0.98, 0);
  trimMeshes.push(belt);
  bodyGroup.add(belt);

  const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.44, 0.08), trimMaterial);
  chestPlate.position.set(0, 1.5, 0.24);
  trimMeshes.push(chestPlate);
  bodyGroup.add(chestPlate);

  // Pauldrons (shoulder armor)
  const pauldronGeo = new THREE.BoxGeometry(0.38, 0.28, 0.46);
  const leftPauldron = new THREE.Mesh(pauldronGeo, trimMaterial);
  leftPauldron.position.set(-0.56, 1.78, 0);
  leftPauldron.rotation.z = 0.22;
  const rightPauldron = new THREE.Mesh(pauldronGeo, trimMaterial);
  rightPauldron.position.set(0.56, 1.78, 0);
  rightPauldron.rotation.z = -0.22;
  trimMeshes.push(leftPauldron, rightPauldron);
  bodyGroup.add(leftPauldron, rightPauldron);

  // Head + tactical knight visor + crest
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.58, 0.58), armorMaterial);
  head.position.set(0, 2.22, 0);
  armorMeshes.push(head);
  bodyGroup.add(head);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.18, 0.1), visorMat);
  visor.position.set(0, 2.24, 0.28);
  bodyGroup.add(visor);

  const helmetCrest = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.24, 0.54), trimMaterial);
  helmetCrest.position.set(0, 2.58, -0.02);
  trimMeshes.push(helmetCrest);
  bodyGroup.add(helmetCrest);

  // Cape mounted on back shoulders
  const capeGeo = new THREE.PlaneGeometry(0.82, 1.25, 1, 2);
  capeGeo.translate(0, -0.625, 0);
  const capeMesh = new THREE.Mesh(capeGeo, capeMaterial);
  capeMesh.position.set(0, 1.82, -0.26);
  capeMesh.rotation.x = 0.16;
  bodyGroup.add(capeMesh);

  // Arms
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.58, 1.72, 0);
  const leftArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.82, 0.28), underSuitMat);
  leftArmMesh.position.y = -0.36;
  leftArm.add(leftArmMesh);
  bodyGroup.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.58, 1.72, 0);
  const rightArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.82, 0.28), underSuitMat);
  rightArmMesh.position.y = -0.36;
  rightArm.add(rightArmMesh);

  const swordMount = new THREE.Group();
  swordMount.position.set(0.14, -0.68, 0.2);
  swordMount.rotation.set(Math.PI * 0.22, 0.18, -0.52);
  swordMount.add(buildSwordMesh(swordId));
  rightArm.add(swordMount);
  bodyGroup.add(rightArm);

  // Aegis Shield translucent dome (hidden unless active)
  const shieldMesh = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.75, 1),
    new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      metalness: 0.7,
      roughness: 0.2,
      transparent: true,
      opacity: 0.34,
      wireframe: false,
      depthWrite: false,
    })
  );
  shieldMesh.position.y = 1.35;
  shieldMesh.visible = false;
  root.add(shieldMesh);

  // Overhead 3D nameplate sprite
  const nameTex = createNameplateTexture(username, isBot, isLocal);
  const nameMat = new THREE.SpriteMaterial({ map: nameTex, transparent: true, depthTest: false });
  const nameSprite = new THREE.Sprite(nameMat);
  nameSprite.scale.set(2.4, 0.54, 1);
  nameSprite.position.set(0, 3.25, 0);
  root.add(nameSprite);

  bodyGroup.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });

  let currentSwordId = swordId;
  let currentName = username;
  let currentArmor = armorId;
  let currentIsBot = isBot;
  let currentIsLocal = isLocal;

  const setAppearance = (
    nextName: string,
    nextArmorId: string,
    nextSwordId: string,
    nextIsBot: boolean,
    nextIsLocal: boolean
  ) => {
    if (nextArmorId !== currentArmor) {
      currentArmor = nextArmorId;
      const t = ARMOR_THEMES.find((x) => x.id === nextArmorId) ?? ARMOR_THEMES[0];
      armorMaterial.color.set(t.primary);
      trimMaterial.color.set(t.trim);
      capeMaterial.color.set(t.cape);
    }
    if (nextSwordId !== currentSwordId) {
      currentSwordId = nextSwordId;
      while (swordMount.children.length > 0) {
        const old = swordMount.children[0];
        swordMount.remove(old);
      }
      swordMount.add(buildSwordMesh(nextSwordId));
    }
    if (nextName !== currentName || nextIsBot !== currentIsBot || nextIsLocal !== currentIsLocal) {
      currentName = nextName;
      currentIsBot = nextIsBot;
      currentIsLocal = nextIsLocal;
      if (nameMat.map) nameMat.map.dispose();
      nameMat.map = createNameplateTexture(nextName, nextIsBot, nextIsLocal);
      nameMat.needsUpdate = true;
    }
  };

  const setCloaked = (cloaked: boolean) => {
    const opacity = cloaked ? 0.28 : 1.0;
    [armorMaterial, trimMaterial, capeMaterial, underSuitMat].forEach((m) => {
      m.transparent = cloaked;
      m.opacity = opacity;
    });
  };

  const setHitFlash = (active: boolean) => {
    armorMaterial.emissive.set(active ? '#ffffff' : '#000000');
    armorMaterial.emissiveIntensity = active ? 0.65 : 0;
  };

  const dispose = () => {
    if (nameMat.map) nameMat.map.dispose();
    nameMat.dispose();
    armorMaterial.dispose();
    trimMaterial.dispose();
    capeMaterial.dispose();
    underSuitMat.dispose();
    visorMat.dispose();
  };

  return {
    root,
    bodyGroup,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    swordMount,
    capeMesh,
    shieldMesh,
    targetRing,
    nameSprite,
    armorMeshes,
    trimMeshes,
    capeMaterial,
    armorMaterial,
    trimMaterial,
    setAppearance,
    setCloaked,
    setHitFlash,
    dispose,
  };
}

export function buildCourtyardTree(variant: 'courtyard' | 'sakura'): THREE.Group {
  const tree = new THREE.Group();

  const trunkMat = new THREE.MeshStandardMaterial({
    color: variant === 'sakura' ? '#5c4033' : '#6b4f35',
    roughness: 0.9,
    metalness: 0.02,
  });
  const leafColor = variant === 'sakura' ? '#f4a9c4' : '#3d7a47';
  const leafAccent = variant === 'sakura' ? '#fbcfe8' : '#539c58';
  const leafMat1 = new THREE.MeshStandardMaterial({ color: leafColor, roughness: 0.72, metalness: 0 });
  const leafMat2 = new THREE.MeshStandardMaterial({ color: leafAccent, roughness: 0.64, metalness: 0 });

  // Grounded tapered trunk + root flare
  const rootFlare = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.56, 0.65, 8), trunkMat);
  rootFlare.position.y = 0.325;
  tree.add(rootFlare);

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.38, 2.8, 8), trunkMat);
  trunk.position.y = 1.9;
  tree.add(trunk);

  // Two angled boughs
  const bough1 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.18, 1.6, 6), trunkMat);
  bough1.position.set(0.55, 3.1, 0.25);
  bough1.rotation.z = -0.62;
  tree.add(bough1);

  const bough2 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.18, 1.5, 6), trunkMat);
  bough2.position.set(-0.5, 3.0, -0.3);
  bough2.rotation.z = 0.58;
  tree.add(bough2);

  // Layered faceted canopy puffs
  const lobes: Array<[number, number, number, number, boolean]> = [
    [0, 4.35, 0, 1.65, false],
    [1.1, 3.7, 0.4, 1.15, true],
    [-1.05, 3.65, -0.35, 1.2, false],
    [0.2, 3.8, -1.0, 1.1, true],
    [-0.25, 3.85, 0.95, 1.05, true],
  ];
  lobes.forEach(([x, y, z, r, alt]) => {
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), alt ? leafMat2 : leafMat1);
    puff.position.set(x, y, z);
    puff.scale.y = 0.72;
    tree.add(puff);
  });

  tree.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return tree;
}

export function buildFireBrazier(flamesOut: THREE.Mesh[]): THREE.Group {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.78, metalness: 0.15 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.3, metalness: 0.82 });
  const emberMat = new THREE.MeshStandardMaterial({
    color: '#ea580c',
    emissive: '#f97316',
    emissiveIntensity: 0.9,
    roughness: 0.5,
  });
  const flameMat = new THREE.MeshBasicMaterial({ color: '#fbbf24' });

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.58, 0.35, 8), stoneMat);
  plinth.position.y = 0.175;
  group.add(plinth);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 1.05, 8), stoneMat);
  shaft.position.y = 0.875;
  group.add(shaft);

  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.3, 0.42, 10), brassMat);
  bowl.position.y = 1.56;
  group.add(bowl);

  const embers = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.45, 0.12, 10), emberMat);
  embers.position.y = 1.76;
  group.add(embers);

  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.88, 6), flameMat);
  flame.position.y = 2.22;
  group.add(flame);
  flamesOut.push(flame);

  return group;
}
