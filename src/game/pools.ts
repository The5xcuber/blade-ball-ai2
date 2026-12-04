import * as THREE from 'three';

interface ShockwaveItem {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  age: number;
  maxAge: number;
  maxScale: number;
}

interface SparkItem {
  active: boolean;
  age: number;
  maxAge: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  scale: number;
  r: number;
  g: number;
  b: number;
}

interface TrailItem {
  active: boolean;
  age: number;
  maxAge: number;
  x: number;
  y: number;
  z: number;
  scale: number;
  r: number;
  g: number;
  b: number;
}

/**
 * High-FPS Zero-Allocation Object Pool for shockwave rings, spark bursts, and ball trail nodes.
 */
export class VfxPools {
  public readonly group = new THREE.Group();

  private readonly shockwaves: ShockwaveItem[] = [];
  private readonly sparks: SparkItem[] = [];
  private readonly trails: TrailItem[] = [];

  private readonly sparkMesh: THREE.InstancedMesh;
  private readonly trailMesh: THREE.InstancedMesh;
  private readonly dummy = new THREE.Object3D();
  private readonly tmpColor = new THREE.Color();

  private sparkCursor = 0;
  private trailCursor = 0;

  constructor() {
    // 1. Pooled shockwave rings (18 pre-allocated)
    const ringGeo = new THREE.TorusGeometry(1.0, 0.08, 8, 32);
    for (let i = 0; i < 18; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.shockwaves.push({
        mesh,
        mat,
        active: false,
        age: 0,
        maxAge: 0.45,
        maxScale: 5,
      });
    }

    // 2. Pooled spark particles (240 pre-allocated InstancedMesh)
    const sparkCount = 240;
    const sparkGeo = new THREE.OctahedronGeometry(0.16, 0);
    const sparkMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    this.sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, sparkCount);
    this.sparkMesh.frustumCulled = false;
    this.group.add(this.sparkMesh);
    for (let i = 0; i < sparkCount; i++) {
      this.sparks.push({
        active: false,
        age: 0,
        maxAge: 0.4,
        x: 0,
        y: -500,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        scale: 0,
        r: 1,
        g: 1,
        b: 1,
      });
      this.dummy.position.set(0, -500, 0);
      this.dummy.scale.setScalar(0.0001);
      this.dummy.updateMatrix();
      this.sparkMesh.setMatrixAt(i, this.dummy.matrix);
      this.sparkMesh.setColorAt(i, this.tmpColor.setRGB(1, 1, 1));
    }
    this.sparkMesh.instanceMatrix.needsUpdate = true;
    if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;

    // 3. Pooled ball trail nodes (32 pre-allocated InstancedMesh)
    const trailCount = 32;
    const trailGeo = new THREE.SphereGeometry(0.45, 10, 10);
    const trailMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.trailMesh = new THREE.InstancedMesh(trailGeo, trailMat, trailCount);
    this.trailMesh.frustumCulled = false;
    this.group.add(this.trailMesh);
    for (let i = 0; i < trailCount; i++) {
      this.trails.push({
        active: false,
        age: 0,
        maxAge: 0.28,
        x: 0,
        y: -500,
        z: 0,
        scale: 0,
        r: 1,
        g: 0.4,
        b: 0.2,
      });
      this.dummy.position.set(0, -500, 0);
      this.dummy.scale.setScalar(0.0001);
      this.dummy.updateMatrix();
      this.trailMesh.setMatrixAt(i, this.dummy.matrix);
      this.trailMesh.setColorAt(i, this.tmpColor.setRGB(1, 0.4, 0.2));
    }
    this.trailMesh.instanceMatrix.needsUpdate = true;
    if (this.trailMesh.instanceColor) this.trailMesh.instanceColor.needsUpdate = true;
  }

  public spawnShockwave(
    x: number,
    y: number,
    z: number,
    colorHex: string,
    maxScale = 5.5,
    maxAge = 0.42,
    flat = false
  ): void {
    for (let i = 0; i < this.shockwaves.length; i++) {
      const s = this.shockwaves[i];
      if (!s.active) {
        s.active = true;
        s.age = 0;
        s.maxAge = maxAge;
        s.maxScale = maxScale;
        s.mat.color.set(colorHex);
        s.mat.opacity = 0.9;
        s.mesh.position.set(x, y, z);
        s.mesh.rotation.set(flat ? Math.PI / 2 : Math.random() * Math.PI, Math.random() * Math.PI, 0);
        s.mesh.scale.setScalar(0.4);
        s.mesh.visible = true;
        return;
      }
    }
  }

  public spawnSparks(
    x: number,
    y: number,
    z: number,
    colorHex: string,
    count = 16,
    speed = 11
  ): void {
    this.tmpColor.set(colorHex);
    for (let i = 0; i < count; i++) {
      const item = this.sparks[this.sparkCursor];
      this.sparkCursor = (this.sparkCursor + 1) % this.sparks.length;
      const theta = Math.random() * Math.PI * 2;
      const phi = (Math.random() - 0.25) * Math.PI;
      const spd = speed * (0.45 + Math.random() * 0.75);
      item.active = true;
      item.age = 0;
      item.maxAge = 0.28 + Math.random() * 0.26;
      item.x = x;
      item.y = y;
      item.z = z;
      item.vx = Math.cos(theta) * Math.cos(phi) * spd;
      item.vy = Math.abs(Math.sin(phi)) * spd + 2.2;
      item.vz = Math.sin(theta) * Math.cos(phi) * spd;
      item.scale = 0.7 + Math.random() * 0.75;
      item.r = this.tmpColor.r;
      item.g = this.tmpColor.g;
      item.b = this.tmpColor.b;
    }
  }

  public spawnTrailNode(x: number, y: number, z: number, colorHex: string, scale = 0.85): void {
    this.tmpColor.set(colorHex);
    const item = this.trails[this.trailCursor];
    this.trailCursor = (this.trailCursor + 1) % this.trails.length;
    item.active = true;
    item.age = 0;
    item.maxAge = 0.24;
    item.x = x;
    item.y = y;
    item.z = z;
    item.scale = scale;
    item.r = this.tmpColor.r;
    item.g = this.tmpColor.g;
    item.b = this.tmpColor.b;
  }

  public clearAll(): void {
    for (let i = 0; i < this.shockwaves.length; i++) {
      this.shockwaves[i].active = false;
      this.shockwaves[i].mesh.visible = false;
    }
    for (let i = 0; i < this.sparks.length; i++) {
      this.sparks[i].active = false;
      this.dummy.position.set(0, -500, 0);
      this.dummy.scale.setScalar(0.0001);
      this.dummy.updateMatrix();
      this.sparkMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.sparkMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < this.trails.length; i++) {
      this.trails[i].active = false;
      this.dummy.position.set(0, -500, 0);
      this.dummy.scale.setScalar(0.0001);
      this.dummy.updateMatrix();
      this.trailMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.trailMesh.instanceMatrix.needsUpdate = true;
  }

  public update(dt: number): void {
    // Update shockwaves
    for (let i = 0; i < this.shockwaves.length; i++) {
      const s = this.shockwaves[i];
      if (!s.active) continue;
      s.age += dt;
      const t = s.age / s.maxAge;
      if (t >= 1) {
        s.active = false;
        s.mesh.visible = false;
      } else {
        const ease = 1 - Math.pow(1 - t, 2.4);
        s.mesh.scale.setScalar(0.4 + ease * s.maxScale);
        s.mat.opacity = (1 - t) * 0.88;
      }
    }

    // Update sparks in-place (zero allocation)
    let sparkDirty = false;
    for (let i = 0; i < this.sparks.length; i++) {
      const p = this.sparks[i];
      if (!p.active) continue;
      sparkDirty = true;
      p.age += dt;
      const t = p.age / p.maxAge;
      if (t >= 1) {
        p.active = false;
        this.dummy.position.set(0, -500, 0);
        this.dummy.scale.setScalar(0.0001);
        this.dummy.updateMatrix();
        this.sparkMesh.setMatrixAt(i, this.dummy.matrix);
      } else {
        p.vy -= 18 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        const sc = Math.max(0.001, p.scale * (1 - t));
        this.dummy.position.set(p.x, p.y, p.z);
        this.dummy.rotation.set(p.age * 9, p.age * 6, 0);
        this.dummy.scale.setScalar(sc);
        this.dummy.updateMatrix();
        this.sparkMesh.setMatrixAt(i, this.dummy.matrix);
        this.sparkMesh.setColorAt(i, this.tmpColor.setRGB(p.r, p.g, p.b));
      }
    }
    if (sparkDirty) {
      this.sparkMesh.instanceMatrix.needsUpdate = true;
      if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;
    }

    // Update ball trail nodes
    let trailDirty = false;
    for (let i = 0; i < this.trails.length; i++) {
      const n = this.trails[i];
      if (!n.active) continue;
      trailDirty = true;
      n.age += dt;
      const t = n.age / n.maxAge;
      if (t >= 1) {
        n.active = false;
        this.dummy.position.set(0, -500, 0);
        this.dummy.scale.setScalar(0.0001);
        this.dummy.updateMatrix();
        this.trailMesh.setMatrixAt(i, this.dummy.matrix);
      } else {
        const sc = Math.max(0.001, n.scale * (1 - t));
        this.dummy.position.set(n.x, n.y, n.z);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.setScalar(sc);
        this.dummy.updateMatrix();
        this.trailMesh.setMatrixAt(i, this.dummy.matrix);
        this.trailMesh.setColorAt(i, this.tmpColor.setRGB(n.r, n.g, n.b));
      }
    }
    if (trailDirty) {
      this.trailMesh.instanceMatrix.needsUpdate = true;
      if (this.trailMesh.instanceColor) this.trailMesh.instanceColor.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.sparkMesh.geometry.dispose();
    (this.sparkMesh.material as THREE.Material).dispose();
    this.trailMesh.geometry.dispose();
    (this.trailMesh.material as THREE.Material).dispose();
    this.shockwaves.forEach((s) => {
      s.mesh.geometry.dispose();
      s.mat.dispose();
    });
  }
}
