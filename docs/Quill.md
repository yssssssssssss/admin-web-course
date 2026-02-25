Quill编辑器基础集成（Next.js+React环境）

功能目标

在Next.js页面中嵌入Quill富文本编辑器，支持客户端渲染（避免SSR报错），完成编辑器初始化与销毁。  

核心实现要点

1. 环境准备：使用Next.js的客户端组件（需添加'use client'指令），安装Quill依赖。  
2. DOM绑定：在组件中创建容器元素（如<div ref={editorRef} />），通过useEffect初始化Quill实例。  
3. SSR兼容：避免服务端执行Quill初始化（Quill依赖浏览器DOM API），仅在客户端挂载后执行。  
4. 资源引入：加载Quill核心JS/CSS（可通过CDN或npm包）。  

关键代码示例

// app/editor/page.tsx (客户端组件)
'use client';
import { useEffect, useRef } from 'react';
import Quill from 'quill';
import 'quill/dist/quill.snow.css'; // 引入Snow主题CSS

export default function EditorPage() {
  const editorRef = useRef<HTMLDivElement>(null);
  const quillInstance = useRef<Quill | null>(null);

  useEffect(() => {
    if (!editorRef.current) return;
    // 初始化Quill实例
    quillInstance.current = new Quill(editorRef.current, {
      theme: 'snow', // 使用Snow主题（含工具栏）
      modules: { /* 后续配置工具栏 */ },
    });

    // 组件卸载时销毁实例（可选）
    return () => {
      if (quillInstance.current) {
        quillInstance.current = null;
      }
    };
  }, []);

  return <div className="h-[500px]"><div ref={editorRef} /></div>;
}


注意事项

• 必须添加'use client'，否则Next.js服务端渲染会报错（Quill依赖window对象）。  

• 安装依赖：npm install quill（或yarn add quill），确保版本≥1.3.7（支持React 18）。  

文档2：Quill工具栏全量文字操作配置

功能目标

配置Quill工具栏，包含所有文字相关操作（字体、样式、排版、列表、链接等），覆盖Quill原生支持的文字编辑能力。  

核心实现要点

1. 工具栏模块清单：包含以下文字操作模块（按Quill官方Toolbar模块定义）：  
   • 基础样式：bold（加粗）、italic（斜体）、underline（下划线）、strike（删除线）、subscript（下标）、superscript（上标）  

   • 字体控制：font（字体）、size（字号）、color（文字颜色）、background（背景色）  

   • 排版对齐：align（对齐：左/中/右/两端）、direction（文本方向：ltr/rtl）  

   • 列表与缩进：list（有序/无序列表）、bullet（项目符号）、indent（增加缩进）、outdent（减少缩进）  

   • 段落格式：header（标题：H1-H6）、blockquote（引用）、code-block（代码块）  

   • 链接与清理：link（插入链接）、clean（清除格式）  

2. 自定义配置：通过modules.toolbar数组定义工具栏按钮顺序，支持分组（用|分隔）。  

关键代码示例

// 在文档1的Quill初始化配置中添加modules.toolbar
new Quill(editorRef.current, {
  theme: 'snow',
  modules: {
    toolbar: [
      // 第一组：基础样式
      ['bold', 'italic', 'underline', 'strike', 'subscript', 'superscript'],
      // 第二组：字体与颜色
      [{ 'font': [] }], // 字体选择（需在Quill注册字体，见注意事项）
      [{ 'size': ['small', false, 'large', 'huge'] }], // 字号
      ['color', 'background'], // 文字颜色/背景色
      // 第三组：排版对齐
      [{ 'align': [] }, { 'direction': 'rtl' }],
      // 第四组：列表与缩进
      [{ 'list': 'ordered' }, { 'list': 'bullet' }],
      [{ 'indent': '-1' }, { 'indent': '+1' }],
      // 第五组：段落格式
      [{ 'header': [1, 2, 3, 4, 5, 6, false] }],
      ['blockquote', 'code-block'],
      // 第六组：链接与清理
      ['link'],
      ['clean'] // 清除格式按钮
    ]
  }
});


注意事项

• 字体配置：若需自定义字体（如“微软雅黑”），需在CSS中定义@font-face，并通过Quill.register注册字体族。  

• 模块依赖：确保已引入对应CSS（如snow.css包含基础工具栏样式），无需额外配置。  

文档3：图片/视频上传（腾讯云COS集成）

功能目标

替换Quill默认图片/视频上传逻辑，通过自有腾讯云COS上传文件，上传成功后插入编辑器。  

核心实现要点

1. 拦截上传事件：配置Quill的imageHandler（图片）和videoHandler（视频），阻止默认上传行为。  
2. 腾讯云COS上传：  
   • 安装COS SDK：npm install cos-js-sdk-v5  

   • 前端直传（需后端签名，避免暴露密钥）或后端中转（推荐后者，更安全）。此处以前端直传（带临时密钥）为例（实际生产建议后端签名）。  

3. 流程：用户选择文件→获取文件对象→调用COS SDK上传→成功后获取URL→插入编辑器。  

关键代码示例

// 1. 配置腾讯云COS（需替换为你的Bucket信息）
const cosConfig = {
  Bucket: 'your-bucket-name-1250000000', // 格式：BucketName-APPID
  Region: 'ap-guangzhou', // 地域，如ap-beijing
  SecretId: 'AKIDxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx', // 临时密钥（避免硬编码！）
  SecretKey: 'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxx', // 临时密钥（避免硬编码！）
};

// 2. 初始化COS实例
import COS from 'cos-js-sdk-v5';
const cos = new COS({
  SecretId: cosConfig.SecretId,
  SecretKey: cosConfig.SecretKey,
});

// 3. 配置Quill图片/视频上传Handler
function imageHandler() {
  const input = document.createElement('input');
  input.setAttribute('type', 'file');
  input.setAttribute('accept', 'image/*');
  input.click();

  input.onchange = async () => {
    const file = input.files?.[0];
    if (!file) return;

    // 上传到腾讯云COS
    const key = `uploads/images/${Date.now()}-${file.name}`; // 自定义文件路径
    cos.putObject({
      Bucket: cosConfig.Bucket,
      Region: cosConfig.Region,
      Key: key,
      Body: file,
      ContentType: file.type,
    }, (err, data) => {
      if (err) {
        alert('图片上传失败：' + err.message);
        return;
      }
      // 上传成功，获取URL并插入编辑器
      const imageUrl = `https://${cosConfig.Bucket}.cos.${cosConfig.Region}.myqcloud.com/${key}`;
      const range = quillInstance.current?.getSelection(true);
      quillInstance.current?.insertEmbed(range.index, 'image', imageUrl);
    });
  };
}

// 视频上传Handler（类似图片，修改accept和ContentType）
function videoHandler() { /* 同上，accept='video/*'，ContentType=file.type */ }

// 4. 初始化Quill时配置Handlers
new Quill(editorRef.current, {
  theme: 'snow',
  modules: {
    toolbar: {
      handlers: {
        image: imageHandler, // 绑定图片上传
        video: videoHandler  // 绑定视频上传
      },
      container: [/* 文档2的工具栏配置 */]
    }
  }
});


注意事项

• 安全第一：前端硬编码SecretId/SecretKey极危险！生产环境必须通过后端接口获取临时密钥（腾讯云CAM角色授权），仅传递临时凭证给前端。  

• 文件限制：可添加文件大小/类型校验（如图片≤5MB，视频≤50MB）。  

• 上传进度：可通过COS SDK的onProgress回调显示进度条。  

文档4：Quill颜色样式配置

功能目标

启用Quill的文字颜色（color）和背景色（background）模块，支持自定义颜色面板。  

核心实现要点

1. 模块启用：确保工具栏配置中包含['color', 'background']（见文档2的工具栏配置）。  
2. 自定义颜色：通过formats.color和formats.background注册自定义颜色数组，或修改默认颜色面板。  

关键代码示例

// 初始化Quill时配置颜色模块（扩展默认颜色）
const customColors = [
  '#000000', '#ffffff', '#ff0000', '#00ff00', '#0000ff', 
  '#ffff00', '#ff00ff', '#00ffff', '#c0c0c0', '#808080'
];

new Quill(editorRef.current, {
  theme: 'snow',
  modules: {
    toolbar: {
      container: [/* 文档2的工具栏配置（含color/background） */],
      handlers: {/* ... */},
      // 自定义颜色面板（可选，覆盖默认）
      color: customColors,
      background: customColors
    }
  },
  formats: ['color', 'background'] // 显式声明支持的格式
});


注意事项

• 颜色值需为十六进制字符串（如#ff0000），不支持颜色名（如red）。  

• 若需动态更新颜色面板，可通过quill.getModule('toolbar').addHandler('color', ...)重新绑定。  

文档5：HTML存储与XSS攻击防护

功能目标

将Quill编辑器内容转为HTML格式存入数据库，同时通过DOMPurify过滤恶意脚本，防止XSS攻击。  

核心实现要点

1. Quill内容转HTML：使用quill.root.innerHTML获取原始HTML，或通过getSemanticHTML()（需引入quill-delta-to-html）获取语义化HTML。  
2. XSS防护：使用DOMPurify库净化HTML，配置允许的标签/属性白名单。  
3. 存储与读取：净化后的HTML存入数据库，读取时直接渲染（若需二次编辑，需转回Delta格式，此处简化为HTML存储）。  

关键代码示例

// 1. 安装依赖：npm install dompurify @types/dompurify
import DOMPurify from 'dompurify';
import { JSDOM } from 'jsdom'; // 若在Node.js环境使用DOMPurify（如API路由）

// 2. 获取Quill HTML内容并净化（客户端）
function getSanitizedHtml(): string {
  if (!quillInstance.current) return '';
  const rawHtml = quillInstance.current.root.innerHTML; // 原始HTML
  // 客户端净化（浏览器环境直接用DOMPurify）
  const cleanHtml = DOMPurify.sanitize(rawHtml, {
    ALLOWED_TAGS: ['p', 'h1', 'h2', 'h3', 'strong', 'em', 'u', 's', 'ul', 'ol', 'li', 'img', 'video', 'a', 'blockquote', 'pre', 'code', 'span', 'div'],
    ALLOWED_ATTR: ['href', 'src', 'alt', 'width', 'height', 'style', 'class', 'target'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick'] // 禁止事件属性
  });
  return cleanHtml;
}

// 3. 保存到数据库（示例：调用API）
async function saveToDatabase() {
  const htmlContent = getSanitizedHtml();
  await fetch('/api/save-content', {
    method: 'POST',
    body: JSON.stringify({ content: htmlContent })
  });
}

// 4. 服务器端净化（若通过API接收HTML，需再次净化，避免客户端绕过）
// 例如在Next.js API路由中：
import { NextApiRequest, NextApiResponse } from 'next';
import DOMPurify from 'dompurify';
import { JSDOM } from 'jsdom';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const window = new JSDOM('').window;
  const purify = DOMPurify(window);
  const rawHtml = req.body.content;
  const cleanHtml = purify.sanitize(rawHtml, { /* 同上配置 */ });
  // 存入数据库...
}


注意事项

• 双重净化：客户端净化提升体验（实时预览），服务器端必须再次净化（防止恶意用户绕过客户端校验）。  

• DOMPurify配置：根据业务需求调整ALLOWED_TAGS和ALLOWED_ATTR（如允许style时需限制危险CSS属性）。  

• 存储格式：若需编辑历史或增量更新，建议同时存储Delta格式（quill.getContents()），HTML仅作展示用。  

总结

以上文档按需求拆分，每个文档包含功能目标、核心要点、代码示例、注意事项，AI可根据此精准识别集成步骤，重点关注：  
• Next.js客户端组件与SSR兼容（文档1）；  

• 工具栏全量文字操作配置（文档2）；  

• 腾讯云COS上传安全实践（文档3）；  

• 颜色模块启用与自定义（文档4）；  

• HTML存储+XSS防护（文档5）。  

按此文档集成，可满足你的所有需求并确保安全性与完整性。