# Proxy Scripts

个人代理配置脚本与路由器部署配置集合，面向 FlClash 客户端与小米 BE7000（ShellCrash / Mihomo）路由器。

## 目录与内容

| 路径 | 适用端 | 说明 |
| :--- | :--- | :--- |
| [`FlClash_Optimize.js`](./FlClash_Optimize.js) | FlClash（桌面端 / 移动端） | 单订阅轻量覆写脚本，保留机场原有组并增量插入 AI 分流与防泄漏设置 |
| [`ShellCrash/`](./ShellCrash/) | 小米 BE7000 × ShellCrash | 全屋路由混合存储部署配置（多机场独立槽位、4 极简手动组、米家/国内直连与防泄漏） |

---

## 一、FlClash 覆写脚本（[`FlClash_Optimize.js`](./FlClash_Optimize.js)）

### 做什么

- **增量合并 AI 与生态策略组与分流**：保留机场原有节点、策略组和分流规则，在机场主组后按字母序插入 `Anthropic`、`Google`、`OpenAI` 三个平铺手动选择组，并写入对应的内置 `GEOSITE` 规则（`anthropic`、`google-gemini`、`google`、`openai`）。
- **按地区自动筛选节点**：香港、澳门仅归入 `Google`，其余常见支持地区三组共用；自动过滤常见订阅说明项，保留原始节点顺序。
- **防 DNS 泄漏与机场私有 DoH 兼容**：国内与私有域名使用国内 DoH，未知及海外域名通过代理访问基于 IP 的海外 DoH（`1.1.1.1` / `8.8.8.8`）；自动保留原订阅的 `proxy-server-nameserver` 及节点域名专用 DNS 策略，配合 TUN（已适配 FlClash 0.9.7 `Concord` 内核，移除不支持的 `tun.inet6-address`）、Sniffer、NTP 与 `ENABLE_IPV6` 总开关（第 23 行，默认 `true`）。

### 使用方法

1. 打开 FlClash，进入 **工具 → 进阶配置 → 脚本**，通过以下任一方式添加脚本，命名为 **代理优化** 并保存：
   - **Raw 链接导入**：填入下方地址直接导入：
     ```text
     https://raw.githubusercontent.com/Ori-Vale/Proxy_Scripts/main/FlClash_Optimize.js
     ```
   - **本地导入**：导入 [`FlClash_Optimize.js`](./FlClash_Optimize.js) 文件，或新建脚本粘贴内容。
2. 切换到 **配置** 页，在目标订阅的 **覆写 / 扩展** 中勾选 **代理优化** 并保存。
3. 刷新订阅或重新开启代理连接，即可在 **代理** 页看到紧跟在机场主组后的 `Anthropic`、`Google`、`OpenAI` 三组。

### 常见调整

- **关闭 IPv6 试用**：将 [`FlClash_Optimize.js`](./FlClash_Optimize.js) 第 23 行的 `ENABLE_IPV6` 改为 `false`。
- **过滤新机场的说明项节点**：在 `SUBSCRIPTION_INFO_PATTERN` 中补充关键词。
- **增删 AI 策略组**：在 `AI_SERVICES` 中按格式增减条目，策略组与分流规则会同步生效。

---

## 二、小米 BE7000 × ShellCrash 路由器方案（[`ShellCrash/`](./ShellCrash/)）

面向小米 BE7000 原厂固件的单路由透明代理方案，采用「`/data` 存脚本与配置 + `ext4` U 盘存 Mihomo 内核 / 本地 Zashboard 面板 / Geo 数据库 + 内存 `/tmp` 运行」的混合部署架构：

- 通过 `proxy-providers` 独立槽位挂载多机场订阅，主页精简为 `默认代理`、`Anthropic`、`Google`、`OpenAI` 四个组，支持 `⚡ 自动选优`（两层顺位转移 + 全挂转 `🔗 直接连接`）与各组手动直连；
- 配合 60 秒开机延时启动、Fake-IP + IPv6 防泄漏、机场私有 DoH 精准解析模板、国内/米家/苹果国内 CDN 及 Cloudflare 隧道直连，断电重启可本地自恢复。

完整配置文件与部署参考见 [`ShellCrash/README.md`](./ShellCrash/README.md)。

---

## 致谢与许可

- 早期 FlClash 思路参考了 [Perfect-Rules](https://github.com/n0de-sudo/Perfect-Rules)。
- 路由器方案依赖与参考了 [ShellCrash](https://github.com/juewuy/ShellCrash)、[Mihomo](https://github.com/MetaCubeX/mihomo)、[Zashboard](https://github.com/Zephyruso/zashboard) 与 [xiaomi-rc06-security-research](https://github.com/Viper-Boss/xiaomi-rc06-security-research)。
- 本项目采用 [MIT License](./LICENSE) 开源。
