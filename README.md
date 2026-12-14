# Proxy Scripts

个人代理配置脚本集合，用于在不同代理客户端中做轻量覆写与分流定制。

## 包含脚本

- [`FlClash_Optimize.js`](./FlClash_Optimize.js)：面向 FlClash（Mihomo 内核）的轻量覆写脚本（建议在客户端中命名为 **代理优化**）。

## FlClash_Optimize.js 做什么

- **增量合并 AI 策略组与分流**：保留机场原有节点、策略组和分流规则，在机场主组后插入 `ChatGPT`、`Claude`、`Gemini` 三个平铺手动选择组，并写入对应的内置 `GEOSITE` 规则（`openai`、`anthropic`、`google-gemini`）。
- **按地区自动筛选节点**：香港、澳门仅归入 `Gemini`，其余常见支持地区三组共用；自动过滤常见订阅说明项，保留原始节点顺序。
- **防 DNS 泄露与底层网络配置**：国内与私有域名使用国内 DoH，未知及海外域名通过代理访问基于 IP 的海外 DoH（`1.1.1.1` / `8.8.8.8`），配合 TUN、Sniffer、NTP 与 `ENABLE_IPV6` 总开关（第 23 行，默认 `true`）。

## 使用方法

1. 打开 FlClash，进入 **工具 → 进阶配置 → 脚本**，通过以下任一方式添加脚本，命名为 **代理优化** 并保存：
   - **Raw 链接导入**：填入下方地址直接导入：
     ```text
     https://raw.githubusercontent.com/Ori-Vale/Proxy_Scripts/main/FlClash_Optimize.js
     ```
   - **本地导入**：导入 [`FlClash_Optimize.js`](./FlClash_Optimize.js) 文件，或新建脚本粘贴内容。
2. 切换到 **配置** 页，在目标订阅的 **覆写 / 扩展** 中勾选 **代理优化** 并保存。
3. 刷新订阅或重新开启代理连接，即可在 **代理** 页看到紧跟在机场主组后的三个 AI 组。

## 常见调整

- **关闭 IPv6 试用**：将 `FlClash_Optimize.js` 第 23 行的 `ENABLE_IPV6` 改为 `false`。
- **过滤新机场的说明项节点**：在 `SUBSCRIPTION_INFO_PATTERN` 中补充关键词。
- **增删 AI 策略组**：在 `AI_SERVICES` 中按格式增减条目，策略组与分流规则会同步生效。

## 致谢与许可

- 早期配置思路参考了 [Perfect-Rules](https://github.com/n0de-sudo/Perfect-Rules)。
- 本项目采用 [MIT License](./LICENSE) 开源。
