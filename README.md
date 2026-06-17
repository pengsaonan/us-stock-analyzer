# 美股投资分析工具

一个功能强大的美股技术分析和QDII溢价率监控平台。

![Next.js](https://img.shields.io/badge/Next.js-16.2-black)
![React](https://img.shields.io/badge/React-19-blue)
![TypeScript](https://img.shields.io/badge/TypeScript-5-blue)
![TailwindCSS](https://img.shields.io/badge/TailwindCSS-4-38bdf8)

## ✨ 功能特性

### 📊 股票技术分析
- **手动配置股票列表**：自由添加/删除美股代码
- **多维度技术指标**：
  - 🎯 **RSI（相对强弱指标）**：识别超买(>70)和超卖(<30)区域
  - 📈 **MACD**：金叉/死叉信号，判断趋势变化
  - 📉 **均线系统**：MA5、MA20、MA60三条均线支撑压力
  - 🎲 **综合信号**：基于多指标生成买入/卖出/持有建议

### 💰 纳斯达克QDII溢价率监控
- **全面覆盖**：监控13只跟踪纳斯达克100的QDII基金
- **实时数据**：
  - 场内实时价格（东方财富网API）
  - 基金实时净值（天天基金网API）
  - 自动计算溢价率
- **灵活配置**：
  - ⏱️ 自动刷新（30秒/1分钟/2分钟/5分钟/10分钟）
  - 🎨 颜色标识（绿色=折价机会，红色=高溢价警告）
- **监控基金列表**：
  - 159509 富国纳指100ETF
  - 513100 国泰纳指100ETF
  - 159941 广发纳指100ETF
  - 159501 华夏纳指100ETF
  - 513300 华夏中概互联ETF
  - 159696 汇添富纳指100ETF
  - 159660 嘉实中概互联ETF
  - 513870 博时纳指100ETF
  - 513390 工银纳指100ETF
  - 159659 易方达中概互联ETF
  - 159632 华夏纳指科技ETF
  - 513110 华安纳指100ETF
  - 161130 易方达纳指100LOF

## 🚀 快速开始

### 安装依赖

```bash
npm install
```

### 启动开发服务器

```bash
npm run dev
```

访问 [http://localhost:3000](http://localhost:3000) 查看应用。

### 构建生产版本

```bash
npm run build
npm start
```

## 🔑 API配置（可选）

项目支持多个股票数据源，可以配置API Key获取真实数据：

### 1. Finnhub（推荐）
- 注册地址：[https://finnhub.io/](https://finnhub.io/)
- 免费额度：每分钟60次请求
- 配置方式：

```bash
cp .env.example .env.local
# 编辑 .env.local，填入你的API Key
FINNHUB_API_KEY=your_api_key_here
```

### 2. Alpha Vantage
- 注册地址：[https://www.alphavantage.co/support/#api-key](https://www.alphavantage.co/support/#api-key)
- 免费额度：每分钟5次请求，每天500次
- 配置方式：

```bash
ALPHA_VANTAGE_API_KEY=your_api_key_here
```

### 演示模式
如果不配置API Key，系统将自动使用**演示数据模式**，生成模拟的技术指标供测试使用。

**QDII溢价率监控功能使用真实API，无需配置。**

## 📖 使用说明

### 股票技术分析

1. 点击「股票技术分析」标签页
2. 在输入框中输入股票代码（如：AAPL）和名称（如：苹果）
3. 点击「添加」按钮加入列表
4. 点击「开始分析」查看技术指标

**指标解读**：
- **RSI > 70**：超买区域，可能回调
- **RSI < 30**：超卖区域，可能反弹
- **MACD金叉**：短期均线上穿长期均线，看涨信号
- **MACD死叉**：短期均线下穿长期均线，看跌信号
- **价格 > MA20**：处于上升趋势
- **价格 < MA20**：处于下降趋势

### QDII溢价率监控

1. 点击「QDII溢价率监控」标签页
2. 点击「手动刷新」获取最新数据
3. 开启「自动刷新」并选择刷新频率
4. 观察溢价率变化，寻找套利机会

**溢价率解读**：
- **绿色（折价 > 2%）**：买入机会，场内价格低于净值
- **蓝色（折价 0.5-2%）**：小幅折价
- **灰色（±0.5%）**：接近平价
- **橙色（溢价 0.5-2%）**：小幅溢价
- **红色（溢价 > 2%）**：高溢价，需谨慎

**溢价率计算公式**：
```
溢价率 = (场内价格 - 实时净值) / 实时净值 × 100%
```

## 🛠 技术栈

- **框架**：Next.js 16 (App Router)
- **UI库**：React 19
- **样式**：TailwindCSS 4
- **图表**：Recharts
- **HTTP客户端**：Axios
- **语言**：TypeScript

## 📁 项目结构

```
us-stock-analyzer/
├── app/
│   ├── api/
│   │   ├── analyze/        # 股票技术分析API
│   │   └── qdii/           # QDII溢价率API
│   ├── layout.tsx
│   └── page.tsx            # 主页面
├── components/
│   ├── StockAnalyzer.tsx   # 股票分析组件
│   └── QDIIMonitor.tsx     # QDII监控组件
├── public/
└── package.json
```

## 🔧 API端点

### 股票分析
```
GET /api/analyze?symbol=AAPL
```

响应示例：
```json
{
  "price": 281.16,
  "rsi": 65.5,
  "macd": {
    "macd": 2.5,
    "signal": 2.1,
    "histogram": 0.4
  },
  "ma5": 275.25,
  "ma20": 242.07,
  "ma60": 233.94,
  "signal": "🟢 买入信号"
}
```

### QDII溢价率
```
GET /api/qdii?code=159941
```

响应示例：
```json
{
  "code": "159941",
  "price": 1.698,
  "nav": 1.5283,
  "premium": 11.1
}
```

## 🎯 路线图

- [x] 股票技术分析（RSI、MACD、均线）
- [x] QDII溢价率实时监控
- [x] 自动刷新功能
- [ ] 价格预警通知
- [ ] 历史溢价率走势图
- [ ] 导出分析报告
- [ ] 移动端适配优化

## 📝 免责声明

本工具仅供学习和研究使用，不构成任何投资建议。投资有风险，入市需谨慎。使用本工具进行投资决策所产生的任何损失，开发者不承担任何责任。

## 📄 License

MIT License

## 🤝 贡献

欢迎提交Issue和Pull Request！

---

Made with ❤️ by Claude Code
