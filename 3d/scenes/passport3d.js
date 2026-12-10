// scenes/passport3d.js — 桌角那本小护照（属于功能层，所有场景都在）：切到一个新场景时翻开、盖章、合上。
import * as THREE from 'three';

export function makePassport3D(parent, { pos = [-2.62, .625, 6.62], ry = .35 } = {}) {
  const g = new THREE.Group(); g.position.set(...pos); g.rotation.y = ry; parent.add(g);
  const W = .3, H = .42, T = .014;
  const navy = new THREE.MeshStandardMaterial({ color: '#1d2a52', roughness: .55 });
  const gold = new THREE.MeshStandardMaterial({ color: '#d8b060', roughness: .35, metalness: .6 });
  const pageCv = document.createElement('canvas'); pageCv.width = 256; pageCv.height = 360;
  const pageTex = new THREE.CanvasTexture(pageCv); pageTex.colorSpace = THREE.SRGBColorSpace; pageTex.anisotropy = 4;
  const pageM = new THREE.MeshStandardMaterial({ map: pageTex, roughness: .9, emissive: '#ffffff', emissiveMap: pageTex, emissiveIntensity: .18 });
  // 底：封底 + 纸芯（书脊在 -x 边）
  const back = new THREE.Mesh(new THREE.BoxGeometry(W, T, H), navy); back.position.set(W / 2, T / 2, 0); back.castShadow = back.receiveShadow = true; g.add(back);
  const paper = new THREE.Mesh(new THREE.BoxGeometry(W - .012, T * 1.6, H - .012), new THREE.MeshStandardMaterial({ color: '#f2ead6', roughness: .9 })); paper.position.set(W / 2, T * 1.8, 0); g.add(paper);
  const page = new THREE.Mesh(new THREE.PlaneGeometry(W - .02, H - .02), pageM); page.rotation.x = -Math.PI / 2; page.position.set(W / 2, T * 2.65, 0); g.add(page);
  // 封面：绕书脊转（铰链在 x=0）
  const hinge = new THREE.Group(); hinge.position.set(0, T * 3, 0); g.add(hinge);
  const cover = new THREE.Mesh(new THREE.BoxGeometry(W, T, H), navy); cover.position.set(W / 2, T / 2, 0); cover.castShadow = true; hinge.add(cover);
  const crest = new THREE.Mesh(new THREE.TorusGeometry(.055, .008, 6, 24), gold); crest.rotation.x = -Math.PI / 2; crest.position.set(W / 2, T + .002, -.03); hinge.add(crest);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(.16, .003, .014), gold); bar.position.set(W / 2, T + .002, .09); hinge.add(bar);
  let anim = null;
  function drawPage(stamps, fresh, u = 1) {
    const c = pageCv.getContext('2d'), w = pageCv.width, h = pageCv.height;
    c.fillStyle = '#f6eedc'; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(120,100,70,.18)'; c.lineWidth = 1; for (let y = 30; y < h; y += 22) { c.beginPath(); c.moveTo(10, y); c.lineTo(w - 10, y); c.stroke(); }
    c.fillStyle = '#7a6440'; c.font = '700 15px "Avenir Next Condensed",sans-serif'; c.fillText('VISAS · STAMPS', 14, 22);
    stamps.forEach((s, i) => { const x = 14 + (i % 2) * 118, y = 34 + Math.floor(i / 2) * 104, sz = 108; if (s.id === fresh) { const k = 1 + (1 - u) * 1.2; c.save(); c.globalAlpha = Math.min(1, u * 1.6); c.translate(x + sz / 2, y + sz / 2); c.scale(k, k); c.drawImage(s.cv, -sz / 2, -sz / 2, sz, sz); c.restore(); } else c.drawImage(s.cv, x, y, sz, sz); });
    pageTex.needsUpdate = true;
  }
  return {
    g,
    // stamps：[{ id, cv }]（已集到的，按顺序）；fresh：刚盖的那个 id
    open(t, stamps, fresh) { anim = { t0: t, stamps, fresh, drawn: -1 }; drawPage(stamps, fresh, 0); },
    show(stamps) { drawPage(stamps, null); },
    update(t) {
      if (!anim) { hinge.rotation.z = 0; return; }
      const e = t - anim.t0, open = e < .45 ? e / .45 : e < 3.6 ? 1 : Math.max(0, 1 - (e - 3.6) / .5);
      const s = open * open * (3 - 2 * open); hinge.rotation.z = s * 2.95; g.position.y = pos[1] + Math.sin(Math.min(1, e / .3) * Math.PI) * .03 * (e < .3 ? 1 : 0);
      const u = Math.min(1, Math.max(0, (e - .55) / .35)), q = Math.round(u * 12); if (q !== anim.drawn) { anim.drawn = q; drawPage(anim.stamps, anim.fresh, u); }
      if (e > 4.2) anim = null;
    },
  };
}
