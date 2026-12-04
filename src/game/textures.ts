import * as THREE from 'three';

export interface ProceduralTexturePack {
  marbleMap: THREE.CanvasTexture;
  marbleBump: THREE.CanvasTexture;
  sandstoneMap: THREE.CanvasTexture;
  sandstoneBump: THREE.CanvasTexture;
  cobbleMap: THREE.CanvasTexture;
  cobbleBump: THREE.CanvasTexture;
  compassMap: THREE.CanvasTexture;
  compassBump: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeat: number,
  maxAniso: number
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = Math.min(8, maxAniso);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

function buildMarblePair(maxAniso: number): [THREE.CanvasTexture, THREE.CanvasTexture] {
  const size = 512;
  const [cCol, ctxC] = makeCanvas(size);
  const [cBmp, ctxB] = makeCanvas(size);
  const rand = seededRand(101);

  ctxC.fillStyle = '#ddd6c7';
  ctxC.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#c8c8c8';
  ctxB.fillRect(0, 0, size, size);

  // Subtle marble clouds
  for (let i = 0; i < 65; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 30 + rand() * 85;
    const g = ctxC.createRadialGradient(x, y, 2, x, y, r);
    const warm = rand() > 0.5;
    g.addColorStop(0, warm ? 'rgba(188,174,150,0.28)' : 'rgba(148,158,172,0.24)');
    g.addColorStop(1, 'rgba(221,214,199,0)');
    ctxC.fillStyle = g;
    ctxC.fillRect(0, 0, size, size);
  }

  // Organic veins
  for (let v = 0; v < 28; v++) {
    let x = rand() * size;
    let y = rand() * size;
    const angleBase = rand() * Math.PI * 2;
    ctxC.beginPath();
    ctxB.beginPath();
    ctxC.moveTo(x, y);
    ctxB.moveTo(x, y);
    for (let step = 0; step < 18; step++) {
      const a = angleBase + (rand() - 0.5) * 1.1;
      x += Math.cos(a) * 18;
      y += Math.sin(a) * 18;
      ctxC.lineTo(x, y);
      ctxB.lineTo(x, y);
    }
    ctxC.strokeStyle = v % 3 === 0 ? 'rgba(154,126,82,0.38)' : 'rgba(94,106,122,0.34)';
    ctxC.lineWidth = 1.2 + rand() * 2.4;
    ctxC.stroke();
    ctxB.strokeStyle = 'rgba(130,130,130,0.45)';
    ctxB.lineWidth = 1.8;
    ctxB.stroke();
  }

  // Architectural slab grid seams
  const tiles = 4;
  const step = size / tiles;
  ctxC.strokeStyle = 'rgba(84,78,70,0.52)';
  ctxC.lineWidth = 3.5;
  ctxB.strokeStyle = '#3c3c3c';
  ctxB.lineWidth = 5;
  for (let i = 0; i <= tiles; i++) {
    const p = i * step;
    ctxC.beginPath();
    ctxC.moveTo(p, 0);
    ctxC.lineTo(p, size);
    ctxC.moveTo(0, p);
    ctxC.lineTo(size, p);
    ctxC.stroke();

    ctxB.beginPath();
    ctxB.moveTo(p, 0);
    ctxB.lineTo(p, size);
    ctxB.moveTo(0, p);
    ctxB.lineTo(size, p);
    ctxB.stroke();
  }

  return [
    configureTexture(cCol, true, 7, maxAniso),
    configureTexture(cBmp, false, 7, maxAniso),
  ];
}

function buildSandstonePair(maxAniso: number): [THREE.CanvasTexture, THREE.CanvasTexture] {
  const size = 512;
  const [cCol, ctxC] = makeCanvas(size);
  const [cBmp, ctxB] = makeCanvas(size);
  const rand = seededRand(202);

  ctxC.fillStyle = '#c49a68';
  ctxC.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#707070';
  ctxB.fillRect(0, 0, size, size);

  const rows = 8;
  const rowH = size / rows;
  const cols = 4;
  const colW = size / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const bx = c * colW + offset;
      const by = r * rowH;
      const shade = Math.floor((rand() - 0.5) * 26);
      const R = Math.min(255, Math.max(0, 206 + shade));
      const G = Math.min(255, Math.max(0, 165 + Math.floor(shade * 0.85)));
      const B = Math.min(255, Math.max(0, 112 + Math.floor(shade * 0.65)));

      ctxC.fillStyle = `rgb(${R},${G},${B})`;
      ctxC.fillRect(bx + 3, by + 3, colW - 6, rowH - 6);

      const bVal = 175 + Math.floor((rand() - 0.5) * 40);
      ctxB.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      ctxB.fillRect(bx + 4, by + 4, colW - 8, rowH - 8);
    }
  }

  // Sedimentary grain & pitted weathering
  for (let i = 0; i < 1600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 1 + rand() * 5;
    ctxC.fillStyle = rand() > 0.5 ? 'rgba(92,64,36,0.16)' : 'rgba(246,225,186,0.18)';
    ctxC.fillRect(x, y, w, 1.5);
    ctxB.fillStyle = rand() > 0.5 ? 'rgba(40,40,40,0.22)' : 'rgba(235,235,235,0.18)';
    ctxB.fillRect(x, y, w, 1.5);
  }

  return [
    configureTexture(cCol, true, 8, maxAniso),
    configureTexture(cBmp, false, 8, maxAniso),
  ];
}

function buildCobblePair(maxAniso: number): [THREE.CanvasTexture, THREE.CanvasTexture] {
  const size = 512;
  const [cCol, ctxC] = makeCanvas(size);
  const [cBmp, ctxB] = makeCanvas(size);
  const rand = seededRand(303);

  // Dark mossy mortar base
  ctxC.fillStyle = '#474f4c';
  ctxC.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#2e2e2e';
  ctxB.fillRect(0, 0, size, size);

  const rows = 10;
  const cols = 8;
  const rh = size / rows;
  const cw = size / cols;

  for (let r = 0; r < rows; r++) {
    const shift = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * cw + shift + 3 + (rand() - 0.5) * 3;
      const y = r * rh + 3 + (rand() - 0.5) * 2;
      const w = cw - 6;
      const h = rh - 6;
      const tone = 112 + Math.floor(rand() * 54);
      const blueTint = Math.floor(rand() * 14);
      const warmTint = Math.floor(rand() * 10);

      ctxC.fillStyle = `rgb(${tone + warmTint},${tone + 4},${tone + blueTint})`;
      ctxC.beginPath();
      ctxC.roundRect(x, y, w, h, 8);
      ctxC.fill();

      const bh = 165 + Math.floor(rand() * 70);
      ctxB.fillStyle = `rgb(${bh},${bh},${bh})`;
      ctxB.beginPath();
      ctxB.roundRect(x + 1, y + 1, w - 2, h - 2, 8);
      ctxB.fill();
    }
  }

  // Soft fallen sakura petal flecks & stone grain
  for (let i = 0; i < 600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    if (i % 18 === 0) {
      ctxC.fillStyle = 'rgba(244, 172, 198, 0.55)';
      ctxC.fillRect(x, y, 4, 2.5);
    } else {
      ctxC.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.12)';
      ctxC.fillRect(x, y, 2, 2);
    }
  }

  return [
    configureTexture(cCol, true, 8, maxAniso),
    configureTexture(cBmp, false, 8, maxAniso),
  ];
}

function buildCompassPair(maxAniso: number): [THREE.CanvasTexture, THREE.CanvasTexture] {
  const size = 512;
  const [cCol, ctxC] = makeCanvas(size);
  const [cBmp, ctxB] = makeCanvas(size);
  const cx = size / 2;
  const cy = size / 2;

  ctxC.fillStyle = '#e7e2d5';
  ctxC.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#909090';
  ctxB.fillRect(0, 0, size, size);

  // Outer brass rings
  const drawRing = (r: number, lw: number, color: string, bump: string) => {
    ctxC.beginPath();
    ctxC.arc(cx, cy, r, 0, Math.PI * 2);
    ctxC.strokeStyle = color;
    ctxC.lineWidth = lw;
    ctxC.stroke();

    ctxB.beginPath();
    ctxB.arc(cx, cy, r, 0, Math.PI * 2);
    ctxB.strokeStyle = bump;
    ctxB.lineWidth = lw;
    ctxB.stroke();
  };

  drawRing(236, 16, '#b8892d', '#f0f0f0');
  drawRing(212, 5, '#1e293b', '#404040');
  drawRing(160, 8, '#c69a3b', '#e2e2e2');
  drawRing(68, 8, '#b8892d', '#e6e6e6');

  // Degree ticks
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const inner = i % 3 === 0 ? 186 : 198;
    ctxC.beginPath();
    ctxC.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctxC.lineTo(cx + Math.cos(a) * 210, cy + Math.sin(a) * 210);
    ctxC.strokeStyle = i % 9 === 0 ? '#9a6d1f' : '#475569';
    ctxC.lineWidth = i % 3 === 0 ? 4 : 2;
    ctxC.stroke();
  }

  // 8-point compass rose
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const len = i % 2 === 0 ? 195 : 135;
    const w = i % 2 === 0 ? 28 : 18;
    const leftA = a - Math.PI / 2;
    const rightA = a + Math.PI / 2;

    // Light half
    ctxC.beginPath();
    ctxC.moveTo(cx, cy);
    ctxC.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
    ctxC.lineTo(cx + Math.cos(leftA) * w, cy + Math.sin(leftA) * w);
    ctxC.closePath();
    ctxC.fillStyle = i % 2 === 0 ? '#d4a644' : '#64748b';
    ctxC.fill();

    // Dark half
    ctxC.beginPath();
    ctxC.moveTo(cx, cy);
    ctxC.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
    ctxC.lineTo(cx + Math.cos(rightA) * w, cy + Math.sin(rightA) * w);
    ctxC.closePath();
    ctxC.fillStyle = i % 2 === 0 ? '#8c6218' : '#334155';
    ctxC.fill();

    ctxB.beginPath();
    ctxB.moveTo(cx, cy);
    ctxB.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
    ctxB.lineTo(cx + Math.cos(leftA) * w, cy + Math.sin(leftA) * w);
    ctxB.closePath();
    ctxB.fillStyle = '#ffffff';
    ctxB.fill();
  }

  // Center medallion boss
  ctxC.beginPath();
  ctxC.arc(cx, cy, 34, 0, Math.PI * 2);
  ctxC.fillStyle = '#1e293b';
  ctxC.fill();
  ctxC.lineWidth = 6;
  ctxC.strokeStyle = '#d4a644';
  ctxC.stroke();

  return [
    configureTexture(cCol, true, 1, maxAniso),
    configureTexture(cBmp, false, 1, maxAniso),
  ];
}

function buildContactShadow(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128);
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  g.addColorStop(0, 'rgba(15, 23, 42, 0.72)');
  g.addColorStop(0.55, 'rgba(15, 23, 42, 0.34)');
  g.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTexturePack(renderer: THREE.WebGLRenderer): ProceduralTexturePack {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const [marbleMap, marbleBump] = buildMarblePair(maxAniso);
  const [sandstoneMap, sandstoneBump] = buildSandstonePair(maxAniso);
  const [cobbleMap, cobbleBump] = buildCobblePair(maxAniso);
  const [compassMap, compassBump] = buildCompassPair(maxAniso);
  const contactShadowMap = buildContactShadow();

  return {
    marbleMap,
    marbleBump,
    sandstoneMap,
    sandstoneBump,
    cobbleMap,
    cobbleBump,
    compassMap,
    compassBump,
    contactShadowMap,
    dispose: () => {
      marbleMap.dispose();
      marbleBump.dispose();
      sandstoneMap.dispose();
      sandstoneBump.dispose();
      cobbleMap.dispose();
      cobbleBump.dispose();
      compassMap.dispose();
      compassBump.dispose();
      contactShadowMap.dispose();
    },
  };
}

export function createNameplateTexture(name: string, isBot: boolean, isLocal: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 72;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 320, 72);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(10, 12, 300, 48);
  ctx.strokeStyle = isBot ? '#f59e0b' : isLocal ? '#38bdf8' : '#64748b';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 12, 300, 48);

  ctx.font = '700 22px "Inter", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f8fafc';
  const label = isBot ? `[BOT] ${name}` : name;
  ctx.fillText(label.slice(0, 18), 160, 36);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createPortalSignTexture(title: string, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 512, 16);
  ctx.fillRect(0, 112, 512, 16);
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 506, 122);

  ctx.font = '800 38px "Inter", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(title.toUpperCase(), 256, 65);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
