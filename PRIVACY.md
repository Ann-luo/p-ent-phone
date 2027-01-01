# p-ent-phone 隐私政策 / Privacy Policy

**生效日期 / Effective date:** 2027-01-02

**适用版本 / Version covered:** p-ent-phone v4.7.5（Android versionCode 117，应用包名 `com.annluo.pentphone` / Android package `com.annluo.pentphone`）

**开发者 / Developer:** Ann-luo

本政策说明 p-ent-phone 如何处理你的信息。中文版与英文版含义相同。本政策依据 v4.7.5 的实际源码、Android Manifest、网络请求及本地存储逻辑编写。使用第三方服务时，你还应阅读相应服务商的隐私政策。

This policy explains how p-ent-phone handles your information. The Chinese and English versions have the same meaning. It is based on the actual source code, Android manifest, network requests, and local storage logic of v4.7.5. When you use third-party services, you should also read their privacy policies.

---

## 中文版

### 1. 适用范围与总体原则

p-ent-phone（“本应用”）是一款本地优先的个人工具，用于模拟手机桌面、与 AI 角色聊天，以及使用记忆、日记、相册、文件、音乐、小游戏等本地功能。本政策适用于包名为 `com.annluo.pentphone` 的官方 Android 版本，以及同一份源码构建的独立 HTML 单文件版（涉及浏览器存储和原生功能的部分差异见下文）。本应用无需注册开发者账号即可使用，也没有开发者提供的云同步服务。

### 2. 开发者收集哪些数据

**开发者不通过本应用收集、接收、存储、出售或共享你的个人数据。** v4.7.5 的源码与 Manifest 中没有发现开发者运营的后端服务器、账号系统、广告、统计分析、崩溃上报、遥测或其他数据收集 SDK，也没有使用广告标识符。开发者没有你本地数据的副本，因此无法读取你的聊天、记忆或文件，也无法替你恢复或删除它们。

这不代表应用完全不联网。你主动使用的 AI、MCP、天气、地图、媒体播放、更新检查等功能，会由应用**直接从你的设备**向相应第三方发送请求（见下文）。这些第三方会收到完成请求所必需的信息，并可能收到 IP 地址、请求时间、设备或浏览器 User-Agent 等常规网络信息；其处理受各自隐私政策约束，开发者不经过、不控制也无法读取这些传输。

**无需你先点按钮的自动联网。** 真实天气默认开启：应用启动并显示桌面时，会在启动后及前台可见期间约每 20 秒做一次桌面刷新检查；只要本地真实天气缓存缺失或超过约 30 分钟未更新，就可能自动向 `wttr.in` 发请求，不需要你手动打开天气或点刷新。未填写城市时，请求不携带城市名，由 `wttr.in` 根据请求的 IP 地址推测大致位置。即使你关闭“真实天气”显示，发送 AI 请求前的天气上下文准备仍可能触发该请求（详见第 6 条）。此外，启用定时查手机、主动消息、自动记忆提炼等功能后，AI 请求也可能不经你再次点击发送而自动发出（详见第 4 条）。更新检查默认关闭，只有你手动检查或主动开启后才会访问 GitHub。

### 3. 本地存储的内容与期限

本应用把数据保存在应用自己的 WebView 存储中，主要包括 `localStorage` 和 IndexedDB 数据库 `pent_db_v1`；Android 原生层还保存界面语言和加密后的密钥库数据。本地数据通常包括：

- **聊天与互动记录**：各角色、房间、话题下的消息、草稿、收藏、引用、附件、语音消息，以及同步生成的模拟短信、通话记录、朋友圈、日记、论坛等内容。
- **角色与提示内容**：角色和用户资料、头像、人设、提示词、导入的角色卡及世界书、绑定关系和相关设置。
- **记忆系统**：聊天记忆、记忆宫殿条目、自动记忆、日记等；如你启用向量检索，还包括本地保存的向量、缓存和你的检索配置。
- **媒体与文件**：你通过系统相机或文件选择器提供的照片、导入的文件和音乐、生成的头像或歌曲、壁纸及相册等；这些保存在应用私有数据中，直到你在应用内删除或清除应用数据。
- **设置与安全数据**：主题、语言、AI 渠道设置、MCP 配置、备份提醒记录、锁屏或应用锁数据、通知记录等。

**AI 小手机中的本地照片和文字副本。** “允许它偷图”是默认关闭的角色扮演功能。开启后，应用可能在本地从你的应用内相册（`pent_photos`，不是直接扫描系统相册或真实手机图库）随机挑选已有图片，缩小为 JPEG 后复制到当前角色／话题的 AI 小手机相册；每个角色／话题最多保存 30 个副本、图片与文字合计约 3.5 MB，超过时自动丢弃最旧项。它还可能在本地从你发送的聊天文字中截取最多 160 字，作为模拟“截图收藏”卡片。此功能不读取真实屏幕，也不直接上传这些照片；副本保存在 `pent_revphone_` 数据中，与主相册相互独立。你可以在该 AI 小手机的偷图设置中关闭功能或“清除全部偷图”；删除主相册原图不会自动删除副本。

这些数据保存在你的设备上，由你通过应用控制。除下文所述的可选第三方传输外，开发者不会收到副本。应用 Manifest 设置了 `android:allowBackup="false"`，不使用 Android 自动云备份来保存应用数据。本地普通数据默认未加密，主要依靠 Android 应用沙箱、设备锁和系统安全机制保护。部分记录设有自动上限并会淘汰旧内容，例如 MCP 调用历史与概要日志各最多 50 条、通知最多 50 条、收藏地点最多 30 个、AI 小手机副本最多 30 个且约 3.5 MB 上限，另有部分可重建缓存可能被自动清理。除这类自动淘汰外，数据会保留到你在应用内删除、在系统设置中清除应用数据、卸载应用，或系统/设备清除为止；开发者没有远程保留期限，也没有可代为删除的服务器副本。

HTML 单文件版使用浏览器的本地存储而不是 Android WebView 的原生密钥库；其数据保存在当前浏览器配置中，能力与原生应用不同（例如没有应用内更新等原生功能），清理浏览器数据或删除浏览器配置可能移除这些数据。

### 4. 你自行配置的第三方 AI 服务与 API Key

本应用不内置可用的 API Key，也不代为申请账号。要使用在线 AI 聊天、云游戏对弈、向量检索、生图、语音合成或语音转文字，你需要在设置或对应功能中自行填写第三方服务地址、模型和凭据。界面提示支持 OpenAI 兼容格式、Anthropic Claude 格式和 Google Gemini 格式；实际请求发往**你填写的 Base URL**，部分可选功能可单独配置其他服务地址。应用不充当这些请求的代理。

- **API Key 的存储**：在 Android 上，渠道 API Key、MCP 的 API Key 与自定义请求头、向量检索 Key、生图 Key、TTS/STT Key 等受支持凭据会优先通过 Android Keystore 中的 AES-256-GCM 密钥加密后保存在应用私有 SharedPreferences 中，配置文件只保留空字段；使用时在内存中解密并放入相应请求头。若系统密钥库不可用、写入失败或旧数据尚未迁移成功，代码可能保留普通本地存储中的明文作为兜底。因此请为设备设置锁屏，不要root或越权调试存放敏感数据的设备。HTML 单文件版没有 Android Keystore，填写在浏览器存储里的 Key 为本机明文，请勿在公用电脑填写。
- **直接发送**：启用 AI 时，应用会把你选择的功能所需内容直接发送给你配置的服务商，并在请求中携带对应 API Key 以完成鉴权。服务商因此能知道你使用的账号凭据、模型、使用时间、请求内容和 IP 等。不要把 Key 填入不可信的 Base URL 或转发服务。
- **可能发送的内容**：根据你使用的功能和当前上下文，聊天请求可能包含你输入的文字及所附内容、当前话题的聊天历史、角色人设与系统提示、角色卡内容、匹配到的世界书条目、召回的相关记忆、当前日期时间和天气上下文，以及启用工具时来自 MCP 的工具定义、调用参数和返回结果。日记、朋友圈、群聊、通话模拟、写歌、云游戏等由模型生成的功能也会把其提示和必要上下文发送给同一配置的模型服务。具体发送范围以相应功能的代码和你的设置（如记忆、工具、上下文开关）为准。
- **自动发起的 AI 请求与查手机。** 当你启用定时查手机、主动消息、自动记忆提炼等可设置功能后，应用可能在运行期间自动向已配置的模型服务商发出请求，无需你再次点击发送，并可能产生第三方 API 费用。自动记忆提炼会把用于提取的近期对话文本发给模型（单次最多取最近 100 条聊天消息作为提炼材料）；其他自动功能会发送生成所需提示与上下文。查手机与反查手机（手动或定时）会把所选角色→话题范围内的应用内数据发给模型：最近聊天与统计、记忆条目与记忆宫殿摘要、最近日记、最近短信、朋友圈摘要、本话题的论坛帖子标题，以及应用内相册／文件／音乐的数量；手动逐项查看时还可能包含最近一张照片的保存日期。这里的“手机数据”是应用内模拟的数据，不是读取你现实手机的短信、通讯录、通话记录、系统相册或文件。
- **其他可选 AI 接口**：启用 TTS API 时，会把待朗读文本（最多约 600 字符）发送到配置的语音端点；启用 STT API 时，会把录音音频上传到配置的转写端点；启用向量检索时，会把待索引或检索的记忆／查询文本发送到配置的 `/embeddings` 端点；启用生图 API 时，会把提示词及构建头像所需的角色／记忆上下文发送到配置的图像端点。系统自带语音模式由设备或操作系统的语音服务提供，适用系统服务商的规则。
- **远程图片与头像。** 生图 API 可能返回图片 URL；头像、朋友圈等也支持 HTTP(S) 图片地址。显示这些内容时，WebView 会直接向相应图片主机或 CDN 发起请求，该第三方会收到你的 IP 及常规请求信息。加载远程图片可能自动发生，并不限于你点击某个链接；远程图片 URL 或数据可能保存在本机的头像、朋友圈资料或备份中。请只使用可信的图片服务和链接。
- **传输安全**：请求直接由 WebView 发出。应用允许你配置 HTTP（明文）地址，且 Manifest 开启了 `android:usesCleartextTraffic="true"`；通过 HTTP 发送的内容和密钥没有传输加密保护。请仅使用你信任的、支持 HTTPS 的服务商和地址。

第三方 AI 服务商如何存储、使用、训练或向其他方提供请求数据，由它自己的条款和隐私政策决定，开发者无法控制。请勿向不可信的模型、MCP 或其他第三方发送你不愿其知悉的敏感内容。

### 5. MCP 工具与第三方服务的数据传输

MCP 工具功能允许你在设置中添加**远程 HTTP(S) MCP 服务器**（不支持本地 stdio 服务器）。你需要提供服务器地址、可选的 API Key 和自定义请求头。应用会直连该地址发送 JSON-RPC 请求，包括初始化、获取工具列表，以及在你于聊天中启用该工具并由 AI 决定调用时发送的 `tools/call` 名称和参数。服务器会收到认证凭据及该次调用的参数，参数可能来自聊天上下文，因而可能包含相关个人信息或聊天内容。

MCP 服务器返回的工具结果会被送回你所配置的模型服务商，用于生成对当前消息的回复，并可能在本次工具调用循环中被后续模型请求继续携带。应用还会在本地保存 MCP 配置、工具元数据和本地调用历史（含结果正文；最多 50 条、每条详情上限 32,000 字符、总量上限 256,000 字符）。本地 MCP 调用历史不进入全量备份，也不会作为普通聊天历史长期回放，但可在 MCP 设置中清空；普通 MCP 概要日志也可清除。

你可以导出／导入 MCP 服务器配置：导出内容仅含服务器名称和去掉查询参数、片段的 HTTP(S) URL，不含 API Key、自定义请求头、工具权限或调用历史；但该处理不会删除 URL 路径本身，若你把敏感信息写进路径，它仍会留在导出文件中。第三方 MCP 服务器如何收集或使用数据，由该服务器运营方负责，开发者不参与其运行，也无法访问其数据。

### 6. 定位、天气、地图、相机、麦克风、文件、通知与更新

- **定位与天气（默认开启并自动刷新）**：应用没有在 Manifest 中声明 `ACCESS_FINE_LOCATION`、`ACCESS_COARSE_LOCATION` 权限，也没有调用设备 GPS 定位。真实天气**默认开启**：应用启动并显示桌面后，会立即并在前台可见期间约每 20 秒检查一次；本地真实天气缓存缺失或超过约 30 分钟未更新时，会自动向 `https://wttr.in` 发请求，无需你手动打开天气或点刷新（失败后有短暂冷却）。若你填了城市，请求发送该城市名；若留空，请求不携带城市名，由 `wttr.in` 根据你的 IP 地址推测大致位置。每次生成 AI 回复前，应用还可能刷新天气上下文（不受“真实天气”显示开关控制）；获取到的地区、天气、温度等会缓存在本机并可能随模型请求发送给配置的模型服务商。关闭“真实天气”只会把桌面显示切换为本地虚拟天气，**不等于关闭联网，也不能阻止 AI 请求前的天气上下文刷新**。若不希望共享城市名，请不要填写具体城市。
- **地图**：地图搜索把你在搜索框输入的地名发送到 `https://nominatim.openstreetmap.org` 进行地理编码；随后地图页面会加载 `https://www.openstreetmap.org` 的内嵌地图，地址中含查询所得的经纬度范围。点击“在地图网打开”会在浏览器打开 OpenStreetMap 搜索页。收藏的地点名仅保存在本机。应用不会把设备 GPS 坐标发给地图服务。
- **相机与相册**：Manifest 未声明 `CAMERA` 权限。拍照入口通过系统 `ACTION_IMAGE_CAPTURE` 委托系统相机应用，照片先写入应用私有缓存，再导入应用内相册；不会自动写入系统相册。只有你主动执行“保存到相册／导出”时，应用才会通过 MediaStore 写入系统图片目录（如 `Pictures/p-ent-phone`）。相册中的其他图片通过系统文件选择器（SAF）由你挑选，应用只读取你选中的内容。应用可保存你明确选择导出的图片。
- **麦克风与语音**：应用声明 `RECORD_AUDIO`，但只在用户点击语音输入或按住说话时请求运行时授权并录音，不会在后台偷偷录音。语音转文字 API 模式会把录下的音频发送给你配置的 STT 端点；系统语音识别模式由系统／浏览器提供的识别服务处理，可能受系统服务商政策约束。按住说话的短语音消息会把不超过约 1.2 MB 的原声作为数据 URL 保存在本地聊天记录中，不上传到开发者服务器。TTS API 模式会把待朗读文本发送到你配置的 TTS 端点；系统 TTS 由设备语音引擎处理。
- **文件与媒体**：导入文件、图片、音乐通过系统选择器或文件读取接口进行，应用只访问你明确选取的文件（Android 自身仍可能有系统级文件访问）；导入内容保存在本地 IndexedDB。头像、朋友圈等支持 HTTP(S) 图片地址，显示时会直接加载远程图片并连接对应主机（见第 4 条）。歌单支持用户提供的直链和第三方平台嵌入播放器：YouTube、哔哩哔哩、网易云音乐、QQ 音乐可能在播放时以 iframe 加载其页面，酷狗、酷我、汽水音乐、抖音等则跳转到浏览器或对应应用；这些第三方会收到网络请求及可能的设备信息，并可能使用 Cookie 或本地存储，适用其自身政策。你填写的其他自定义链接也会在点击后由浏览器打开第三方网站。
- **通知、震动与更新**：应用声明 `POST_NOTIFICATIONS`，仅用于本地提醒、AI 主动消息或闹钟等通知；没有开发者推送服务器，也不使用远程推送令牌。震动仅用于本地交互反馈。声明 `REQUEST_INSTALL_PACKAGES` 只用于应用内更新：在线检查 GitHub Releases 默认关闭；你手动检查或自行开启后，应用会访问 `https://api.github.com`；只有你确认下载时才会从 `github.com` 的官方 Release 下载 APK 到应用缓存，并交给 Android 系统安装器（系统仍会要求你授权安装未知应用），不会静默安装。更新检查和下载会向 GitHub 暴露常规网络信息。
- **其他系统交互**：本应用可能通过系统相机、文件选择器、分享面板、浏览器和系统安装器与其他应用交互；这些组件由操作系统或其他提供方控制，其数据处理适用各自规则。应用商店（包括 Uptodown）及操作系统自身收集的信息由它们独立负责，不属于本应用开发者控制范围。

### 7. 导入、导出、备份与删除

- **完整备份导出**：设置中的备份导出由你手动触发。Android 上可保存到 `Download/p-ent-phone/`（API 29+，通过 MediaStore）或旧系统的应用外部文件目录，或通过系统分享选择目标。备份为 JSON，包含大多数本地设置与数据（如聊天、角色卡、世界书、记忆、日记、朋友圈等），但**不打包**主相册、文件、音乐集合，不包含 AI 小手机锁密码、向量缓存，也不包含本地 MCP 调用历史。**不过**，AI 小手机的 `pent_revphone_` 数据会单独进入备份，因此可能包含“允许它偷图”生成的缩小照片副本和聊天文字“截图收藏”卡片，即使主相册集合本身被排除；普通 MCP 概要日志（服务器名、工具名、成功或失败状态、耗时和错误文本）也可能留在备份中，只有 MCP 调用历史被排除。
- **备份不能保证不含密钥**：全量备份在导出前会按字段剥离受支持的已知凭据字段，包括 AI 渠道 API Key、MCP API Key 与自定义请求头、向量检索 Key、生图 Key、TTS/STT Key 等，因此这些字段在换机或恢复后需要重新填写。但按字段过滤**不能保证** URL 路径或查询参数、用户输入的文字、聊天内容、提示词、服务错误日志或自定义字段里没有你自行写入的秘密；请不要把密钥写进 URL、提示词、聊天或备注。备份**仍可能包含**高度敏感内容（聊天、私密记忆、日记、朋友圈、角色设定、AI 小手机照片副本，以及锁屏 PIN 等本地锁数据），请像保护密码文件一样保管。
- **可选加密与明文风险**：不设密码时备份是未加密的明文 JSON；设置密码后使用 WebCrypto 的 PBKDF2-SHA256（210,000 次迭代）派生密钥并以 AES-256-GCM 加密。该可选加密只适用于设置页的普通全量备份；**“备份救急”独立页导出的救急备份是未加密的明文 JSON**，不适用这层密码加密。应用不保存备份密码，忘记后无法解密或找回；密码太弱仍可能被猜测。请把备份存放在你信任的位置。
- **导入**：导入会先验证、迁移和校验备份；需要覆盖现有的部分本地数据（相册、文件、音乐集合不受影响），应用会先显示确认提示；写入失败时尽力回滚到导入前的数据。请只导入你自己创建或信任的备份；备份可能含锁屏 PIN、角色记忆或私人聊天，被篡改或来源不明的文件不要导入。
- **其他单项导出**：聊天、记忆、日记、朋友圈、歌单、相册、文件等还可分别导出为本地文件；这些文件的内容就是所选功能的数据，可能包含个人内容，导出后由你选择的存储位置、浏览器下载目录或分享目标保管，不在应用的清除数据范围内。
- **删除与清除**：你可长按或进入各功能删除单条消息、角色、话题、记忆、相册照片、文件、音乐、MCP 服务器和日志等；聊天中的“清空聊天”只清除当前角色的当前房间范围内列出的数据，不等同于清除整个应用。删除 AI 渠道或 MCP 服务器时会**尝试**移除对应密钥库条目，但不核对每次删除是否成功；与旧版本、迁移或失败回退相关的其他本地副本也可能仍在，彻底清理需使用系统“清除数据”或卸载。删除聊天消息、角色或话题不会自动清空 MCP 调用历史、MCP 概要日志、聊天收藏快照、向量缓存或其他独立缓存，这些需要在相应设置中分别清理或整体清除应用数据。AI 小手机的偷图副本需在对应设置中“清除全部偷图”；删除主相册原图不等同于删除副本。要彻底清除全部本地数据，可在 Android 系统设置中进入 **应用 → p-ent-phone → 存储 → 清除数据**，或卸载应用；这会移除应用私有存储（包括加密的凭据）以及一般本地记录，但**不会删除**你已经导出到下载目录、相册或分享到其他应用的文件。已发送给第三方的数据不能通过删除本地数据撤回，须直接依该第三方的政策申请处理。HTML 版可清理对应浏览器站点的本地数据或删除浏览器配置。开发者没有账号或服务器数据可供远程注销。

### 8. 数据共享、出售与跨境传输

开发者不收集本地数据，因此不会出售、出租或向他人共享这些数据。向第三方模型、MCP、天气、地图、GitHub 或媒体平台的数据传输是功能所需的直接请求，由你选择使用并受对应第三方政策约束。这些第三方可能在不同国家或地区处理数据；开发者不参与其处理，也无法控制其保留期限或跨境安排。你通过 GitHub Issues 联系开发者时，所提交的 GitHub 用户名、内容等由 GitHub 平台公开处理，请不要在其中附带密钥、聊天记录或其他隐私。

### 9. 安全与保留

应用通过 Android 应用隔离、系统权限控制、密钥库加密（可用时）以及可选加密备份来降低风险；但任何存储或传输方式都不能保证绝对安全。设备被入侵、使用弱锁屏或把 API Key、备份文件交给他人，都可能导致信息泄露。本地数据没有开发者侧的固定保留期限；除第 3 条所述的自动上限与缓存清理外，只在你或系统删除前存在。第三方服务商对请求数据的安全与保留适用其自己的政策。

### 10. 免费使用与第三方费用

本应用可免费下载和使用。本地功能（如桌面、日记、本地相册、本地小游戏、离线模板等）不需要向开发者或第三方支付费用；开发者也不提供付费会员、内购或收费 API 转售。AI 对话、嵌入、生图、语音、MCP 或云游戏对弈等功能需要你自己向第三方申请账号、API Key 或服务器，第三方可能按其价格、用量或订阅收取费用，也可能限流或停止服务。这些费用由你与第三方直接结算，开发者不代收、不代付、不提供补偿，也无法保证第三方的可用性。

### 11. 儿童隐私

本应用是一般用途的个人工具，不专门面向儿童设计或营销。开发者不运营账号系统，也不通过本应用收集儿童个人信息。第三方 AI、MCP 及其他服务可能设有自己的年龄限制。家长或监护人应监督儿童的设备使用；如认为未成年人向第三方服务提交了个人信息，请直接依据该第三方的政策行使其权利。若你就本政策有疑问，可通过下方公开渠道联系开发者，但请不要在公开 Issue 中披露敏感信息。

### 12. 第三方服务的责任

第三方 AI 服务商、MCP 服务器、天气、地图、GitHub、媒体平台、设备厂商、系统语音服务、应用商店及分享目标均为独立第三方，不由开发者运营或控制。它们如何使用、保留、披露或保护数据，以及内容的准确性、可用性和收费，均由相应第三方负责。你在配置 API 地址、MCP 地址或外部链接前，应确认其可信并阅读其政策。在法律允许的范围内，开发者不对第三方的行为作出保证，也不承担因你选择第三方服务而产生的责任。

### 13. 政策更新

本政策可能因应用功能或数据类型变化而更新。修订版会发布在同一个仓库位置，并更新顶部的生效日期和适用版本；重大变化会结合应用版本或发布说明说明。由于本应用没有开发者账号或联系方式数据库，无法逐一发送邮件通知，请在使用新版本或提供数据前查看本页最新版本。若你在更新生效后继续使用本应用，适用更新后的政策；法律另有要求的从其规定。

### 14. 联系方式

开发者：Ann-luo  
项目仓库：https://github.com/Ann-luo/p-ent-phone  
隐私问题、澄清请求或行使权利的联络方式：[GitHub Issues](https://github.com/Ann-luo/p-ent-phone/issues)

由于开发者不持有你的本地数据，你应当直接通过应用内删除功能或 Android 系统设置处理访问、导出和删除请求。GitHub Issues 是**公开渠道，不是私密渠道**。**请勿在公开 Issue 中发布 API Key、令牌、聊天记录、备份文件或其他敏感个人信息。** 请先只说明问题类型；如后续确需交换必要信息，应等待开发者提供合适的私密渠道，不要直接公开。

---

## English Version

### 1. Scope and Core Principles

p-ent-phone (the "App") is a local-first personal tool that provides a simulated phone interface, AI character chats, and local features such as memories, diaries, an album, files, music, and small games. This policy applies to the official Android release with package name `com.annluo.pentphone` and to the standalone single-file HTML build produced from the same source code. Differences in browser storage and native capabilities are described below. The App does not require a developer account, and the developer does not provide a cloud synchronization service.

### 2. What the Developer Collects

**The developer does not collect, receive, store, sell, or share your personal data through the App.** In the source code and Android manifest for v4.7.5, there are no developer-operated backend servers, account systems, advertising, analytics, crash reporting, telemetry, or other data-collection SDKs, and no advertising identifier is used. The developer has no copy of your local data and therefore cannot read your chats, memories, or files, or recover or delete them for you.

This does not mean the App never accesses the internet. When you use AI, MCP, weather, maps, media playback, update checks, or similar features, the App sends requests **directly from your device** to the relevant third parties described below. Those third parties receive the information needed to fulfill a request and may also receive ordinary network information such as your IP address, request time, and device or browser User-Agent. Their processing is governed by their own privacy policies. These transmissions do not pass through the developer and the developer cannot control or read them.

**Networking that can occur without you tapping a button.** Real weather is on by default. After launch, while the home screen is displayed, the App runs a desktop refresh check roughly every 20 seconds; whenever its local real-weather cache is missing or about 30 minutes stale, it may contact `wttr.in` automatically without you opening Weather or tapping refresh. If the city field is blank, the request carries no city name and `wttr.in` estimates an approximate location from the requesting IP address. Even if you turn off the "Real weather" display, weather-context preparation before an AI request may still trigger this request (see Section 6). In addition, after features such as scheduled phone checks, proactive messages, or automatic memory extraction are enabled, AI requests may be sent automatically without another tap on Send (see Section 4). Update checks are off by default and contact GitHub only after a manual check or after you enable them.

### 3. Local Data and Retention

The App stores data in its own WebView storage, primarily `localStorage` and the IndexedDB database `pent_db_v1`. The native Android layer also stores the interface language and encrypted keystore data. Local data generally includes:

- **Chats and interactions:** messages, drafts, favorites, quotes, attachments, voice messages, and related local records under each character, room, and topic, along with locally generated simulated messages, call logs, moments, diary entries, forum posts, and similar content.
- **Characters and prompts:** character and user profiles, avatars, personas, prompts, imported character cards and lorebooks (worldbooks), bindings, and related settings.
- **Memory features:** chat memories, Memory Palace entries, automatically extracted memories, diaries, and similar records. If you enable vector retrieval, this also includes locally stored vectors, caches, and retrieval settings.
- **Media and files:** photos you provide through the system camera or picker, imported files and music, generated avatars or songs, wallpapers, and albums. These are kept in the App's private data until you delete them in the App or clear its data.
- **Settings and security data:** themes, language, AI channel settings, MCP configuration, backup reminder records, lock-screen or app-lock data, notification history, and similar information.

**Local photo and text copies in the AI's virtual phone.** "Allow it to steal photos" is a role-play feature that is off by default. When enabled, the App may locally pick existing images at random from your in-app album (`pent_photos`—not by scanning the system gallery or a real phone gallery), downscale them to JPEG, and copy them into the current character/topic's AI virtual-phone album. It keeps up to 30 copies for each character/topic with a combined image-and-text limit of about 3.5 MB, automatically dropping the oldest entries when exceeded. It may also locally take up to 160 characters from a message you sent as a simulated "screenshot favorite" card. This feature does not access your real screen and does not directly upload these photos; the copies live in `pent_revphone_` data independently of the main album. You can switch the feature off or tap "Clear all stolen photos" in that AI phone's settings; deleting the original from the main album does not automatically delete the copies.

This data resides on your device under your control. Apart from the optional third-party transmissions described below, the developer receives no copy. The manifest sets `android:allowBackup="false"`, so the App does not rely on Android Auto Backup to save its data. Ordinary local data is not encrypted by default and relies primarily on the Android app sandbox, device lock, and operating-system protections. Some records have automatic caps that evict older content—for example, MCP call history and the summary log are each limited to 50 entries, notifications to 50 entries, saved places to 30, and AI-phone copies to 30 items with a limit of about 3.5 MB; some rebuildable caches may also be cleared automatically. Apart from such automatic eviction, data remains until you delete it in the App, clear the App's storage in system settings, uninstall the App, or the system or device removes it. The developer has no remote retention period and no server-side copy that can be deleted on your behalf.

The single-file HTML edition uses the browser's local storage instead of the Android WebView's native keystore. Its data resides in the current browser profile, and its capabilities differ from the native App (for example, it has no in-app updater). Clearing browser data or removing the browser profile may erase it.

### 4. Third-Party AI Services and API Keys You Configure

The App ships with no working API key and does not create accounts for you. To use online AI chat, cloud game play, vector retrieval, image generation, text-to-speech, or speech-to-text, you must enter a third-party endpoint, model, and credentials in Settings or the relevant feature. The interface offers hints for OpenAI-compatible, Anthropic Claude, and Google Gemini formats; actual requests go to **the Base URL you enter**, and some optional features can use separate endpoints. The App does not act as a proxy for these requests.

- **Storage of API keys:** On Android, supported credentials—including channel API keys, MCP API keys and custom request headers, the vector retrieval key, the image-generation key, and TTS/STT keys—are encrypted with an AES-256-GCM key held in Android Keystore and stored in the App's private SharedPreferences on a best-effort basis, while the configuration fields on disk are cleared. They are decrypted in memory when needed and placed in the relevant request headers. If the system keystore is unavailable, a write fails, or legacy data has not yet migrated successfully, the code may retain plaintext in ordinary local storage as a fallback. Protect your device with a screen lock and avoid rooting or debugging devices that hold sensitive data. The HTML edition has no Android Keystore; keys entered there remain in plaintext in local browser storage. Do not enter keys on a shared computer.
- **Direct transmission:** When AI features are used, the App sends the content required for the feature you selected directly to your configured provider, together with the API key needed for authentication. The provider can therefore learn your credentials, model, usage times, request content, IP address, and similar information. Do not enter keys into an untrusted Base URL or forwarding service.
- **Content that may be sent:** Depending on the feature and current context, a chat request may include text and attachments you submit, the current topic's chat history, character personas and system prompts, character-card content, matched worldbook entries, recalled memories, the current date/time and weather context, and—when tools are enabled—tool definitions, call arguments, and results from MCP. Features that generate content with a model, such as diaries, moments, group chats, simulated calls, songwriting, or cloud game play, also send their prompts and necessary context to the same configured model provider. The exact scope is determined by the code for that feature and your settings, such as memory, tools, and context options.
- **Automatically initiated AI requests and phone checks.** After you enable configurable features such as scheduled phone checks, proactive messages, or automatic memory extraction, the App may automatically send requests to your configured model provider while it is running, without another tap on Send, and third-party API charges may apply. Automatic memory extraction sends recent conversation text to the model for extraction (using at most the latest 100 chat messages as extraction material per run); other automatic features send the prompts and context needed to generate their content. The phone-check and reverse phone-check features (manual or scheduled) send in-App data limited to the selected character → topic to the model: recent chat excerpts and statistics, memory entries and Memory Palace summaries, recent diary entries, recent text-message excerpts, Moments excerpts, titles of forum posts belonging to that topic, and counts of photos, files, and music in the App; a manual step-by-step check may also include the saved date of the most recent photo. This "phone data" is simulated data inside the App, not SMS, contacts, call logs, the system gallery, or files read from your real phone.
- **Other optional AI endpoints:** In TTS API mode, the App sends the text to be spoken (up to about 600 characters) to the configured speech endpoint. In STT API mode, it uploads recorded audio to the configured transcription endpoint. With vector retrieval enabled, it sends memory or query text to the configured `/embeddings` endpoint. In image-generation API mode, it sends the prompt and the character or memory context used to build an avatar to the configured image endpoint. The built-in speech mode is handled by the device or operating system's speech service, subject to that provider's terms.
- **Remote images and avatars.** Image-generation APIs may return image URLs; avatars, Moments, and similar content also support HTTP(S) image addresses. When the App displays such content, the WebView requests the image host or CDN directly, and that third party receives your IP address and ordinary request information. Remote images may load automatically, not only after you tap a link; remote image URLs or data may be stored in local profile, avatar, Moments, or backup data. Use only trusted image services and links.
- **Transport security:** Requests are sent directly by the WebView. The App permits user-configured HTTP (cleartext) endpoints, and the manifest enables `android:usesCleartextTraffic="true"`. Content and keys sent over HTTP have no transport encryption. Use only providers and addresses you trust that offer HTTPS.

How a third-party AI provider stores, uses, trains on, or discloses request data is governed by its own terms and privacy policy and is outside the developer's control. Do not send sensitive content through models, MCP servers, or other third parties that you would not trust with it.

### 5. MCP Tools and Data Sent to Third-Party Services

The MCP tools feature lets you add **remote HTTP(S) MCP servers** in Settings; local stdio servers are not supported. You provide a server URL and, optionally, an API key and custom headers. The App connects directly to that URL and sends JSON-RPC requests for initialization, tool discovery, and—when you have enabled a tool in chat and the AI chooses to call it—`tools/call` names and arguments. The server receives your authentication credentials and the arguments for that call. Those arguments may derive from the chat context and can therefore contain relevant personal information or chat content.

Results returned by an MCP server are sent to your configured model provider to produce a reply to the current message and may be carried into subsequent model requests during the same tool-call loop. The App also keeps MCP configuration, tool metadata, and local call history on the device (including result text, with a maximum of 50 entries, 32,000 characters of detail per entry, and 256,000 characters in total). This local MCP call history is excluded from full backups and is not persisted as ordinary chat history for later replay, but you can clear it in MCP settings; the separate summary log can also be cleared.

You can export and import MCP server configurations. Exported files contain only server names and HTTP(S) URLs with query strings and fragments removed; they contain no API keys, custom headers, tool permissions, or call history. That processing does not remove the URL path itself, however, so any sensitive information you put in the path remains in the exported file. Third-party MCP server operators are responsible for how they collect or use data. The developer does not operate those servers and cannot access their data.

### 6. Location, Weather, Maps, Camera, Microphone, Files, Notifications, and Updates

- **Location and weather (on and refreshing by default):** The App does not declare `ACCESS_FINE_LOCATION` or `ACCESS_COARSE_LOCATION` in its manifest and does not use device GPS location. Real weather is **on by default**. After launch, once the home screen is displayed, the App checks immediately and about every 20 seconds while it is visible in the foreground; when the local real-weather cache is missing or about 30 minutes old, it automatically requests `https://wttr.in` without you opening Weather or tapping refresh (with a short cooldown after failures). If you enter a city, the request sends that city name; if the field is blank, it sends no city name and `wttr.in` estimates an approximate location from your IP address. Before each AI reply, the App may also refresh weather context regardless of the "Real weather" display switch. The returned area, conditions, temperature, and related data are cached locally and may be sent to your configured model provider as weather context. Turning off "Real weather" only switches the home-screen display to local fictional weather; **it does not turn off networking and does not prevent the weather-context refresh before AI requests**. If you do not wish to share a city name, do not enter one.
- **Maps:** Map search sends the place name you enter to `https://nominatim.openstreetmap.org` for geocoding. The map view then loads an embedded map from `https://www.openstreetmap.org` with a bounding box derived from the search result. "Open in OpenStreetMap" opens a search page in your browser. Saved place names are stored only on the device. The App does not send device GPS coordinates to the map service.
- **Camera and album:** The manifest does not declare `CAMERA`. The photo entry point delegates to the system camera app via `ACTION_IMAGE_CAPTURE`. Photos are first written to the App's private cache and then imported into the in-app album; they are not automatically saved to the system gallery. The App writes images to a system gallery location (such as `Pictures/p-ent-phone`) only when you explicitly save or export them. Other album images are selected by you through the system file picker (SAF), and the App reads only what you choose. The App may save images that you explicitly choose to export.
- **Microphone and speech:** The App declares `RECORD_AUDIO`, but requests the runtime permission and records only when you tap voice input or hold to talk. It does not record secretly in the background. In speech-to-text API mode, the recorded audio is sent to your configured STT endpoint. The system speech-recognition mode is processed by the recognition service provided by the system or browser, which may be subject to the system provider's policy. Short hold-to-talk voice messages store the original audio, up to about 1.2 MB, as a data URL in your local chat history and are not uploaded to a developer server. TTS API mode sends the text to be spoken to your configured TTS endpoint; system TTS is handled by the device's speech engine.
- **Files and media:** Files, images, and music are imported through the system picker or file-reading APIs, and the App accesses only files you explicitly select (Android may still apply system-level file access). Imported content is stored locally in IndexedDB. Avatars, Moments, and similar content support HTTP(S) image addresses; when shown, remote images load directly from the corresponding host (see Section 4). Playlists support user-supplied direct media URLs and third-party embedded players. YouTube, Bilibili, NetEase Cloud Music, and QQ Music may load through an iframe when played, while Kugou, Kuwo, Qishui Music, Douyin, and similar services are opened in the browser or their app. Those third parties receive network requests and possibly device information and may use cookies or local storage under their own policies. Other custom links you enter open third-party websites in the browser when tapped.
- **Notifications, vibration, and updates:** The App declares `POST_NOTIFICATIONS`, which is used only for local reminders, proactive AI messages, alarms, or similar notifications. There is no developer push server and no remote push token is used. Vibration is used only for local interaction feedback. `REQUEST_INSTALL_PACKAGES` is used only for in-app updates. Online checks of GitHub Releases are off by default; after you manually check or enable online checking, the App contacts `https://api.github.com`. Only after you confirm a download does it fetch the APK from the official Release on `github.com` into the App cache and pass it to the Android system installer; Android still asks you to allow installs from an unknown source, and installation is not silent. Update checks and downloads expose ordinary network information to GitHub.
- **Other system interactions:** The App may interact with other apps through the system camera, file picker, share sheet, browser, and package installer. Those components are controlled by the operating system or other providers and their own rules apply. Information collected by an app store (including Uptodown) or by the operating system is handled independently and is outside the developer's control.

### 7. Import, Export, Backup, and Deletion

- **Full backup export:** Exporting a full backup in Settings is user-initiated. On Android it can be saved to `Download/p-ent-phone/` (API 29+, via MediaStore), to the App's external files directory on older systems, or sent through the system share sheet to a destination you choose. The backup is JSON and contains most local settings and data—such as chats, character cards, worldbooks, memories, diaries, and moments—but **does not package** the main album, files, or music collections. It also excludes the AI-phone lock password, vector caches, and local MCP call history. **However**, `pent_revphone_` data is copied into backups separately, so backups may contain the downscaled photo copies and chat-text "screenshot favorite" cards produced by the "allow photo copying" feature even though the main photo collection is excluded. The ordinary MCP summary log (server names, tool names, call status, duration, and error text) may also remain in a backup; only the MCP call history is excluded.
- **Backups are not guaranteed to exclude secrets:** Before export, full backups strip supported, known credential fields by field name—including AI channel API keys, MCP API keys and custom headers, the vector retrieval key, the image-generation key, and TTS/STT keys—so those fields must be re-entered after moving devices or restoring. However, field-based filtering **cannot guarantee** that URL paths or query parameters, text you typed, chat content, prompts, service error logs, or custom fields contain no secrets you placed there. Do not put keys in URLs, prompts, chats, or notes. Backups **may still contain** highly sensitive information (chats, private memories, diaries, moments, character settings, AI-phone photo copies, and local lock data such as a lock-screen PIN). Keep them at least as safe as a password file.
- **Optional encryption and plaintext risk:** Without a password, the backup is unencrypted plaintext JSON. If you set a password, the App derives a key using WebCrypto PBKDF2-SHA256 with 210,000 iterations and encrypts the backup with AES-256-GCM. This optional encryption applies only to the regular full backup in Settings. **The rescue backup exported from the separate "Backup Rescue" page is unencrypted plaintext JSON** and is not covered by this password encryption. The App does not store the backup password, and a forgotten password cannot be decrypted or recovered. Weak passwords can still be guessed. Store backups in a location you trust.
- **Import:** Import validates, migrates, and verifies the backup first. It may overwrite existing local data within the supported scope (the album, files, and music collections are unaffected), and the App shows a confirmation prompt before proceeding. If writing fails, it attempts to roll back to the pre-import data. Import only backups that you created or trust. Because backups may contain a lock-screen PIN, character memories, or private chats, do not import tampered files or files of unknown origin.
- **Other individual exports:** Chats, memories, diaries, moments, playlists, albums, files, and similar items can also be exported individually as local files. The content is the data of the selected feature and may be personal. After export it is held by the location, browser download folder, or share target you choose and is not removed by clearing the App's data.
- **Deletion and clearing:** You can delete individual messages, characters, topics, memories, album photos, files, music, MCP servers, logs, and similar items through their controls. "Clear chat" inside a conversation clears only the listed data for the current room of the current character; it is not a full-app wipe. Deleting an AI channel or MCP server **attempts** to remove the corresponding keystore entries, but the App does not verify that each deletion succeeded; other local copies associated with older versions, migrations, or failed fallbacks may remain, so full cleanup requires clearing app data or uninstalling. Deleting chat messages, characters, or topics does not automatically clear MCP call history, the MCP summary log, starred chat snapshots, vector caches, or other separate caches; clear them separately in their settings or wipe app data. AI-phone photo copies must be removed with the corresponding "Clear all stolen photos" control; deleting the original from the main album is not equivalent to deleting the copies. To remove all local data completely, go to **Android Settings → Apps → p-ent-phone → Storage → Clear storage**, or uninstall the App. This removes the App's private storage (including encrypted credentials) and ordinary local records, but **does not delete** files you already exported to Downloads or the gallery or shared with other apps. Data already sent to third parties cannot be withdrawn by deleting local data; request handling directly from the third party under its policy. For the HTML edition, clear the corresponding browser site data or remove the browser profile. The developer has no account or server-side data to close remotely.

### 8. Data Sharing, Sale, and International Transfers

Because the developer does not collect local data, the developer does not sell, rent, or share it with others. Transmissions to third-party models, MCP servers, weather and map services, GitHub, or media platforms are direct requests required by features you choose to use and are subject to the relevant third party's policies. Those parties may process data in other countries or regions. The developer does not participate in that processing and cannot control its retention or cross-border arrangements. If you contact the developer through GitHub Issues, the GitHub username and content you submit are processed publicly by GitHub. Do not include keys, chat logs, or other private information in such an issue.

### 9. Security and Retention

The App reduces risk through Android app isolation, system permission controls, keystore encryption where available, and optional encrypted backups. No method of storage or transmission is completely secure. A compromised device, a weak screen lock, or sharing API keys or backup files with others can expose information. There is no fixed developer-side retention period for local data; except for the automatic caps and cache cleanup described in Section 3, it exists only until you or the system delete it. Third-party providers' security and retention practices are governed by their own policies.

### 10. Free Use of the App and Third-Party Fees

The App can be downloaded and used free of charge. Local features—such as the simulated home screen, diary, local album, local mini-games, and offline templates—do not require payment to the developer or any third party. The developer offers no paid membership, in-app purchases, or paid API resale. AI chat, embeddings, image generation, speech services, MCP, cloud game play, and similar features require you to obtain your own third-party account, API key, or server. Third parties may charge according to their prices, usage, or subscriptions, and may throttle or discontinue service. You settle those charges directly with the third party. The developer does not collect or pay them on your behalf, offer compensation for them, or guarantee third-party availability.

### 11. Children's Privacy

The App is a general-purpose personal tool and is not specifically designed or marketed for children. The developer operates no account system and does not collect children's personal information through the App. Third-party AI, MCP, and other services may impose their own age requirements. Parents and guardians should supervise children's use of the device. If you believe a minor has submitted personal information to a third-party service, exercise the relevant rights directly with that third party under its policy. For questions about this policy, you may contact the developer through the public channel below, but do not disclose sensitive information in a public issue.

### 12. Responsibility of Third-Party Services

Third-party AI providers, MCP servers, weather and mapping services, GitHub, media platforms, device manufacturers, system speech services, app stores, and share targets are independent third parties that the developer does not operate or control. How they use, retain, disclose, or protect data—and the accuracy, availability, and pricing of their services—is their responsibility. Before configuring an API endpoint, MCP address, or external link, confirm that it is trustworthy and review its policies. To the extent permitted by law, the developer makes no warranties regarding third-party conduct and is not responsible for consequences arising from the third-party services you choose.

### 13. Policy Updates

This policy may be updated as the App's features or data practices change. Revised versions will be posted at the same repository location with an updated effective date and version at the top; material changes will be described in connection with the app version or release notes. Because the App has no developer account or contact database, the developer cannot send individual email notices. Please review the latest version on this page before using a new release or providing data. Continued use after an update takes effect is subject to the revised policy, except where applicable law requires otherwise.

### 14. Contact

Developer: Ann-luo  
Project repository: https://github.com/Ann-luo/p-ent-phone  
Contact for privacy questions, clarification requests, or rights requests: [GitHub Issues](https://github.com/Ann-luo/p-ent-phone/issues)

Because the developer holds no copy of your local data, access, export, and deletion requests should be handled directly through the App's delete controls or Android system settings. GitHub Issues is a **public channel, not a private channel**. **Do not post API keys, tokens, chat logs, backup files, or other sensitive personal information in a public issue.** Describe only the general type of question first; if it later becomes necessary to exchange information, wait for the developer to provide an appropriate private channel rather than posting it publicly.
