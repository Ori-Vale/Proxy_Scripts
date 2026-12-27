// ===============================================================================================
// 代理优化脚本 (FlClash_Optimize.js)
// ===============================================================================================
// 职责：在机场订阅原始配置上做增量定制——保留机场原有节点、策略组与分流规则，叠加底层网络
//       设置（DNS / TUN / Sniffer / NTP / IPv6 试用），并在机场主组后按字母序插入 Anthropic、
//       Google、OpenAI 三个平铺手动选择组及对应内置 GeoSite 分流规则。
// 边界：不生成地区测速组或其他业务组；不重写机场原有规则表，不硬编码机场组名；
//       不依赖任何外部 YAML 规则文件或第三方图标 CDN。
// ===============================================================================================

/**
 * FlClash / Mihomo 预处理入口函数。
 *
 * @param {Record<string, any>} config 机场订阅解析后的原始 Mihomo 配置对象。
 * @returns {Record<string, any>} 叠加个人网络设置与 AI 分流后的完整配置对象。
 */
const main = (config) => {
  // ---------------------------------------------------------------------------------------------
  // 1. 集中开关与基础常量
  // ---------------------------------------------------------------------------------------------

  // IPv6 试用总开关：一处切换，同步控制内核、DNS 与双栈 DNS 接管
  const ENABLE_IPV6 = true;

  const MIXED_PORT = 7890;                  // HTTP/SOCKS5 混合代理监听端口
  const KEEP_ALIVE_SECONDS = 30;            // TCP 长连接保活探测间隔与空闲阈值（秒）
  const TUN_MTU_BYTES = 1280;               // TUN 虚拟网卡最大传输单元，兼顾 IPv6 最小 MTU（字节）
  const NTP_INTERVAL_MINUTES = 30;          // NTP 时间自动校验间隔（分钟）

  // 过滤机场常见的非真实节点说明项，避免混入 AI 策略组
  const SUBSCRIPTION_INFO_PATTERN =
    /剩余|流量|套餐|到期|过期|重置|订阅信息|官网|公告|防失联|倍率说明|\b(?:expire|traffic|reset|usage|validity)\b/i;

  // ---------------------------------------------------------------------------------------------
  // 2. 节点地区识别表与 AI 服务定义（仅用于筛选 AI 节点，不生成地区策略组）
  // ---------------------------------------------------------------------------------------------

  // 容易与普通英文单词撞车的两字母代码（如 IT / MY / IN / ID / DE）严格要求大写且带非字母边界，
  // 中文与完整英文地名则允许忽略大小写匹配。
  const REGION_PATTERNS = {
    "香港": [/香港/, /(?:^|[^A-Za-z])(?:HK|HKG)(?=$|[^A-Za-z])/i, /Hong\s*Kong/i],
    "澳门": [/澳门|澳門/, /(?:^|[^A-Za-z])(?:MO|MFM)(?=$|[^A-Za-z])/, /Macau|Macao/i],
    "台湾": [/台湾|台灣/, /(?:^|[^A-Za-z])(?:TW|TPE|KHH|TSA)(?=$|[^A-Za-z])/i, /Taiwan|Taipei/i],
    "日本": [/日本/, /(?:^|[^A-Za-z])(?:JP|NRT|HND|KIX|CTS|FUK)(?=$|[^A-Za-z])/i, /Japan|Tokyo|Osaka/i],
    "新加坡": [/新加坡|狮城/, /(?:^|[^A-Za-z])(?:SG|SIN|XSP)(?=$|[^A-Za-z])/i, /Singapore/i],
    "韩国": [/韩国|韓國/, /(?:^|[^A-Za-z])(?:KR|ICN|GMP|PUS)(?=$|[^A-Za-z])/i, /Korea|Seoul/i],
    "美国": [/美国|美國/, /(?:^|[^A-Za-z])(?:US|USA|LAX|SFO|JFK|SJC|SEA|ORD|DFW)(?=$|[^A-Za-z])/i, /United\s*States|America|Los\s*Angeles|San\s*Jose|New\s*York/i],
    "加拿大": [/加拿大/, /(?:^|[^A-Za-z])(?:CA|YYZ|YVR|YUL)(?=$|[^A-Za-z])/, /Canada|Toronto|Vancouver|Montreal/i],
    "英国": [/英国|英國/, /(?:^|[^A-Za-z])(?:UK|GB|LHR|MAN)(?=$|[^A-Za-z])/, /United\s*Kingdom|England|London|Manchester/i],
    "澳大利亚": [/澳大利亚|澳洲/, /(?:^|[^A-Za-z])(?:AU|SYD|MEL|BNE)(?=$|[^A-Za-z])/, /Australia|Sydney|Melbourne/i],
    "新西兰": [/新西兰|紐西蘭/, /(?:^|[^A-Za-z])(?:NZ|AKL)(?=$|[^A-Za-z])/, /New\s*Zealand|Auckland/i],
    "德国": [/德国|德國/, /(?:^|[^A-Za-z])(?:DE|FRA|MUC|BER)(?=$|[^A-Za-z])/, /Germany|Frankfurt|Berlin|Munich/i],
    "法国": [/法国|法國/, /(?:^|[^A-Za-z])(?:FR|CDG|PAR)(?=$|[^A-Za-z])/, /France|Paris/i],
    "荷兰": [/荷兰|荷蘭/, /(?:^|[^A-Za-z])(?:NL|AMS)(?=$|[^A-Za-z])/, /Netherlands|Amsterdam/i],
    "瑞士": [/瑞士/, /(?:^|[^A-Za-z])(?:CH|ZRH|GVA)(?=$|[^A-Za-z])/, /Switzerland|Zurich|Geneva/i],
    "瑞典": [/瑞典/, /(?:^|[^A-Za-z])(?:SE|ARN)(?=$|[^A-Za-z])/, /Sweden|Stockholm/i],
    "意大利": [/意大利|義大利/, /(?:^|[^A-Za-z])(?:IT|MIL|MXP|FCO)(?=$|[^A-Za-z])/, /Italy|Milan|Rome/i],
    "西班牙": [/西班牙/, /(?:^|[^A-Za-z])(?:ES|MAD|BCN)(?=$|[^A-Za-z])/, /Spain|Madrid|Barcelona/i],
    "葡萄牙": [/葡萄牙/, /(?:^|[^A-Za-z])(?:PT|LIS)(?=$|[^A-Za-z])/, /Portugal|Lisbon/i],
    "爱尔兰": [/爱尔兰|愛爾蘭/, /(?:^|[^A-Za-z])(?:IE|DUB)(?=$|[^A-Za-z])/, /Ireland|Dublin/i],
    "波兰": [/波兰|波蘭/, /(?:^|[^A-Za-z])(?:PL|WAW)(?=$|[^A-Za-z])/, /Poland|Warsaw/i],
    "印度": [/印度(?!尼西亚|尼西亞)/, /(?:^|[^A-Za-z])(?:IN|BOM|DEL|BLR)(?=$|[^A-Za-z])/, /\bIndia\b|Mumbai|Delhi/i],
    "马来西亚": [/马来西亚|馬來西亞/, /(?:^|[^A-Za-z])(?:MY|KUL)(?=$|[^A-Za-z])/, /Malaysia|Kuala\s*Lumpur/i],
    "泰国": [/泰国|泰國/, /(?:^|[^A-Za-z])(?:TH|BKK)(?=$|[^A-Za-z])/, /Thailand|Bangkok/i],
    "越南": [/越南/, /(?:^|[^A-Za-z])(?:VN|SGN|HAN)(?=$|[^A-Za-z])/, /Vietnam|Ho\s*Chi\s*Minh|Hanoi/i],
    "菲律宾": [/菲律宾|菲律賓/, /(?:^|[^A-Za-z])(?:PH|MNL)(?=$|[^A-Za-z])/, /Philippines|Manila/i],
    "印度尼西亚": [/印度尼西亚|印尼/, /(?:^|[^A-Za-z])(?:ID|CGK)(?=$|[^A-Za-z])/, /Indonesia|Jakarta/i],
    "巴西": [/巴西/, /(?:^|[^A-Za-z])(?:BR|GRU)(?=$|[^A-Za-z])/, /Brazil|Sao\s*Paulo/i],
    "墨西哥": [/墨西哥/, /(?:^|[^A-Za-z])(?:MX|MEX)(?=$|[^A-Za-z])/, /Mexico/i],
    "阿联酋": [/阿联酋|迪拜/, /(?:^|[^A-Za-z])(?:AE|DXB)(?=$|[^A-Za-z])/, /United\s*Arab\s*Emirates|Dubai/i],
  };

  // Anthropic 与 OpenAI 官方支持地区（不含香港、澳门）
  const COMMON_AI_REGIONS = new Set([
    "台湾", "日本", "新加坡", "韩国", "美国", "加拿大", "英国",
    "澳大利亚", "新西兰", "德国", "法国", "荷兰", "瑞士", "瑞典",
    "意大利", "西班牙", "葡萄牙", "爱尔兰", "波兰", "印度", "马来西亚", "泰国",
    "越南", "菲律宾", "印度尼西亚", "巴西", "墨西哥", "阿联酋",
  ]);

  // Google 组涵盖 Gemini 与 Google 账号/API 生态，保留香港与澳门地区
  const GOOGLE_AI_REGIONS = new Set([
    ...COMMON_AI_REGIONS,
    "香港",
    "澳门",
  ]);

  // 数据驱动定义三组生态策略组（按字母序排列）及对应的 Mihomo 内置 GeoSite 字典名称
  const AI_SERVICES = [
    { name: "Anthropic", geosites: ["anthropic"], allowedRegions: COMMON_AI_REGIONS },
    { name: "Google", geosites: ["google-gemini", "google"], allowedRegions: GOOGLE_AI_REGIONS },
    { name: "OpenAI", geosites: ["openai"], allowedRegions: COMMON_AI_REGIONS },
  ];

  // ---------------------------------------------------------------------------------------------
  // 3. 辅助函数
  // ---------------------------------------------------------------------------------------------

  /**
   * 识别单个节点名称所属的地区标签。
   *
   * @param {string} proxyName 节点名称。
   * @returns {string | null} 匹配到的地区名；未识别时返回 null。
   */
  function detectRegion(proxyName) {
    const text = String(proxyName || "");
    for (const [region, patterns] of Object.entries(REGION_PATTERNS)) {
      if (patterns.some((pattern) => pattern.test(text))) {
        return region;
      }
    }
    return null;
  }

  /**
   * 推断机场订阅的默认兜底目标组名，避免硬编码特定机场名称。
   * 当某个 AI 组在当前订阅里没有匹配到任何可用节点时，用该目标兜底以防内核报错。
   *
   * @param {Array<Record<string, any>>} groups 保留的机场原有策略组列表。
   * @param {Array<string>} rules 机场原有分流规则列表。
   * @returns {string} 可用的兜底策略组名或内置动作 "DIRECT"。
   */
  function resolveFallbackTarget(groups, rules) {
    const validGroupNames = new Set(groups.map((group) => group.name));
    const builtinTargets = new Set(["DIRECT", "REJECT", "REJECT-DROP", "PASS"]);

    // 优先复用原规则里 MATCH 兜底指向的目标
    for (let i = rules.length - 1; i >= 0; i -= 1) {
      const ruleText = String(rules[i] || "").trim();
      const upperRule = ruleText.toUpperCase();
      if (upperRule.startsWith("MATCH,") || upperRule.startsWith("FINAL,")) {
        const parts = ruleText.split(",");
        const target = parts.length > 1 ? parts[1].trim() : "";
        if (target && (validGroupNames.has(target) || builtinTargets.has(target))) {
          return target;
        }
      }
    }

    // 其次取机场自带的第一个手动选择组，最后兜底直连
    const firstSelectGroup = groups.find((group) => group.type === "select");
    if (firstSelectGroup && firstSelectGroup.name) {
      return firstSelectGroup.name;
    }
    return groups[0] && groups[0].name ? groups[0].name : "DIRECT";
  }

  /**
   * 判断一条规则是否属于应当保留在 AI 规则之前的局域网 / 私有地址直连规则。
   *
   * @param {string} rule 单条 Mihomo 分流规则文本。
   * @returns {boolean} 属于顶部局域网或私有地址直连规则时返回 true。
   */
  function isTopPrivateDirectRule(rule) {
    const text = String(rule || "").trim();
    const parts = text.split(",").map((part) => part.trim());
    if (parts.length < 3) {
      return false;
    }

    const [type, payload, target] = parts;
    if (target !== "DIRECT") {
      return false;
    }

    const privateDomains = new Set(["lan", "local", "localhost", "home.arpa", "private"]);
    const privateCidrs = [
      "127.0.0.0/8",
      "10.0.0.0/8",
      "172.16.0.0/12",
      "192.168.0.0/16",
      "169.254.0.0/16",
      "::1/128",
      "fc00::/7",
      "fe80::/10",
    ];

    if ((type === "DOMAIN-SUFFIX" || type === "GEOSITE") && privateDomains.has(payload.toLowerCase())) {
      return true;
    }
    if ((type === "IP-CIDR" || type === "IP-CIDR6") && privateCidrs.includes(payload.toLowerCase())) {
      return true;
    }
    return type === "GEOIP" && payload.toLowerCase() === "private";
  }

  // ---------------------------------------------------------------------------------------------
  // 4. 基础运行设置与配置记忆
  // ---------------------------------------------------------------------------------------------

  config["mixed-port"] = MIXED_PORT;
  config["mode"] = "rule";
  config["unified-delay"] = true;
  config["tcp-concurrent"] = true;
  config["log-level"] = "error";
  config["ipv6"] = ENABLE_IPV6;
  config["allow-lan"] = false;
  config["find-process-mode"] = "always";
  config["keep-alive-interval"] = KEEP_ALIVE_SECONDS;
  config["keep-alive-idle"] = KEEP_ALIVE_SECONDS;
  config["disable-keep-alive"] = false;

  config["profile"] = {
    "store-selected": true,
    "store-fake-ip": true,
  };

  // ---------------------------------------------------------------------------------------------
  // 5. DNS、TUN、Sniffer 与 NTP 底层网络接管
  // ---------------------------------------------------------------------------------------------

  const rawProxies = Array.isArray(config["proxies"]) ? config["proxies"] : [];
  const origDns = config["dns"] && typeof config["dns"] === "object" ? config["dns"] : {};
  const defaultDomesticDoh = ["https://dns.alidns.com/dns-query", "https://doh.pub/dns-query"];

  // 仅保留机场原订阅用于解析自身节点入口的私有 DNS，避免强行覆盖后导致部分机场全部超时，
  // 同时不改变日常网页浏览的海外加密 DoH 与防 DNS 泄露策略。
  const proxyServerHosts = new Set(
    rawProxies
      .map((proxy) => (proxy && typeof proxy.server === "string" ? proxy.server.trim().toLowerCase() : ""))
      .filter((host) => host && !/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) && !host.includes(":"))
  );

  const preservedProxyNameservers =
    Array.isArray(origDns["proxy-server-nameserver"]) && origDns["proxy-server-nameserver"].length > 0
      ? origDns["proxy-server-nameserver"]
      : defaultDomesticDoh;

  const preservedProxyPolicy = {};
  if (origDns["proxy-server-nameserver-policy"] && typeof origDns["proxy-server-nameserver-policy"] === "object") {
    Object.assign(preservedProxyPolicy, origDns["proxy-server-nameserver-policy"]);
  }
  if (origDns["nameserver-policy"] && typeof origDns["nameserver-policy"] === "object") {
    for (const [rawKey, value] of Object.entries(origDns["nameserver-policy"])) {
      const keys = String(rawKey).split(",").map((item) => item.trim()).filter(Boolean);
      for (const key of keys) {
        const normalized = key.toLowerCase().replace(/^\+\./, "").replace(/^\*\./, "");
        if (proxyServerHosts.has(normalized) && !(key in preservedProxyPolicy)) {
          preservedProxyPolicy[key] = value;
        }
      }
    }
  }

  config["dns"] = {
    "enable": true,
    "listen": "0.0.0.0:53",
    "prefer-h3": false,
    "ipv6": ENABLE_IPV6,
    "enhanced-mode": "fake-ip",
    "fake-ip-range": "172.19.0.1/16",
    "fake-ip-filter": [
      "+.lan",
      "+.local",
      "+.localhost",
      "+.home.arpa",
      "time.*.com",
      "time.*.gov",
      "pool.ntp.org",
      "+.push.apple.com",
      "mesu.apple.com",
      "swscan.apple.com",
      "captive.apple.com",
      "connectivitycheck.gstatic.com",
      "connectivitycheck.android.com",
      "www.msftconnecttest.com",
      "www.msftncsi.com",
    ],
    "default-nameserver": ["223.5.5.5", "119.29.29.29"],
    // 未知/海外域名走代理访问基于 IP 的海外 DoH，且不设 fallback 并发国内 DNS，避免国内 DNS 泄露
    "respect-rules": true,
    "nameserver": ["https://1.1.1.1/dns-query", "https://8.8.8.8/dns-query"],
    "nameserver-policy": {
      "geosite:cn": defaultDomesticDoh,
      "geosite:private": defaultDomesticDoh,
    },
    "proxy-server-nameserver": preservedProxyNameservers,
    "direct-nameserver": defaultDomesticDoh,
  };

  if (Object.keys(preservedProxyPolicy).length > 0) {
    config["dns"]["proxy-server-nameserver-policy"] = preservedProxyPolicy;
  }

  config["tun"] = {
    "enable": true,
    "device": "FlClash",
    "stack": "gvisor",
    // 开启 IPv6 时用 any:53 同时接管 IPv4/IPv6 的 DNS 请求，防止 IPv6 流量绕过代理 DNS
    "dns-hijack": ENABLE_IPV6 ? ["any:53", "tcp://any:53"] : ["0.0.0.0:53"],
    "auto-route": true,
    "auto-detect-interface": false,
    "strict-route": true,
    "mtu": TUN_MTU_BYTES,
    "inet4-address": ["172.19.0.1/30"],
    "auto-redirect": false,
    "disable-icmp-forwarding": true,
  };

  config["sniffer"] = {
    "enable": true,
    "parse-pure-ip": true,
    "force-dns-mapping": true,
    "override-destination": true,
    "sniff": {
      "HTTP": { "ports": [80, "8080-8880"] },
      "TLS": { "ports": [443, 8443] },
      "QUIC": { "ports": [443, 8443] },
    },
    "skip-domain": ["+.push.apple.com", "+.mijia.cloud"],
  };

  config["ntp"] = {
    "enable": true,
    "write-to-system": false,
    "server": "time.apple.com",
    "port": 123,
    "interval": NTP_INTERVAL_MINUTES,
  };

  // ---------------------------------------------------------------------------------------------
  // 6. 增量合并策略组（保留机场原有组，在机场主组后插入三个平铺 AI 组）
  // ---------------------------------------------------------------------------------------------

  // 保持订阅原始节点顺序，仅剔除订阅说明项；界面展示排序交给 FlClash 代理页设置
  const availableNodeNames = rawProxies
    .filter((proxy) => proxy && proxy.name && !SUBSCRIPTION_INFO_PATTERN.test(String(proxy.name)))
    .map((proxy) => proxy.name);

  const aiGroupNames = new Set(AI_SERVICES.map((service) => service.name));
  const rawGroups = Array.isArray(config["proxy-groups"]) ? config["proxy-groups"] : [];
  // 剔除同名 AI 组保证多次执行脚本幂等，其余机场原有组完整保留
  const preservedGroups = rawGroups.filter((group) => group && group.name && !aiGroupNames.has(group.name));

  const rawRules = Array.isArray(config["rules"]) ? config["rules"] : [];
  const fallbackTarget = resolveFallbackTarget(preservedGroups, rawRules);

  const aiGroups = AI_SERVICES.map((service) => {
    const matchedNodes = availableNodeNames.filter((nodeName) => {
      const region = detectRegion(nodeName);
      return region !== null && service.allowedRegions.has(region);
    });

    return {
      "name": service.name,
      "type": "select",
      "proxies": matchedNodes.length > 0 ? matchedNodes : [fallbackTarget],
    };
  });

  const mainGroupIndex = preservedGroups.findIndex((group) => group.name === fallbackTarget);
  const groupInsertIndex = mainGroupIndex >= 0 ? mainGroupIndex + 1 : (preservedGroups.length > 0 ? 1 : 0);
  config["proxy-groups"] = [
    ...preservedGroups.slice(0, groupInsertIndex),
    ...aiGroups,
    ...preservedGroups.slice(groupInsertIndex),
  ];

  // ---------------------------------------------------------------------------------------------
  // 7. 增量插入 AI 分流规则（完整保留机场原有规则与国内直连行为）
  // ---------------------------------------------------------------------------------------------

  const aiRules = AI_SERVICES.flatMap((service) =>
    service.geosites.map((geosite) => `GEOSITE,${geosite},${service.name}`)
  );
  const aiRuleSet = new Set(aiRules);

  // 先移除已有的同名 AI 规则以保证幂等，其余机场规则（含 GeoIP,cn 直连与末尾 MATCH）原样保留
  const preservedRules = rawRules.filter((rule) => !aiRuleSet.has(String(rule || "").trim()));

  // 将 AI 规则插在顶部连续的局域网/私有地址直连规则之后，确保既不劫持局域网，又不被其他规则抢先匹配
  let insertIndex = 0;
  while (insertIndex < preservedRules.length && isTopPrivateDirectRule(preservedRules[insertIndex])) {
    insertIndex += 1;
  }

  config["rules"] = [
    ...preservedRules.slice(0, insertIndex),
    ...aiRules,
    ...preservedRules.slice(insertIndex),
  ];

  return config;
};
