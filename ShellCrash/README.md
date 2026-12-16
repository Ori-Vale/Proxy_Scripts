# 小米 BE7000 × ShellCrash 极简全手动部署方案

面向单台小米 BE7000 官方固件的路由器透明代理配置方案。保住原厂满血 Wi-Fi 7 与米家生态，不刷第三方固件、不引入旁路由或虚拟机，通过「内置 `/data` + 外接 `ext4` U 盘 + 内存 `/tmp` 运行」的混合部署实现稳定自恢复。

## 包含文件

- [`config.yaml`](./config.yaml)：多机场独立 `proxy-providers` 槽位、4 个前端核心组（`默认代理`、`Anthropic`、`Google`、`OpenAI`）、隐藏的三层智能选优引擎、虚拟直连节点 `🔗 直接连接` 与分流规则（已脱敏，需自行填入订阅链接）。
- [`user.yaml`](./user.yaml)：TCP 长连接保活、节点选择记忆与每周自动更新 Geo 数据库开关。
- [`fake_ip_filter`](./fake_ip_filter)：米家设备、小米云服务与 Apple 推送的 Fake-IP 放行白名单。

## 架构要点

1. **混合存储（适配小闪存）**
   - 内置 `/data/ShellCrash`：仅保留 ShellCrash 本体脚本与配置文件，控制占用在约 1～2 MB。
   - 外接 `ext4` U 盘（`$BINDIR`，例如 `/mnt/usb-xxxx/ShellCrash`）：存放 `CrashCore.raw`（Mihomo 内核）、`ui/`（本地 Zashboard 面板）、`GeoSite.dat`、`Country.mmdb`、`ruleset/cn.mrs` 与 `providers/` 订阅缓存；建议将 `/data/ShellCrash/ui` 软链接至 U 盘 `ui/`，避免面板更新占满 `/data`。
   - 内存 `/tmp/ShellCrash`：运行态软链接与合并生成的最终运行配置。
2. **防重启抢跑**
   - 在 ShellCrash「启动设置」中开启 **60 秒开机延时启动**（`start_delay=60`），等待路由器完成 USB 挂载后再拉起服务与防火墙规则。
3. **多机场解耦、4 面板组与三层智能选优**
   - 通过独立 `proxy-providers` 槽位同时挂载 `主机场` 与 `备用机场`（每 24 小时后台静默更新）。单换某家机场时，只需修改对应槽位的 `url` 并删除 `./providers/` 下对应缓存文件。
   - 面板主页保持 **4 个核心组**（辅助自动组均设 `hidden: true` 默认隐藏，需要查看时可在 Zashboard 打开「管理隐藏代理组」）：
     - **`默认代理`**：顶部分别列出 **`⚡ 自动选优`** 与 **`🔗 直接连接`**，下方按提供商分块展示两家机场纯节点，可随时在「全自动选优 / 临时直连 / 固定单节点」之间一键切换。
     - **`⚡ 自动选优`**（三层隐藏引擎）：
       1. 内部测速池（`⚙️ 主机场选优`、`⚙️ 备用机场选优`）：各机场内部每 10 分钟测一轮（`50ms` 防抖容差、`1600ms` 门槛自动避开慢握手节点），利用 `lazy: true` 在正常使用主机场时不额外消耗备用机场测速请求；
       2. 主备延迟门槛层（`⚙️ 主备选优`）：每 30 秒检查一次，优先死守 `主机场`，仅当建连+测速总耗时超过 `1600ms` 连续 3 次时才切至 `备用机场`，两家均慢时留在主机场不乱跳；
       3. 全挂兜底层（`⚡ 自动选优`）：每 60 秒检查一次，当两家机场全部节点超时（`5 秒` 连续 3 次失败）时自动兜底切至 **`🔗 直接连接`**。
     - **`Anthropic`**：独立手动选择非港/澳可用节点（`GEOSITE,anthropic`），顶部附带 `🔗 直接连接` 备用。
     - **`OpenAI`**：独立手动选择非港/澳可用节点（`GEOSITE,openai`），顶部附带 `🔗 直接连接` 备用。
     - **`Google`**：涵盖 `GEOSITE,google-gemini` 与 `GEOSITE,google`（统一处理 Gemini 与 Google 账号/API 生态，按需保留香港/澳门节点），顶部附带 `🔗 直接连接` 备用。
4. **防泄漏、隧道直连与本地交互**
   - 由 ShellCrash 托管 `Mix` 透明代理与 `mix` Fake-IP DNS 模式，同步纳管 IPv4 与 IPv6（`ipv6_redir=ON`、`ipv6_dns=ON`），并开启域名嗅探（`sniffer=ON`）。
   - 国内与私有域名走国内加密 DoH，未知及海外域名通过代理查询 `1.1.1.1` / `8.8.8.8` DoH；米家、局域网与 Cloudflare 隧道（`argotunnel.com`）通过规则与 `fake_ip_filter` 保持直连（个人域名可参考配置文件注释按需放行）。
   - 使用存放在 U 盘的本地 Zashboard 面板（例如 `http://192.168.31.1:1001/ui`），不依赖公网在线面板，可添加到手机主屏幕使用。

## 部署参考流程

> 以下为关键步骤摘要；解锁 SSH 与 ShellCrash 底层安装命令请以上游项目最新文档为准。

1. **解锁与固化 SSH**：准备 `ext4` 格式 U 盘，按 [xiaomi-rc06-security-research](https://github.com/Viper-Boss/xiaomi-rc06-security-research) 开启 SSH；建议将路由器 `/etc/dropbear/dropbear_rsa_host_key` 备份至 `/data/ShellCrash/configs/dropbear_rsa_host_key`（配合持久化脚本防止重启后密钥变更）。
   - 若使用新版 macOS OpenSSH 10.x 连接路由器老版 `dropbear` 遇握手中断，可在 `~/.ssh/config` 中将 `HostKeyAlgorithms` 与 `PubkeyAcceptedAlgorithms` 显式设为 `ssh-rsa`（不带 `+` 前缀）。
2. **安装 ShellCrash**：安装至 `/data/ShellCrash`，小闪存自定义目录指向 U 盘目录（`/mnt/usb-xxxx/ShellCrash`），在菜单中完成：
   - 新手引导选择路由模式（`Mix` 透明代理、`mix` DNS、开启 IPv6 与 `cn_ip_route`）；
   - 设置开机延时启动（推荐 `60` 秒）；
   - 安装 Mihomo 内核、本地 Zashboard 面板与离线数据库（`Country.mmdb`、`GeoSite.dat`）；
   - 如修改面板端口（如 `1001`）和密钥，建议避开 `# $ : ; &` 引号等特殊字符。
3. **放入本目录配置**：
   - 将本目录的 [`config.yaml`](./config.yaml)（填入真实订阅链接后）放到 `/data/ShellCrash/yamls/config.yaml`；
   - 将 [`user.yaml`](./user.yaml) 放到 `/data/ShellCrash/yamls/user.yaml`；
   - 将 [`fake_ip_filter`](./fake_ip_filter) 放到 `/data/ShellCrash/configs/fake_ip_filter`。
4. **验证与收尾**：
   - 在 `shellcrash` 中启用 DNS 加密 DoH 与域名嗅探（`sniffer=ON`），启动服务并在本地 Zashboard 选好节点；
   - 测试国内直连、米家设备、AI 分流以及 DNS/IPv6 防泄漏；
   - 重启一次路由器，等待约 1～2 分钟确认自启与节点记忆自动恢复，并在路由器后台关闭自动固件升级（若不再使用 Docker，可在后台关闭 Docker 服务，但**不要弹出或拔掉 U 盘**）。

## 上游项目与致谢

- [ShellCrash](https://github.com/juewuy/ShellCrash)：路由器端管理脚本与透明代理防火墙框架
- [Mihomo](https://github.com/MetaCubeX/mihomo)：代理内核
- [Zashboard](https://github.com/Zephyruso/zashboard)：本地 Web 管理面板
- [xiaomi-rc06-security-research](https://github.com/Viper-Boss/xiaomi-rc06-security-research)：小米 BE7000 SSH 解锁与持久化思路参考
