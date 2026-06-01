import React, { useState, useCallback, useRef, useEffect } from 'react';
import { CadViewer } from './components/CadViewer';
import { generateCadCode, validateCode } from './cad/generator';
import { getCadEngine, Build123dTranspiler } from './cad/engine';
import './App.css';

// ==================== 示例模板 ====================
const EXAMPLES = [
  { label: '矩形校准块', prompt: '创建一个 100x60x20mm 的矩形块，带有 4 个 8mm 通孔' },
  { label: '圆法兰', prompt: '生成一个直径 80mm，厚 10mm 的圆法兰，中心有 30mm 通孔' },
  { label: 'L 形支架', prompt: '创建一个 L 形支架，带有安装孔和加强筋' },
  { label: '电子外壳', prompt: '创建一个带有安装柱的电子外壳' },
  { label: '简单方块', prompt: '创建一个 50x50x50mm 的立方体' },
  { label: '圆柱体', prompt: '创建一个半径 25mm，高 50mm 的圆柱体' },
];

function App() {
  // 状态
  const [prompt, setPrompt] = useState('');
  const [generatedCode, setGeneratedCode] = useState('');
  const [geometry, setGeometry] = useState(null);
  const [loading, setLoading] = useState(false);
  const [engineReady, setEngineReady] = useState(false);
  const [engineLoading, setEngineLoading] = useState(false);
  const [error, setError] = useState(null);
  const [history, setHistory] = useState([]);
  const [activeTab, setActiveTab] = useState('generate'); // generate | code | settings
  const [settings, setSettings] = useState({
    provider: 'offline',
    apiKey: '',
    model: 'gpt-4',
    baseUrl: 'https://api.openai.com/v1',
  });
  const [exportStatus, setExportStatus] = useState(null);
  const [currentShapeId, setCurrentShapeId] = useState(null);
  const engineRef = useRef(null);

  // 初始化 CAD 引擎
  useEffect(() => {
    (async () => {
      setEngineLoading(true);
      try {
        const engine = await getCadEngine();
        engineRef.current = engine;
        setEngineReady(true);
      } catch (err) {
        setError(`CAD 引擎加载失败: ${err.message}`);
      } finally {
        setEngineLoading(false);
      }
    })();
  }, []);

  // 加载设置
  useEffect(() => {
    if (window.electronAPI) {
      window.electronAPI.storeGet('settings').then((saved) => {
        if (saved) setSettings((prev) => ({ ...prev, ...saved }));
      });
    }
  }, []);

  // 保存设置
  useEffect(() => {
    if (window.electronAPI) {
      window.electronAPI.storeSet('settings', settings);
    }
  }, [settings]);

  // 生成 CAD 模型
  const handleGenerate = useCallback(async () => {
    if (!prompt.trim() || loading) return;
    setLoading(true);
    setError(null);
    setExportStatus(null);

    try {
      // 1. AI 生成 build123d 代码
      const { code, modelId } = await generateCadCode(prompt, settings);
      setGeneratedCode(code);

      // 2. 验证代码
      const validation = validateCode(code);
      if (!validation.valid) {
        setError(`代码验证失败: ${validation.errors.join(', ')}`);
        return;
      }

      // 3. 在 WASM 引擎中执行代码
      if (engineRef.current) {
        const transpiler = new Build123dTranspiler(engineRef.current);
        const shapeId = await transpiler.execute(code);
        setCurrentShapeId(shapeId);

        // 4. 转换为 Three.js 几何体
        const threeGeometry = engineRef.current.toThreeMesh(shapeId);
        setGeometry(threeGeometry);
      } else {
        setError('CAD 引擎未就绪');
        return;
      }

      // 5. 记录历史
      setHistory((prev) => [
        { id: modelId, prompt, code, timestamp: Date.now() },
        ...prev.slice(0, 19),
      ]);
    } catch (err) {
      setError(`生成失败: ${err.message}`);
      console.error('CAD 生成错误:', err);
    } finally {
      setLoading(false);
    }
  }, [prompt, loading, settings]);

  // 导出模型
  const handleExport = useCallback(async (format) => {
    if (!engineRef.current || !currentShapeId) return;
    setExportStatus(`正在导出 ${format.toUpperCase()}...`);

    try {
      let content;
      let filename;

      switch (format) {
        case 'step': {
          content = engineRef.current.exportSTEP(currentShapeId);
          filename = `model_${Date.now()}.step`;
          break;
        }
        case 'stl': {
          content = engineRef.current.exportSTL(currentShapeId);
          filename = `model_${Date.now()}.stl`;
          break;
        }
        default:
          throw new Error(`不支持的格式: ${format}`);
      }

      if (window.electronAPI) {
        const result = await window.electronAPI.saveFile(content, filename, format);
        if (result.success) {
          setExportStatus(`✅ 已导出到: ${result.path}`);
        }
      } else {
        // 浏览器回退：下载文件
        const blob = new Blob([content], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
        setExportStatus(`✅ 已下载: ${filename}`);
      }
    } catch (err) {
      setExportStatus(`❌ 导出失败: ${err.message}`);
    }
  }, [currentShapeId]);

  // 从历史记录加载
  const loadFromHistory = useCallback((item) => {
    setPrompt(item.prompt);
    setGeneratedCode(item.code);
  }, []);

  return (
    <div className="app">
      {/* 标题栏 */}
      <header className="app-header">
        <div className="header-left">
          <span className="app-logo">📐</span>
          <h1>学霸帝 <span className="accent">Text-to-CAD</span></h1>
        </div>
        <div className="header-right">
          <EngineStatus ready={engineReady} loading={engineLoading} />
          <button className="header-btn" onClick={() => setActiveTab('settings')} title="设置">
            ⚙️
          </button>
        </div>
      </header>

      <div className="app-body">
        {/* 左侧面板 */}
        <aside className="sidebar">
          {/* Tab 切换 */}
          <div className="tab-bar">
            <button
              className={`tab ${activeTab === 'generate' ? 'active' : ''}`}
              onClick={() => setActiveTab('generate')}
            >
              生成
            </button>
            <button
              className={`tab ${activeTab === 'code' ? 'active' : ''}`}
              onClick={() => setActiveTab('code')}
            >
              代码
            </button>
            <button
              className={`tab ${activeTab === 'settings' ? 'active' : ''}`}
              onClick={() => setActiveTab('settings')}
            >
              设置
            </button>
          </div>

          {/* 生成面板 */}
          {activeTab === 'generate' && (
            <div className="panel">
              <div className="prompt-section">
                <label className="field-label">描述您想要的 CAD 模型</label>
                <textarea
                  className="prompt-input"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="例如：创建一个 100x60x20mm 的矩形块，带有 4 个 8mm 通孔..."
                  rows={5}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                      handleGenerate();
                    }
                  }}
                />
                <button
                  className="generate-btn"
                  onClick={handleGenerate}
                  disabled={loading || !prompt.trim()}
                >
                  {loading ? (
                    <>
                      <span className="spinner" /> 生成中...
                    </>
                  ) : (
                    '🚀 生成 CAD 模型'
                  )}
                </button>
                <div className="shortcut-hint">⌘+Enter 快速生成</div>
              </div>

              {/* 示例模板 */}
              <div className="examples-section">
                <label className="field-label">示例模板</label>
                <div className="examples-grid">
                  {EXAMPLES.map((ex, i) => (
                    <button
                      key={i}
                      className="example-chip"
                      onClick={() => setPrompt(ex.prompt)}
                    >
                      {ex.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 导出按钮 */}
              {geometry && (
                <div className="export-section">
                  <label className="field-label">导出模型</label>
                  <div className="export-buttons">
                    <button className="export-btn" onClick={() => handleExport('step')}>
                      📦 STEP
                    </button>
                    <button className="export-btn" onClick={() => handleExport('stl')}>
                      🔺 STL
                    </button>
                  </div>
                  {exportStatus && (
                    <div className="export-status">{exportStatus}</div>
                  )}
                </div>
              )}

              {/* 历史记录 */}
              {history.length > 0 && (
                <div className="history-section">
                  <label className="field-label">历史记录</label>
                  {history.map((item) => (
                    <div
                      key={item.id}
                      className="history-item"
                      onClick={() => loadFromHistory(item)}
                    >
                      <span className="history-prompt">
                        {item.prompt.length > 40
                          ? item.prompt.slice(0, 40) + '...'
                          : item.prompt}
                      </span>
                      <span className="history-time">
                        {new Date(item.timestamp).toLocaleTimeString('zh-CN')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 代码面板 */}
          {activeTab === 'code' && (
            <div className="panel">
              <label className="field-label">生成的 build123d Python 代码</label>
              {generatedCode ? (
                <pre className="code-block">{generatedCode}</pre>
              ) : (
                <div className="code-empty">生成模型后代码将显示在这里</div>
              )}
            </div>
          )}

          {/* 设置面板 */}
          {activeTab === 'settings' && (
            <div className="panel">
              <label className="field-label">AI 提供者</label>
              <select
                className="select-input"
                value={settings.provider}
                onChange={(e) => setSettings((s) => ({ ...s, provider: e.target.value }))}
              >
                <option value="offline">离线模式（规则引擎）</option>
                <option value="openai">OpenAI / 兼容 API</option>
                <option value="claude">Claude</option>
                <option value="local">本地 LLM (Ollama)</option>
              </select>

              {settings.provider !== 'offline' && (
                <>
                  <label className="field-label" style={{ marginTop: 12 }}>
                    API 密钥
                  </label>
                  <input
                    className="text-input"
                    type="password"
                    value={settings.apiKey}
                    onChange={(e) => setSettings((s) => ({ ...s, apiKey: e.target.value }))}
                    placeholder="sk-..."
                  />

                  {settings.provider === 'openai' && (
                    <>
                      <label className="field-label" style={{ marginTop: 12 }}>
                        API 地址
                      </label>
                      <input
                        className="text-input"
                        value={settings.baseUrl}
                        onChange={(e) => setSettings((s) => ({ ...s, baseUrl: e.target.value }))}
                        placeholder="https://api.openai.com/v1"
                      />
                    </>
                  )}

                  <label className="field-label" style={{ marginTop: 12 }}>
                    模型
                  </label>
                  <input
                    className="text-input"
                    value={settings.model}
                    onChange={(e) => setSettings((s) => ({ ...s, model: e.target.value }))}
                    placeholder={settings.provider === 'claude' ? 'claude-sonnet-4-20250514' : 'gpt-4'}
                  />
                </>
              )}

              {settings.provider === 'local' && (
                <>
                  <label className="field-label" style={{ marginTop: 12 }}>
                    Ollama 地址
                  </label>
                  <input
                    className="text-input"
                    value={settings.baseUrl}
                    onChange={(e) => setSettings((s) => ({ ...s, baseUrl: e.target.value }))}
                    placeholder="http://localhost:11434"
                  />
                  <label className="field-label" style={{ marginTop: 12 }}>
                    模型名称
                  </label>
                  <input
                    className="text-input"
                    value={settings.model}
                    onChange={(e) => setSettings((s) => ({ ...s, model: e.target.value }))}
                    placeholder="qwen2.5-coder:7b"
                  />
                </>
              )}

              <div className="settings-note">
                💡 离线模式使用内置规则引擎，无需联网即可生成基础 CAD 模型
              </div>
            </div>
          )}
        </aside>

        {/* 右侧 3D 查看器 */}
        <main className="viewer-area">
          {error && (
            <div className="error-banner">
              <span>❌ {error}</span>
              <button onClick={() => setError(null)}>✕</button>
            </div>
          )}
          <CadViewer geometry={geometry} />
        </main>
      </div>
    </div>
  );
}

function EngineStatus({ ready, loading }) {
  if (loading) return <span className="engine-status loading">⏳ 加载 WASM...</span>;
  if (ready) return <span className="engine-status ready">✅ WASM 就绪</span>;
  return <span className="engine-status error">❌ 引擎未就绪</span>;
}

export default App;
