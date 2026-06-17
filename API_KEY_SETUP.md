# API Key 配置指南

## 为什么需要API Key？

股票技术分析功能需要获取真实的美股历史价格数据。目前项目支持两个免费的数据源API，你需要注册并获取API Key才能使用真实数据。

**注意**：QDII溢价率监控功能无需API Key，已集成真实数据源。

---

## 📋 方案一：Finnhub API（推荐）

### 优点
- ✅ 免费额度充足：每分钟60次请求
- ✅ 数据质量高
- ✅ 响应速度快
- ✅ 注册简单

### 注册步骤

1. **访问官网**  
   打开浏览器访问：https://finnhub.io/

2. **注册账号**  
   点击右上角 "Get free API key" 或 "Sign up"
   - 填写邮箱地址
   - 设置密码
   - 验证邮箱（查收邮件点击验证链接）

3. **获取API Key**  
   登录后，在Dashboard页面可以看到你的API Key
   ```
   示例：c123abc456def789ghijk
   ```

4. **配置到项目**  
   在项目根目录创建 `.env.local` 文件：
   ```bash
   cd us-stock-analyzer
   touch .env.local
   ```

5. **编辑 .env.local 文件**  
   添加以下内容（替换成你的API Key）：
   ```env
   FINNHUB_API_KEY=你的API_Key
   ```

6. **重启开发服务器**  
   ```bash
   # 按 Ctrl+C 停止当前服务器
   npm run dev
   ```

7. **测试是否生效**  
   打开浏览器访问：http://localhost:3000  
   进入「股票技术分析」，添加股票（如AAPL）并点击分析，应该能看到真实数据。

---

## 📋 方案二：Alpha Vantage API

### 优点
- ✅ 完全免费
- ✅ 数据全面

### 限制
- ⚠️ 每分钟只能5次请求（较慢）
- ⚠️ 每天500次请求上限

### 注册步骤

1. **访问官网**  
   https://www.alphavantage.co/support/#api-key

2. **获取API Key**  
   - 填写邮箱、名字、组织名称
   - 勾选同意条款
   - 点击 "GET FREE API KEY"
   - API Key会立即显示在页面上

3. **配置到项目**  
   在 `.env.local` 文件中添加：
   ```env
   ALPHA_VANTAGE_API_KEY=你的API_Key
   ```

4. **重启服务器**  
   ```bash
   npm run dev
   ```

---

## 📝 完整配置示例

你的 `.env.local` 文件应该看起来像这样：

```env
# 选择一个或两个都配置（系统会自动选择可用的）

# Finnhub API Key（推荐）
FINNHUB_API_KEY=c123abc456def789ghijk

# Alpha Vantage API Key（备用）
ALPHA_VANTAGE_API_KEY=ABCD1234EFGH5678
```

---

## 🔍 验证配置是否成功

### 方法1：查看浏览器控制台
1. 打开浏览器开发者工具（F12）
2. 切换到 Console 标签
3. 添加股票并分析
4. 如果看到 "使用演示数据模式"，说明API Key未生效
5. 如果没有此提示且数据正常，说明配置成功

### 方法2：查看终端日志
在运行 `npm run dev` 的终端中：
- 看到 "Finnhub失败: 未配置Finnhub API Key" → 需要配置API Key
- 看到 "使用演示数据模式: AAPL" → 使用模拟数据
- 没有错误信息 → 配置成功

---

## ❓ 常见问题

### Q1: 我创建了 .env.local 但不生效？
**A**: 必须重启开发服务器（`npm run dev`），环境变量只在启动时加载。

### Q2: API Key放在哪个文件？
**A**: 必须是 `.env.local`，不是 `.env` 或 `.env.example`。

### Q3: .env.local 在哪里创建？
**A**: 在项目根目录 `us-stock-analyzer/` 下，与 `package.json` 同级。

### Q4: 两个API都配置了，会用哪个？
**A**: 系统会优先尝试Finnhub，如果失败会自动切换到Alpha Vantage。

### Q5: 不想配置API Key可以吗？
**A**: 可以！系统会自动使用演示数据模式，功能完全可用，只是数据是模拟的。

### Q6: API Key会被上传到GitHub吗？
**A**: 不会！`.env.local` 已在 `.gitignore` 中，不会被提交到版本控制。

---

## 🎯 下一步

配置完成后，你就可以：
1. ✅ 分析真实的美股价格数据
2. ✅ 获取准确的技术指标（RSI、MACD、均线）
3. ✅ 结合QDII溢价率监控，做出更好的投资决策

---

## 📞 需要帮助？

如果配置过程中遇到问题：
1. 检查 `.env.local` 文件位置是否正确
2. 确认API Key没有多余的空格或引号
3. 确保已重启开发服务器
4. 查看终端和浏览器控制台的错误信息

祝投资顺利！📈
