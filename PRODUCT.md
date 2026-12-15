# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

ClashConfig 优先服务已有原始订阅、需要精细控制 DNS、流量分流和节点筛选的 Mihomo 或 Stash 用户。首次使用者可以借助引导选择 DNS 策略。自部署用户还可以通过 CLI 管理和分享 Token 订阅。

## Product Purpose

把已有订阅转换为适合目标客户端的配置，让用户按自己的联网需求选择 DNS、分流和节点。流程完成时，用户能将生成的订阅导入客户端，并按需要核对对应客户端的 YAML 配置。

## Positioning

同一个转换链接可由服务端按请求的 User-Agent 输出 Mihomo 或 Stash 配置。用户在网页上调整转换策略，通过客户端预览确认输出差异。自部署实例还可以通过 Token 在服务端维护订阅与参数。

## Operating Context

- 首次引导用常访问的网站、DNS 隐私和主动解析等问题帮助用户选择策略。用户可以在引导中粘贴原始订阅，也可以留到首页填写。引导完成状态及选定的 DNS 策略保存在当前浏览器。
- 用户在首页生成订阅链接，可直接尝试打开 Clash 客户端、手动复制、通过二维码传递，或选择目标客户端预览 YAML。
- Cloudflare Workers 提供订阅转换和 Token 订阅。自部署用户通过 CLI 管理存放在 Cloudflare KV 的 Token 配置，并用生成的链接在客户端订阅或分享。

## Capabilities and Constraints

- 网页支持选择 DNS 和未命中规则时的解析策略，并按地区、计费倍率和节点名称筛选。高级设置还包括配置优化、QUIC 和日志级别。
- Mihomo 和 Stash 使用各自的配置分支。当前生成器对 Stash 的 `strict` DNS 选项按 `direct` 输出。Mihomo 裸核请求需要由用户提供可识别的 User-Agent。
- 网页在浏览器本地使用 Deflate Raw 压缩配置，编码到 `p` 参数中。链接和二维码未加密，可还原原始订阅地址及落地凭据。接口也支持 `sub` 和 `landing` 等明文参数。Token 模式通过 CLI 管理落地配置，持有 Token 链接的人可以获取包含凭据的生成配置。

## Brand Commitments

产品名为 ClashConfig。操作界面使用简短中文，沿用订阅、导入、DNS、分流、节点和 Token 等用户在 Clash 生态里会遇到的术语。

## Evidence on Hand

- `README.md` 记录转换接口、客户端兼容范围、自部署和 CLI 的使用方式。
- `src/client/pages/setup-guide/` 和 `src/client/pages/home/` 分别提供首次引导和订阅操作流程的现有实现。
- `public/og.png`、`public/favicon.ico` 和 `public/site.webmanifest` 记录已使用的分享图、站点图标和应用名称。

## Product Principles

- 让进阶用户掌控会影响解析、分流和节点可用性的选项，并能核对实际生成的配置。
- 在选择发生时解释实际后果，例如哪些域名可能交给国内 DNS，以及跳过主动解析会怎样影响直连。
- 以目标客户端的输出为准。影响使用结果的兼容差异应出现在选择或导入流程里。
- 让生成、核对和导入形成完整流程。直接导入之外，提供可复制的订阅链接和二维码。
- 在分享订阅时说明持有链接的人可以获取哪些信息，尤其是包含落地代理凭据的配置。

## Accessibility & Inclusion

操作界面应支持键盘使用并提供清晰的焦点状态。尊重系统的减少动态效果设置，减少动效时仍应清楚显示选中状态。
