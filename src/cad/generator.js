/**
 * AI CAD 代码生成器
 *
 * 负责将自然语言描述转换为 build123d Python 代码，
 * 再通过 Build123dTranspiler 执行为 opencascade.js 操作。
 *
 * 支持：
 * 1. 本地 LLM API（Ollama / LM Studio）
 * 2. OpenAI API
 * 3. Claude API
 * 4. 内置规则引擎（离线模式）
 */

import { v4 as uuid } from 'uuid';

// ==================== Prompt 模板 ====================

const SYSTEM_PROMPT = `你是 CAD 建模专家。根据用户的中文描述，生成 build123d Python 代码。

## 严格规则

1. 只输出可执行的 Python 代码，不要任何解释
2. 必须使用 "import build123d as b3d" 导入
3. 最终结果必须赋值给变量 "result"
4. 所有尺寸使用毫米(mm)单位
5. 坐标系：XY平面为基准面，Z轴为拉伸方向
6. 只使用以下支持的 API：
   - b3d.Box(宽, 高, 深)
   - b3d.Cylinder(radius=半径, height=高度)
   - b3d.Sphere(radius=半径)
   - b3d.Cone(radius1=底半径, radius2=顶半径, height=高度)
   - 布尔运算：result = shape1 + shape2 (并集), result = shape1 - shape2 (差集)
   - result = b3d.Pos((x, y, z)) * shape  (平移定位)
7. 不使用循环、不使用 with 语句、不使用 Builder Mode
8. 不调用 export 函数，只生成几何体

## 示例

输入：创建一个 100x60x20mm 的矩形块，带有 4 个 8mm 通孔
输出：
import build123d as b3d

block = b3d.Box(100, 60, 20)
hole1 = b3d.Cylinder(radius=4, height=25)
hole2 = b3d.Cylinder(radius=4, height=25)
hole3 = b3d.Cylinder(radius=4, height=25)
hole4 = b3d.Cylinder(radius=4, height=25)
block = block - b3d.Pos((35, 20, 0)) * hole1
block = block - b3d.Pos((-35, 20, 0)) * hole2
block = block - b3d.Pos((35, -20, 0)) * hole3
block = block - b3d.Pos((-35, -20, 0)) * hole4
result = block

输入：生成一个直径 80mm，厚 10mm 的圆法兰，中心有 30mm 通孔
输出：
import build123d as b3d

flange = b3d.Cylinder(radius=40, height=10)
bore = b3d.Cylinder(radius=15, height=15)
flange = flange - bore
result = flange`;

// ==================== AI 提供者 ====================

/**
 * OpenAI / 兼容 API 调用
 */
async function callOpenAI(prompt, config) {
  const { apiKey, baseUrl = 'https://api.openai.com/v1', model = 'gpt-4' } = config;

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: prompt },
      ],
      temperature: 0.15,
      max_tokens: 2000,
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`API 请求失败 (${response.status}): ${err}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
}

/**
 * Claude API 调用
 */
async function callClaude(prompt, config) {
  const { apiKey, model = 'claude-sonnet-4-20250514' } = config;

  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model,
      max_tokens: 2000,
      system: SYSTEM_PROMPT,
      messages: [
        { role: 'user', content: prompt },
      ],
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Claude API 请求失败 (${response.status}): ${err}`);
  }

  const data = await response.json();
  return data.content[0].text;
}

/**
 * 本地 LLM（Ollama / LM Studio）调用
 */
async function callLocalLLM(prompt, config) {
  const { baseUrl = 'http://localhost:11434', model = 'qwen2.5-coder:7b' } = config;

  const response = await fetch(`${baseUrl}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: prompt },
      ],
      stream: false,
      options: { temperature: 0.15 },
    }),
  });

  if (!response.ok) {
    throw new Error(`本地 LLM 请求失败 (${response.status})，请确认 Ollama 正在运行`);
  }

  const data = await response.json();
  return data.message.content;
}

// ==================== 离线规则引擎 ====================

/**
 * 基于规则的 CAD 代码生成（无需 AI）
 */
function generateOffline(prompt) {
  const text = prompt.toLowerCase();

  // 矩形块 + 通孔
  if (text.includes('孔') && (text.includes('块') || text.includes('板') || text.includes('矩形'))) {
    return generateBlockWithHoles(prompt);
  }

  // 法兰 + 通孔
  if (text.includes('法兰') && text.includes('孔')) {
    return generateFlangeWithHoles(prompt);
  }

  // L 型支架
  if (text.includes('l形') || text.includes('l型') || text.includes('支架')) {
    return generateLBracket(prompt);
  }

  // 外壳
  if (text.includes('外壳') || text.includes('壳体') || text.includes('enclosure')) {
    return generateEnclosure(prompt);
  }

  // 简单方块
  if (text.includes('块') || text.includes('板') || text.includes('方块') || text.includes('矩形')) {
    return generateBlock(prompt);
  }

  // 圆柱
  if (text.includes('圆柱') || text.includes('筒') || text.includes('轴')) {
    return generateCylinder(prompt);
  }

  // 球体
  if (text.includes('球')) {
    return generateSphere(prompt);
  }

  // 默认：演示模型
  return generateDemo();
}

function extractDimensions(text) {
  const dims = [];
  // 匹配 "100x60x20mm" 或 "100×60×20mm"
  const fullMatch = text.match(/(\d+\.?\d*)\s*[x×]\s*(\d+\.?\d*)\s*[x×]\s*(\d+\.?\d*)\s*mm/);
  if (fullMatch) {
    return [parseFloat(fullMatch[1]), parseFloat(fullMatch[2]), parseFloat(fullMatch[3])];
  }
  // 匹配单独的 "100mm"
  const singles = [...text.matchAll(/(\d+\.?\d*)\s*mm/g)];
  for (const m of singles) {
    dims.push(parseFloat(m[1]));
  }
  return dims;
}

function generateBlockWithHoles(prompt) {
  const dims = extractDimensions(prompt);
  const [w = 100, h = 60, d = 20] = dims.length >= 3 ? dims : dims;
  const holeMatches = prompt.match(/(\d+)\s*mm?\s*通?孔/);
  const holeR = holeMatches ? parseInt(holeMatches[1]) / 2 : 4;
  const offset = Math.min(w, h) * 0.35;

  return `import build123d as b3d

# 矩形块 + 通孔
block = b3d.Box(${w}, ${h}, ${d})
h1 = b3d.Cylinder(radius=${holeR}, height=${d + 10})
h2 = b3d.Cylinder(radius=${holeR}, height=${d + 10})
h3 = b3d.Cylinder(radius=${holeR}, height=${d + 10})
h4 = b3d.Cylinder(radius=${holeR}, height=${d + 10})
block = block - b3d.Pos((${offset}, ${offset}, 0)) * h1
block = block - b3d.Pos((${-offset}, ${offset}, 0)) * h2
block = block - b3d.Pos((${offset}, ${-offset}, 0)) * h3
block = block - b3d.Pos((${-offset}, ${-offset}, 0)) * h4
result = block`;
}

function generateFlangeWithHoles(prompt) {
  const dims = extractDimensions(prompt);
  const outerR = dims[0] ? dims[0] / 2 : 40;
  const boreR = dims[1] ? dims[1] / 2 : 15;
  const thickness = dims[2] || 10;

  return `import build123d as b3d

# 圆法兰
flange = b3d.Cylinder(radius=${outerR}, height=${thickness})
bore = b3d.Cylinder(radius=${boreR}, height=${thickness + 5})
flange = flange - bore
result = flange`;
}

function generateLBracket(prompt) {
  return `import build123d as b3d

# L 形支架
base = b3d.Box(80, 40, 8)
back = b3d.Box(8, 40, 50)
bracket = base + b3d.Pos((36, 0, 25)) * back
# 安装孔
h1 = b3d.Cylinder(radius=2.25, height=15)
h2 = b3d.Cylinder(radius=2.25, height=60)
bracket = bracket - b3d.Pos((20, 0, 0)) * h1
bracket = bracket - b3d.Pos((-20, 0, 0)) * h1
bracket = bracket - b3d.Pos((36, 0, 35)) * h2
result = bracket`;
}

function generateEnclosure(prompt) {
  return `import build123d as b3d

# 电子外壳 (开口朝上)
outer = b3d.Box(80, 50, 30)
inner = b3d.Box(74, 44, 28)
enclosure = outer - b3d.Pos((0, 0, 2)) * inner
# 安装柱
for i, pos in enumerate([(-30, -17), (-30, 17), (30, -17), (30, 17)]):
    post = b3d.Cylinder(radius=3, height=26)
    hole = b3d.Cylinder(radius=1.5, height=28)
    enclosure = enclosure + b3d.Pos((pos[0], pos[1], 2)) * post
    enclosure = enclosure - b3d.Pos((pos[0], pos[1], 2)) * hole
result = enclosure`;
}

function generateBlock(prompt) {
  const dims = extractDimensions(prompt);
  const [w = 100, h = 100, d = 50] = dims.length >= 3 ? dims : dims;
  return `import build123d as b3d

result = b3d.Box(${w}, ${h}, ${d})`;
}

function generateCylinder(prompt) {
  const dims = extractDimensions(prompt);
  const r = dims[0] ? dims[0] / 2 : 25;
  const h = dims[1] || 50;
  return `import build123d as b3d

result = b3d.Cylinder(radius=${r}, height=${h})`;
}

function generateSphere(prompt) {
  const dims = extractDimensions(prompt);
  const r = dims[0] ? dims[0] / 2 : 50;
  return `import build123d as b3d

result = b3d.Sphere(radius=${r})`;
}

function generateDemo() {
  return `import build123d as b3d

# 演示模型：带通孔的校准块
block = b3d.Box(100, 60, 20)
h1 = b3d.Cylinder(radius=4, height=25)
h2 = b3d.Cylinder(radius=4, height=25)
h3 = b3d.Cylinder(radius=4, height=25)
h4 = b3d.Cylinder(radius=4, height=25)
block = block - b3d.Pos((35, 20, 0)) * h1
block = block - b3d.Pos((-35, 20, 0)) * h2
block = block - b3d.Pos((35, -20, 0)) * h3
block = block - b3d.Pos((-35, -20, 0)) * h4
result = block`;
}

// ==================== 主入口 ====================

/**
 * 从自然语言生成 build123d Python 代码
 *
 * @param {string} prompt - 中文自然语言描述
 * @param {Object} config - AI 配置
 * @param {string} config.provider - 'openai' | 'claude' | 'local' | 'offline'
 * @param {string} config.apiKey - API 密钥
 * @param {string} config.model - 模型名称
 * @param {string} config.baseUrl - 自定义 API 地址
 * @returns {Promise<{code: string, modelId: string, provider: string}>}
 */
export async function generateCadCode(prompt, config = {}) {
  const modelId = uuid();
  const provider = config.provider || 'offline';

  let code;
  try {
    switch (provider) {
      case 'openai':
        code = await callOpenAI(prompt, config);
        break;
      case 'claude':
        code = await callClaude(prompt, config);
        break;
      case 'local':
        code = await callLocalLLM(prompt, config);
        break;
      case 'offline':
      default:
        code = generateOffline(prompt);
        break;
    }
  } catch (error) {
    console.warn(`AI 生成失败 (${provider})，回退到离线模式:`, error.message);
    code = generateOffline(prompt);
  }

  // 清理代码：移除 markdown 代码块标记
  code = code.replace(/```python\n?/g, '').replace(/```\n?/g, '').trim();

  return { code, modelId, provider };
}

/**
 * 验证生成的代码是否可解析
 */
export function validateCode(code) {
  const errors = [];
  
  if (!code.includes('import build123d')) {
    errors.push('缺少 build123d 导入');
  }
  if (!code.includes('result')) {
    errors.push('代码未生成 result 变量');
  }

  return { valid: errors.length === 0, errors };
}
