// scenes/registry.js — 场景注册表 + 场景管理器（构建 / 缓存 / 卸载 / 切换）。接口说明见 scenes/README.md。
// 新增一个场景：写 scenes/<id>.js（照 space.js 的样子导出），再在 SCENE_IDS 里加上 id —— 别的地方都不用动。
import * as THREE from 'three';
import { setTone } from '../tone.js';
import { disposeTree, slicer } from './kit.js';

// 顺序 = S 键循环顺序 = 切换器里的排列顺序
export const SCENE_IDS = ['neon', 'day', 'space', 'sky', 'ink', 'trading', 'genelab', 'studio'];   // studio = 游戏工作室 Dodo Interactive 的 Game Studio；trading = 金融团队 Dodo Capital 的交易大厅；genelab = 基因团队 Dodo Genomics 的基因实验室（团队包见 teams/）
const LOAD = id => import(`./${id}.js`).then(m => m.default);

export async function loadScenes() {
  const mods = await Promise.all(SCENE_IDS.map(id => LOAD(id).catch(e => { console.error('scene load failed', id, e); return null; })));
  const out = {}; mods.forEach((m, i) => { if (m) out[SCENE_IDS[i]] = m; }); return out;
}

// deps：{ R, scene, cam, rightWall, applyLook(look), onSwap(entry, prevEntry), cap }
//   cap：最多同时留在显存里的场景数（含当前）。超了就把最久没用的那个整棵 dispose。
export function createSceneManager(mods, deps) {
  const cache = new Map();   // id → { id, mod, root, res, used }
  const building = new Map();
  let cur = null;
  const cap = deps.cap ?? 3;

  async function ensure(id, { fast = false } = {}) {
    if (cache.has(id)) return cache.get(id);
    if (building.has(id)) return building.get(id);
    const mod = mods[id]; if (!mod) throw new Error('unknown scene ' + id);
    const p = (async () => {
      const t0 = performance.now(), root = new THREE.Group(); root.name = 'scene:' + id;
      const step = fast ? async () => {} : slicer(8);
      const res = await mod.build({ THREE, root, step, rightWall: deps.rightWall, R: deps.R, cam: deps.cam, scene: deps.scene }) || {};
      // 贴图提前传到显卡、着色器提前编译（并行编译，不卡帧），切换那一帧就只剩"挂上去"
      const texs = new Set(); root.traverse(o => { const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []; for (const m of ms) { for (const k in m) if (m[k]?.isTexture) texs.add(m[k]); if (m.uniforms) for (const k in m.uniforms) { const v = m.uniforms[k]?.value; if (v?.isTexture) texs.add(v); } } });
      for (const t of texs) { if (t.isCanvasTexture || t.isDataTexture || t.image) { deps.R.initTexture(t); await step(); } }
      if (!fast) {
        try { await deps.R.compileAsync(root, deps.cam, deps.scene); } catch (e) { console.warn('compileAsync', e); }
        // 预热：空闲时把它在一张 64×36 的离屏小图上画一遍（几何上传显存、阴影着色器编译都在这时做掉），真切过去那一帧就不卡
        await new Promise(r => (window.requestIdleCallback ? requestIdleCallback(r, { timeout: 200 }) : setTimeout(r, 30)));
        try { deps.warm?.(root); } catch (e) { console.warn('warm', e); }
      }
      const e = { id, mod, root, res, used: performance.now(), buildMs: Math.round(performance.now() - t0) };
      cache.set(id, e); building.delete(id); evict();
      return e;
    })();
    building.set(id, p);
    return p;
  }
  function evict() {
    while (cache.size > cap) {
      let old = null; for (const e of cache.values()) if (e !== cur && (!old || e.used < old.used)) old = e;
      if (!old) break;
      try { old.res.dispose?.(); } catch (e) { console.warn(e); }
      disposeTree(old.root); cache.delete(old.id);
    }
  }
  // 立刻换上（同步）：外壳挂到场景里、灯光色调、功能层调子、化身、UI 配色
  function activate(e) {
    const prev = cur;
    if (prev && prev !== e) { deps.scene.remove(prev.root); try { prev.res.deactivate?.(); } catch (err) { console.warn(err); } }
    cur = e; e.used = performance.now();
    if (e.root.parent !== deps.scene) deps.scene.add(e.root);
    setTone(e.mod.tone || 'dark');
    deps.applyLook(e.mod.look || {}, e);
    try { e.res.activate?.(); } catch (err) { console.warn(err); }
    deps.onSwap(e, prev);
    evict();
  }
  // 空闲时把 S 键下一个 / 上一个场景提前搭好（这样按 S 永远是"已缓存"的瞬切）
  // ids()：当前团队能用的场景（团队包 scenes；S 键只在这几个之间轮换）；extra：另外想提前搭好的（别的团队的默认场景，切团队也是瞬切）
  const IDS = () => { const L = deps.ids?.() || SCENE_IDS; return L.filter(id => mods[id]); };
  function prefetch(extra = []) {
    if (!cur) return; const L = IDS(), i = L.indexOf(cur.id), n = L.length;
    const want = [...(i >= 0 && n > 1 ? [L[(i + 1) % n], L[(i + n - 1) % n]] : []), ...extra].filter((id, j, a) => id !== cur.id && mods[id] && a.indexOf(id) === j);
    let k = 0; const next = () => { const id = want[k++]; if (!id) return; ensure(id).then(() => setTimeout(next, 300)).catch(e => console.warn('prefetch', id, e)); };
    (window.requestIdleCallback || (f => setTimeout(f, 400)))(next, { timeout: 2500 });
  }
  return {
    ensure, activate, prefetch, evict,
    get cur() { return cur; }, get cache() { return cache; }, mods,
    next(d = 1) { const L = IDS(), i = L.indexOf(cur?.id), n = L.length; if (!n) return cur?.id; for (let k = 1; k <= n; k++) { const id = L[((i < 0 ? 0 : i) + d * k + n * 9) % n]; if (mods[id]) return id; } return cur?.id; },
    update(t, dt, env) { if (cur?.res.update) cur.res.update(t, dt, env); },
    emit(name, data, env) { try { cur?.res.onEvent?.(name, data, env); } catch (e) { console.warn(e); } },
  };
}
