/**
 * WASM CAD 引擎 - 基于 OpenCascade.js 的浏览器端 CAD 内核
 *
 * 架构：
 * - opencascade.js 作为 npm 依赖，Vite 处理 JS glue code 的打包
 * - WASM 二进制文件放在 public/ocjs/opencascade.wasm（从 node_modules 拷贝）
 * - 通过 locateFile 指向 public 目录的 WASM 文件
 * - 所有 CAD 建模操作在 WASM 中执行
 */

import * as THREE from 'three';

// ==================== OpenCascade.js 初始化 ====================

let oc = null;
let ocLoading = false;
let ocLoadPromise = null;

/**
 * 初始化 OpenCascade.js WASM 模块
 */
export async function initOpenCascade() {
  if (oc) return oc;
  if (ocLoading) return ocLoadPromise;

  ocLoading = true;
  ocLoadPromise = (async () => {
    try {
      // 更新加载状态
      const statusEl = document.getElementById('loading-status');
      if (statusEl) statusEl.textContent = '正在初始化 CAD 内核...';

      const { initOpenCascade: init } = await import('opencascade.js');
      
      if (statusEl) statusEl.textContent = '正在加载 WASM 模块 (约 63MB)...';
      
      // 检测是否在 Electron 环境中
      const isElectron = window.electronAPI?.getWasmFileName;
      
      if (isElectron) {
        // Electron: 从 app.asar.unpacked 通过 wasmfile:// 协议获取 WASM ArrayBuffer
        // initOpenCascade() 不接受参数，需要直接导入底层的 opencascade 模块
        const wasmFileName = await window.electronAPI.getWasmFileName();
        if (wasmFileName) {
          console.log('📦 Electron 环境：通过 wasmfile:// 协议加载 WASM:', wasmFileName);
          const wasmUrl = `wasmfile://dist/assets/${wasmFileName}`;
          const response = await fetch(wasmUrl);
          if (!response.ok) throw new Error(`WASM fetch failed: ${response.status}`);
          const wasmArrayBuffer = await response.arrayBuffer();
          console.log(`📦 WASM 下载完成，大小: ${(wasmArrayBuffer.byteLength / 1024 / 1024).toFixed(1)}MB`);
          
          // 直接导入底层的 opencascade 构造函数
          const opencascadeModule = (await import('opencascade.js/dist/opencascade.wasm.js')).default;
          oc = await new opencascadeModule({
            wasmBinary: wasmArrayBuffer,
          });
        } else {
          console.warn('⚠️ 未找到 WASM 文件名，使用默认路径');
          const { initOpenCascade: init } = await import('opencascade.js');
          oc = await init();
        }
      } else {
        // 浏览器 / Vite dev: 使用默认路径（Vite 自动处理）
        oc = await init();
      }
      
      if (statusEl) statusEl.textContent = 'CAD 引擎就绪！';
      console.log('✅ OpenCascade.js WASM 加载成功');
      return oc;
    } catch (error) {
      console.error('❌ OpenCascade.js WASM 加载失败:', error);
      const statusEl = document.getElementById('loading-status');
      if (statusEl) statusEl.textContent = 'CAD 引擎加载失败: ' + error.message;
      throw error;
    } finally {
      ocLoading = false;
    }
  })();

  return ocLoadPromise;
}

// ==================== CAD 操作封装 ====================

export class CadEngine {
  constructor() {
    this.oc = null;
    this.shapes = new Map();
    this.nextId = 1;
  }

  async init() {
    this.oc = await initOpenCascade();
    return this;
  }

  get isReady() {
    return this.oc !== null;
  }

  // ==================== 基础几何体 ====================

  createBox(width, height, depth) {
    const oc = this.oc;
    const box = new oc.BRepPrimAPI_MakeBox(width, height, depth).Shape();
    return this._registerShape(box);
  }

  createCylinder(radius, height) {
    const oc = this.oc;
    const axis = new oc.gp_Ax2(new oc.gp_Pnt(0, 0, 0), new oc.gp_Dir(0, 0, 1));
    const cyl = new oc.BRepPrimAPI_MakeCylinder(axis, radius, height).Shape();
    return this._registerShape(cyl);
  }

  createSphere(radius) {
    const oc = this.oc;
    const axis = new oc.gp_Ax2(new oc.gp_Pnt(0, 0, 0), new oc.gp_Dir(0, 0, 1));
    const sphere = new oc.BRepPrimAPI_MakeSphere(axis, radius).Shape();
    return this._registerShape(sphere);
  }

  createCone(radius1, radius2, height) {
    const oc = this.oc;
    const axis = new oc.gp_Ax2(new oc.gp_Pnt(0, 0, 0), new oc.gp_Dir(0, 0, 1));
    const cone = new oc.BRepPrimAPI_MakeCone(axis, radius1, radius2, height).Shape();
    return this._registerShape(cone);
  }

  // ==================== 布尔运算 ====================

  booleanUnion(id1, id2) {
    const oc = this.oc;
    const fuse = new oc.BRepAlgoAPI_Fuse(this.shapes.get(id1), this.shapes.get(id2));
    if (!fuse.IsDone()) throw new Error('布尔并集失败');
    return this._registerShape(fuse.Shape());
  }

  booleanCut(id1, id2) {
    const oc = this.oc;
    const cut = new oc.BRepAlgoAPI_Cut(this.shapes.get(id1), this.shapes.get(id2));
    if (!cut.IsDone()) throw new Error('布尔差集失败');
    return this._registerShape(cut.Shape());
  }

  booleanIntersect(id1, id2) {
    const oc = this.oc;
    const common = new oc.BRepAlgoAPI_Common(this.shapes.get(id1), this.shapes.get(id2));
    if (!common.IsDone()) throw new Error('布尔交集失败');
    return this._registerShape(common.Shape());
  }

  // ==================== 特征操作 ====================

  fillet(shapeId, radius) {
    const oc = this.oc;
    const shape = this.shapes.get(shapeId);
    const edges = this._getEdges(shape);
    const builder = new oc.BRepFilletAPI_MakeFillet(shape);
    for (const e of edges) builder.Add(radius, e);
    if (!builder.IsDone()) throw new Error('圆角失败');
    return this._registerShape(builder.Shape());
  }

  chamfer(shapeId, distance) {
    const oc = this.oc;
    const shape = this.shapes.get(shapeId);
    const edges = this._getEdges(shape);
    const builder = new oc.BRepFilletAPI_MakeChamfer(shape);
    for (const e of edges) builder.Add(distance, e);
    if (!builder.IsDone()) throw new Error('倒角失败');
    return this._registerShape(builder.Shape());
  }

  createHole(shapeId, x, y, z, radius, depth) {
    const oc = this.oc;
    const axis = new oc.gp_Ax2(new oc.gp_Pnt(x, y, z), new oc.gp_Dir(0, 0, 1));
    const hole = new oc.BRepPrimAPI_MakeCylinder(axis, radius, depth).Shape();
    const holeId = this._registerShape(hole);
    return this.booleanCut(shapeId, holeId);
  }

  // ==================== 位置变换 ====================

  translate(shapeId, dx, dy, dz) {
    const oc = this.oc;
    const shape = this.shapes.get(shapeId);
    const transform = new oc.gp_Trsf();
    transform.SetTranslation(new oc.gp_Vec(dx, dy, dz));
    const loc = new oc.TopLoc_Location(transform);
    const moved = new oc.TopoDS_Shape();
    moved.Assign(shape);
    moved.Move(loc);
    return this._registerShape(moved);
  }

  // ==================== 导出 ====================

  exportSTEP(shapeId) {
    const oc = this.oc;
    const shape = this.shapes.get(shapeId);
    const writer = new oc.STEPControl_Writer();
    writer.Transfer(shape, oc.STEPControl_StepModelType.STEPControl_AsIs, true, new oc.Message_ProgressRange());
    writer.Write('model.step');
    const content = oc.FS.readFile('/model.step', { encoding: 'utf-8' });
    oc.FS.unlink('/model.step');
    return content;
  }

  exportSTL(shapeId) {
    const oc = this.oc;
    const shape = this.shapes.get(shapeId);
    const params = new oc.IMeshTools_Parameters();
    params.Deflection = 0.1;
    params.Angle = 0.5;
    new oc.BRepMesh_IncrementalMesh(shape, params);
    const writer = new oc.StlAPI_Writer();
    writer.Write(shape, 'model.stl');
    const content = oc.FS.readFile('/model.stl', { encoding: 'utf-8' });
    oc.FS.unlink('/model.stl');
    return content;
  }

  // ==================== Three.js 网格转换 ====================

  toThreeMesh(shapeId, { linearDeflection = 0.1, angularDeflection = 0.5 } = {}) {
    const oc = this.oc;
    const shape = this.shapes.get(shapeId);

    const params = new oc.IMeshTools_Parameters();
    params.Deflection = linearDeflection;
    params.Angle = angularDeflection;
    new oc.BRepMesh_IncrementalMesh(shape, params);

    const vertices = [];
    const indices = [];
    const faceExplorer = new oc.TopExp_Explorer(shape, oc.TopAbs_ShapeEnum.TopAbs_FACE);
    let offset = 0;

    while (faceExplorer.More()) {
      const face = oc.TopoDS.Face_1(faceExplorer.Current());
      const triangulation = oc.BRep_Tool.Triangulation(face, new oc.TopLoc_Location());
      if (triangulation.IsNull()) { faceExplorer.Next(); continue; }

      const tri = triangulation.get();
      const nbNodes = tri.NbNodes();
      const nbTriangles = tri.NbTriangles();

      for (let i = 1; i <= nbNodes; i++) {
        const p = tri.Node(i);
        vertices.push(p.X(), p.Y(), p.Z());
      }
      for (let i = 1; i <= nbTriangles; i++) {
        const t = tri.Triangle(i);
        indices.push(t.Value(1) - 1 + offset, t.Value(2) - 1 + offset, t.Value(3) - 1 + offset);
      }
      offset += nbNodes;
      faceExplorer.Next();
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  }

  // ==================== 内部方法 ====================

  _registerShape(shape) {
    const id = `shape_${this.nextId++}`;
    this.shapes.set(id, shape);
    return id;
  }

  _getEdges(shape) {
    const oc = this.oc;
    const edges = [];
    const explorer = new oc.TopExp_Explorer(shape, oc.TopAbs_ShapeEnum.TopAbs_EDGE);
    while (explorer.More()) {
      edges.push(oc.TopoDS.Edge_1(explorer.Current()));
      explorer.Next();
    }
    return edges;
  }

  dispose() {
    this.shapes.clear();
  }
}

// ==================== build123d 代码转译器 ====================

export class Build123dTranspiler {
  constructor(cadEngine) {
    this.engine = cadEngine;
    this.variables = {};
  }

  async execute(code) {
    this.variables = {};
    const lines = code.split('\n');

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('import ')) continue;

      const augMatch = trimmed.match(/^(\w+)\s*([+\-])=\s*(.+)$/);
      if (augMatch) {
        const [, varName, op, expr] = augMatch;
        const rightId = this._evaluate(expr.trim());
        if (op === '+') {
          this.variables[varName] = this.engine.booleanUnion(this.variables[varName], rightId);
        } else {
          this.variables[varName] = this.engine.booleanCut(this.variables[varName], rightId);
        }
        continue;
      }

      const assignMatch = trimmed.match(/^(\w+)\s*=\s*(.+)$/);
      if (assignMatch) {
        const [, varName, expr] = assignMatch;
        this.variables[varName] = this._evaluate(expr.trim());
        continue;
      }
    }

    return this.variables['result'] || null;
  }

  _evaluate(expr) {
    const posMatch = expr.match(/b3d\.Pos\(\(([^)]+)\)\)\s*\*\s*(\w+)/);
    if (posMatch) {
      const [dx, dy, dz] = posMatch[1].split(',').map(s => parseFloat(s.trim()));
      const varName = posMatch[2];
      if (this.variables[varName]) {
        return this.engine.translate(this.variables[varName], dx, dy, dz);
      }
    }

    let match = expr.match(/b3d\.Box\(([^)]+)\)/);
    if (match) {
      const vals = match[1].split(',').map(s => parseFloat(s.trim()));
      return this.engine.createBox(vals[0] || 100, vals[1] || 100, vals[2] || 50);
    }

    match = expr.match(/b3d\.Cylinder\(([^)]+)\)/);
    if (match) {
      const params = this._parseKwargs(match[1]);
      return this.engine.createCylinder(params.radius || 25, params.height || 50);
    }

    match = expr.match(/b3d\.Sphere\(([^)]+)\)/);
    if (match) {
      const params = this._parseKwargs(match[1]);
      return this.engine.createSphere(params.radius || 50);
    }

    match = expr.match(/b3d\.Cone\(([^)]+)\)/);
    if (match) {
      const params = this._parseKwargs(match[1]);
      return this.engine.createCone(params.radius1 || 20, params.radius2 || 10, params.height || 50);
    }

    if (this.variables[expr]) return this.variables[expr];

    throw new Error(`无法解析表达式: ${expr}`);
  }

  _parseKwargs(str) {
    const result = {};
    for (const pair of str.split(',')) {
      const [k, v] = pair.split('=').map(s => s.trim());
      if (k && v) result[k] = parseFloat(v);
    }
    return result;
  }
}

// ==================== 单例 ====================

let engineInstance = null;

export async function getCadEngine() {
  if (!engineInstance) {
    engineInstance = new CadEngine();
    await engineInstance.init();
  }
  return engineInstance;
}
