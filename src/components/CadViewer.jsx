import React, { useRef, useEffect, useState, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

/**
 * 3D CAD 模型查看器
 * 
 * 使用 Three.js 渲染从 opencascade.js 生成的几何体
 * 支持：轨道控制旋转/缩放、网格显示、坐标轴、尺寸标注
 */
export function CadViewer({ geometry, backgroundColor = '#1a1a2e', gridVisible = true, axesVisible = true }) {
  const containerRef = useRef(null);
  const rendererRef = useRef(null);
  const sceneRef = useRef(null);
  const cameraRef = useRef(null);
  const controlsRef = useRef(null);
  const meshRef = useRef(null);
  const animFrameRef = useRef(null);
  const [cameraInfo, setCameraInfo] = useState({ distance: 0, elevation: 0, azimuth: 0 });

  // 初始化 Three.js 场景
  useEffect(() => {
    if (!containerRef.current) return;

    const container = containerRef.current;
    const width = container.clientWidth;
    const height = container.clientHeight;

    // 渲染器
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // 场景
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(backgroundColor);
    scene.fog = new THREE.Fog(backgroundColor, 500, 2000);
    sceneRef.current = scene;

    // 相机
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 10000);
    camera.position.set(200, 150, 200);
    camera.lookAt(0, 0, 0);
    cameraRef.current = camera;

    // 轨道控制
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 20;
    controls.maxDistance = 2000;
    controls.target.set(0, 0, 0);
    controlsRef.current = controls;

    // 光照
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
    scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 1.0);
    directionalLight.position.set(100, 200, 100);
    directionalLight.castShadow = true;
    directionalLight.shadow.mapSize.width = 2048;
    directionalLight.shadow.mapSize.height = 2048;
    scene.add(directionalLight);

    const backLight = new THREE.DirectionalLight(0x4488ff, 0.3);
    backLight.position.set(-100, -50, -100);
    scene.add(backLight);

    // 网格
    const gridHelper = new THREE.GridHelper(500, 50, 0x444466, 0x333344);
    gridHelper.visible = gridVisible;
    scene.add(gridHelper);

    // 坐标轴
    const axesHelper = new THREE.AxesHelper(100);
    axesHelper.visible = axesVisible;
    scene.add(axesHelper);

    // 地面
    const groundGeo = new THREE.PlaneGeometry(1000, 1000);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x1a1a2e,
      roughness: 0.9,
      metalness: 0.0,
      transparent: true,
      opacity: 0.5,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.1;
    ground.receiveShadow = true;
    scene.add(ground);

    // 动画循环
    function animate() {
      animFrameRef.current = requestAnimationFrame(animate);
      controls.update();
      
      // 更新相机信息
      const dist = camera.position.distanceTo(controls.target);
      setCameraInfo({
        distance: dist.toFixed(0),
      });

      renderer.render(scene, camera);
    }
    animate();

    // 窗口缩放
    const handleResize = () => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    // 清理
    return () => {
      window.removeEventListener('resize', handleResize);
      cancelAnimationFrame(animFrameRef.current);
      controls.dispose();
      renderer.dispose();
      container.removeChild(renderer.domElement);
    };
  }, []); // 只在 mount 时初始化

  // 更新几何体
  useEffect(() => {
    if (!geometry || !sceneRef.current) return;

    const scene = sceneRef.current;

    // 移除旧模型
    if (meshRef.current) {
      scene.remove(meshRef.current);
      meshRef.current.traverse((child) => {
        if (child.isMesh) {
          child.geometry.dispose();
          child.material.dispose();
        }
      });
    }

    // 创建新模型
    const material = new THREE.MeshStandardMaterial({
      color: 0x3d85c6,
      roughness: 0.4,
      metalness: 0.3,
      side: THREE.DoubleSide,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    // 添加线框
    const wireframe = new THREE.LineSegments(
      new THREE.WireframeGeometry(geometry),
      new THREE.LineBasicMaterial({ color: 0x6699cc, opacity: 0.3, transparent: true })
    );
    mesh.add(wireframe);

    scene.add(mesh);
    meshRef.current = mesh;

    // 自动对准相机
    if (cameraRef.current && controlsRef.current) {
      geometry.computeBoundingBox();
      const box = geometry.boundingBox;
      const center = new THREE.Vector3();
      box.getCenter(center);
      const size = new THREE.Vector3();
      box.getSize(size);
      const maxDim = Math.max(size.x, size.y, size.z);
      const distance = maxDim * 2.5;

      cameraRef.current.position.set(
        center.x + distance * 0.7,
        center.y + distance * 0.5,
        center.z + distance * 0.7
      );
      controlsRef.current.target.copy(center);
      controlsRef.current.update();
    }
  }, [geometry]);

  // 重置视角
  const resetView = useCallback(() => {
    if (cameraRef.current && controlsRef.current) {
      cameraRef.current.position.set(200, 150, 200);
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
    }
  }, []);

  // 前视/右视/顶视
  const setView = useCallback((view) => {
    if (!cameraRef.current || !controlsRef.current) return;
    const d = parseFloat(cameraInfo.distance) || 300;
    switch (view) {
      case 'front':
        cameraRef.current.position.set(0, 0, d);
        break;
      case 'right':
        cameraRef.current.position.set(d, 0, 0);
        break;
      case 'top':
        cameraRef.current.position.set(0, d, 0.01);
        break;
      case 'iso':
        cameraRef.current.position.set(d * 0.7, d * 0.5, d * 0.7);
        break;
    }
    controlsRef.current.target.set(0, 0, 0);
    controlsRef.current.update();
  }, [cameraInfo.distance]);

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative' }}>
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
      
      {/* 工具栏 */}
      <div style={{
        position: 'absolute',
        bottom: 12,
        left: '50%',
        transform: 'translateX(-50%)',
        display: 'flex',
        gap: 6,
        background: 'rgba(0,0,0,0.6)',
        padding: '6px 12px',
        borderRadius: 8,
        backdropFilter: 'blur(8px)',
      }}>
        <ViewButton onClick={() => setView('front')} title="前视">前</ViewButton>
        <ViewButton onClick={() => setView('right')} title="右视">右</ViewButton>
        <ViewButton onClick={() => setView('top')} title="顶视">顶</ViewButton>
        <ViewButton onClick={() => setView('iso')} title="等轴测">ISO</ViewButton>
        <ViewButton onClick={resetView} title="重置视角">⟲</ViewButton>
        <span style={{ color: '#888', fontSize: 11, padding: '4px 8px' }}>
          {cameraInfo.distance}mm
        </span>
      </div>

      {/* 空状态 */}
      {!geometry && (
        <div style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          textAlign: 'center',
          color: '#666',
        }}>
          <div style={{ fontSize: 48, marginBottom: 12 }}>📐</div>
          <div style={{ fontSize: 16, fontWeight: 500 }}>输入描述生成 CAD 模型</div>
          <div style={{ fontSize: 13, marginTop: 6, color: '#555' }}>
            支持中文自然语言描述
          </div>
        </div>
      )}
    </div>
  );
}

function ViewButton({ children, onClick, title }) {
  return (
    <button
      onClick={onClick}
      title={title}
      style={{
        background: 'rgba(255,255,255,0.1)',
        border: '1px solid rgba(255,255,255,0.15)',
        color: '#ccc',
        borderRadius: 4,
        padding: '4px 10px',
        fontSize: 12,
        cursor: 'pointer',
        transition: 'all 0.15s',
      }}
      onMouseEnter={(e) => {
        e.target.style.background = 'rgba(255,255,255,0.2)';
        e.target.style.color = '#fff';
      }}
      onMouseLeave={(e) => {
        e.target.style.background = 'rgba(255,255,255,0.1)';
        e.target.style.color = '#ccc';
      }}
    >
      {children}
    </button>
  );
}
