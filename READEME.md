## 这是一个采集数据分析的项目

### 说明

- 开奖主源 https://history.macaumarksix.com/history/macaujc2/y/2026 （年份可换，type 8）。复核源 https://www.55128.cn/kjh/history_newam6hc.aspx （新澳门六合彩，开奖后十几分钟内更新）
    - 2020-03-07 ~ 2026-09-29 的历史数据来自原来的网站 https://cvzzhd.43q2j-nvbf4j-chklxg.work:16644/kj/3/2026.html （更新较慢，已不再使用）

- 目的: 采集开奖记录，主要是用作数据分析，查看开奖走势

- 数据更新: 每天开一期，每天北京时间21:34分开奖当天的开奖记录

### 应用

- 做成Web版，PC和手机都要能兼容

- 数据不多，从2020年开始到现在，6年，不到2000条数据（实际约 2400 期：2020-03-07 第067期起）

---

## 功能

页面顶部的开关，所有页面的统计都跟着切换：

- **时间范围**：今年（每次打开默认）/ 全部（2020 年起）
- **号码范围**：目前固定为平码（7 个号都算，含第 7 个号——第 7 个号的生肖买平码也算中）。
  特码相关内容暂时隐藏，把 `web/src/lib/config.js` 里的 `SHOW_SPECIAL` 改成 `true` 并重新打包，即可恢复"特码 / 平码"切换。

| 页面 | 内容 |
|---|---|
| 看板 | 最新一期、本命生肖卡片、平码 12 生肖未出排行（本命排第一） |
| 未出分析 | 单个生肖的当前未出、平均间隔、最长未出、间隔分布图、最长的 5 次未出 |
| 走势图 | 生肖 × 期号网格（开出显示生肖，未开出显示连续几期没开出；点一行看这期号码），最长未出置顶突出 |
| 本命生肖 | 本命号码与理论概率、本命追踪（当前未出、出现次数、最长未出） |
| 连出关联 | 当前/最长连出、下期再出的比例（与理论值对比） |
| 单期结构 | 每期 7 个号涉及几个生肖 |
| 规则回测 | 最久未出/近期最热/近期最冷/只选本命，与随机选法对比 |
| 六肖十码 | 独立资料存档，按年份、期号查看六肖至一肖、3/5/10 码及原站开奖结果，预测只保存一次，开奖后补结果 |

名词说明：

- **未出**：连续多少期没开出。当前未出按全部历史算；平均间隔、最长未出按所选时间范围算。
- **本命生肖**：01、13、25、37、49 对应的生肖（本命 5 个号，其他生肖 4 个号），**每年春节当天切换**，不是元旦。每期的本命由号码反推。
- **理论次数**：按号码个数算出的应出次数。特码：本命 5/49，其他 4/49；平码（7 个号）：本命 55.39%，其他 47.17%。

## 目录结构

```
scraper/scrape.py    抓取脚本（只用 Python 标准库）
scraper/test_scrape.py  抓取脚本的离线测试
scraper/materials.py 六肖十码采集脚本（Python 标准库）
scraper/test_materials.py 资料解析、历史保存的离线测试
data/draws.json      开奖数据（抓取脚本生成）
data/materials.json  六肖十码历史预测及开奖结果
web/                 前端：Vue 3 + Vite + ECharts，所有统计在浏览器里计算
deploy/              服务器部署：nginx 配置、初始化脚本
```

## 本地运行

```bash
python3 scraper/scrape.py         # 抓最近 30 期补上缺的（断档超过 30 期自动按年补）
python3 scraper/scrape.py --all   # 按年抓 2020 年至今全部数据（双源一致才更正）
python3 -m unittest scraper/test_scrape.py   # 抓取脚本测试
python3 scraper/materials.py     # 抓取原站当前提供的所有历史资料并追加存档
python3 -m unittest discover -s scraper -p 'test_*.py' # 全部采集测试
cd web && npm install && npm run dev   # 打开终端里显示的地址
npm test                          # 统计逻辑测试
```

**生肖怎么来的**：列表页只有号码，生肖按规则推算——本命生肖（01、13、25、37、49）按春节日期确定，其余号码依次往前排。
这个规则已和全部历史数据逐期核对一致。
详情页偶有错误（如 2023 第022期 7 个号全标成"鼠"），所以详情页生肖前后矛盾时以推算为准。
春节日期写在 `scrape.py` 的 `SPRING_FESTIVAL` 里（已填到 2035 年）。

目标站换域名时，用环境变量指定新地址：`LHC_BASE_URL=https://新域名 python3 scraper/scrape.py`

## 部署到 Ubuntu 服务器（git + IP 端口访问）

代码放在 GitHub，服务器上 `git pull`。打包好的网页 `web/dist` 也提交到仓库，服务器不需要装 Node。
网站用 **3000** 端口，单独一个 nginx 站点（`/etc/nginx/sites-available/lhc`），不会改动服务器上已有的其他站点。

| 位置 | 内容 |
|---|---|
| `/opt/lhc` | git 仓库；nginx 直接提供其中的 `web/dist` |
| `/opt/lhc-data/draws.json` | 每天抓取写入的数据（在仓库外，`git pull` 不会冲突） |
| `/opt/lhc-data/logs/scrape.log` | 抓取日志 |

**首次部署**（服务器登录用户需要有 sudo 权限）

```bash
sudo mkdir -p /opt/lhc && sudo chown $USER: /opt/lhc
git clone git@github.com:你的账号/仓库.git /opt/lhc
cd /opt/lhc && sudo bash deploy/setup-server.sh            # 要开微信推送就在后面加 SendKey
```

然后在云服务商控制台的安全组里放行 **TCP 3000**，浏览器打开 `http://服务器公网IP:3000`。

初始化脚本会：检查依赖（已装的不重装）→ 检查能否访问数据源 → 检查端口没被占用 → 准备 `/opt/lhc-data`（首次用仓库里的 `data/draws.json` 作为初始数据）→ 新增 nginx 站点（`nginx -t` 不通过会自动撤回）→ 抓一次最新数据、设置定时任务 → ufw 开着就放行端口。
端口被占用时换一个：`sudo LHC_PORT=8092 bash deploy/setup-server.sh`。

**以后更新**

1. 本地：改了网页就先打包 `cd web && npm run build`，连同 `web/dist` 一起提交、推送。
2. 服务器：`cd /opt/lhc && git pull`。网页和抓取脚本立即生效；只有改了 `deploy/` 下的文件才需要再运行一次 `sudo bash deploy/setup-server.sh`（会保留已设置的 SendKey）。

**定时抓取**：每天北京时间 21:34 开奖时开始抓，没抓到就每分钟再查一次，抓到当天这一期或到 22:40 为止。北京时间 23:10 和次日 08:10 再复核。以登录用户身份运行，查看：`crontab -l`。

## 六肖十码资料存档

来源：https://fmlolf.03ise-mmr4c-qqobks.work:17455/ 首页的「资料库独家内幕“六肖⑩码”精品优选」。
首次已采集 2026 年第 314～327 期，共 14 期。脚本每次读取网站当前提供的全部期数；网站以后移除旧期，本地仍保留。
首页脚本地址会轮换，采集时自动发现并解码，不执行远端 JavaScript，也不需要安装浏览器。

- 独立页面：打开网站的 `#materials`，或点击「六肖十码」标签；不受开奖页面的时间范围、平码/特码开关影响。
- 每期只保存一份预测，包含年份、期号、推算日期、采集时间和是否在原站公布结果前保存。开奖后仅补开奖结果与同步时间，不覆盖预测、不保留版本。命中情况按首次保存的预测计算。
- 原站该栏目不提供年份和日期，按期号对应的年内第几天、离采集日最近的年份推算，适用于原站最近 14 期的列表，支持跨年。
- 历史补抓只能保存首次访问时看到的内容，不能还原当时开奖前的版本。页面明确显示北京时间采集时间，并区分未开奖时采集的预测与开奖后补抓的历史资料。
- 预测采集（北京时间）：每天 **10:00、12:00、13:00** 尝试获取当天期数（如 11 月 24 日的 328 期），**21:29** 开奖前补抓。当天预测已存在则直接跳过，不请求网站；例如 10 点采集成功，12 点、13 点和 21:29 都不再抓。
- 开奖结果：每天 **21:34** 起每半小时检查一次（北京时间每小时 **04、34 分**，cron 全天唤醒，未到开奖时间或结果已齐则不请求网站）。不再于 22:40 截止，跨午夜继续补查此前所有已保存且未补齐结果的期数，直至更新。今日结果齐了也不会遗漏昨日仍待补的结果。每次实际请求都会补齐网页上尚未保存的历史/下一期资料，次日已有对应预测也会跳过。
- 生产存档：`/opt/lhc-data/materials.json`；日志：`/opt/lhc-data/logs/materials.log`。更新代码不覆盖生产存档，解析或网络失败不改写已有文件。

现有服务器升级：先提交新代码和 `web/dist`，服务器 `git pull` 后重新运行 `sudo bash deploy/setup-server.sh`，安装新增的定时任务并初始化存档。仅 `git pull` 不会自动新增 cron。

手动补查尚缺开奖结果：`python3 scraper/materials.py --sync-results --out /opt/lhc-data/materials.json`。

域名变化时可手动指定：`LHC_MATERIALS_URL=https://新域名/ python3 scraper/materials.py`；定时任务也需在命令前设置此环境变量。重新执行部署脚本会恢复资料源默认地址，若使用自定义地址需再次修改该条 cron。

## 微信推送（Server酱）

每天抓到新一期后推送一条到微信：开奖号码和生肖、特码最久未出 Top5、本命生肖未出情况，以及达到提醒线的生肖。到截止时间还没抓到（比如目标站换了域名）也会推送提醒。

1. 用微信扫码登录 https://sct.ftqq.com ，按提示关注它的服务号，在 SendKey 页面复制 SendKey（免费版每天 5 条，本项目每天 1~2 条）。
2. 服务器上：`cd /opt/lhc && sudo bash deploy/setup-server.sh 你的SendKey`（关闭推送用 `none`）。
3. 测试：`LHC_PUSH_KEY=你的SendKey python3 /opt/lhc/scraper/scrape.py --out /opt/lhc-data/draws.json --push-test`，微信收到一条"[测试]"消息即成功。

提醒线可在定时任务里加环境变量调整：`LHC_ALERT_TM`（特码，默认 30 期）、`LHC_ALERT_PM`（平码，默认 6 期）。

## 数据来源与服务器访问

部分云服务器（如腾讯云）的 IP 会被 55128 电脑版的 CDN 屏蔽（返回 403，响应头 `Ks-Deny-Reason: client-ip-no-match`），
抓取脚本会自动改用手机版 `m.55128.cn`。手机版没有开奖日期，按期号推算（期号就是当年第几天，2022 年以来全部符合）；
手机版对往年号码标注的生肖是按今年的对应关系算的（往年全部标错），所以生肖一律按规则推算，网站标注只用来核对新一期。

## 数据的已知问题

- 以年份和期号识别记录。当天等待 macaujc2 发布，已有记录仅在两个来源的号码与日期一致时更正。2022 年前不采用手机版推算日期更正。
- 2026-12-31 核对时，macaujc2 缺 2020 第 067–129 期，2022 第 132 期号码重复，2023 第 004 期跨年错标。2020 第 301、331 期及 2023 第 017 期与 55128 存在分歧，保留原存档。
- 两个积分服务每 30 秒复核自动挑战，分数或状态变化才更新。手动记录不参与。

## 共享积分记录

入口：导航「统计分」，或 `#ledger`。选择今日生肖和挑战分，结果同步后自动计分；已有手动记录保留并可编辑。

- 有同一个验证码的人可以在不同设备查看同一份账本、发起今日挑战和编辑历史手动记录。页面每 30 秒及重新回到窗口时同步，也支持手动刷新。
- 同一年同一期仅允许一条记录；前端提示重复，数据库 `UNIQUE(year, issue)` 同时拦截跨设备并发重复。编辑采用版本校验，其他设备已修改时会提示刷新，不静默覆盖。
- 账本统一使用积分单位「分」，输入只允许正整数；自动计分结果及历史分数保留最多两位小数；沿用 `amount_cents` 字段保存百分之一分，已有记录数值不变（原来显示 150，现显示 150 分），升级时自动补充挑战字段，不修改历史分数。统计按记录日期筛选月份，净得分居中，下方两列显示累计加分和累计扣分；进行中的挑战分单独显示，不计入总分。历史记录的日期、年份和月份使用自定义日历面板。
- 今日挑战的日期、期数由服务器按北京时间确定，不可手选；选择一个生肖和挑战分后必须二次确认。每天 21:30 截止，或本期结果已同步时提前关闭入口。挑战提交后不支持修改。
- 服务每 30 秒检查本机 `/opt/lhc-data/draws.json`（可用 `--draws` 指定），页面刷新时也检查；只有完整 7 个号码与生肖才更新。所选生肖在 7 个结果中出现即成功（含特码）：马加挑战分的 0.7 倍，其他生肖加 1 倍；未通过扣除全部挑战分。分数四舍五入保留两位小数。只更新进行中记录一次，跨日和重启后继续补结果，无需页面保持打开。数据文件暂不可用时保留进行中状态，稍后自动重试。
- 验证码由服务器验证；会话保存在 HttpOnly、SameSite Cookie 中，有效期 12 小时，退出后立即失效。服务重启需要重新登录。单个 IP 在 5 分钟内最多尝试 5 次登录。
- 数据库：`/opt/lhc-private/ledger.sqlite3`；验证码加盐哈希：`/opt/lhc-private/pin.json`。此目录不在 nginx 的公开 `/data/` 路径内，代码更新不会删除记录。
- Python 标准库服务监听 `127.0.0.1:8765`，nginx 将 `/api/ledger/` 转发给它；不需要新增对外端口或安装数据库服务。

**服务器更新**：

```bash
cd /opt/lhc
git pull --ff-only origin main
sudo bash deploy/setup-server.sh
sudo systemctl status lhc-ledger --no-pager
```

首次安装会提示输入 6 位数字验证码（输入不回显）；也可在首次部署时设置 `sudo LHC_LEDGER_PIN=你的六位数字 bash deploy/setup-server.sh`。后续运行部署脚本保留已有验证码和账本。现有 IP 地址使用 HTTP，验证码和记录的网络传输并未加密；配置 HTTPS 后会话 Cookie 会自动使用 Secure 属性。

**本地开发**（使用独立临时数据，不连接生产账本）：

```bash
mkdir -p /tmp/lhc-ledger-dev
printf '%s' '123456' | python3 server/ledger.py --storage /tmp/lhc-ledger-dev --init-pin
python3 server/ledger.py --storage /tmp/lhc-ledger-dev --draws data/draws.json
# 另一个终端：
cd web && npm run dev
```

**测试**：`python3 -m unittest discover -s server -p 'test_*.py'`；前端积分和统计测试包含在 `cd web && npm test` 中。

**备份**：在服务器用 Python SQLite 在线备份（无需停止服务）：

```bash
sudo python3 - <<'PY'
import sqlite3
from datetime import datetime
source = sqlite3.connect('/opt/lhc-private/ledger.sqlite3')
backup = sqlite3.connect('/opt/lhc-private/ledger-' + datetime.now().strftime('%Y%m%d-%H%M%S') + '.sqlite3')
source.backup(backup)
backup.close()
source.close()
PY
```

日志：`sudo journalctl -u lhc-ledger -n 50 --no-pager`。

### 一肖平码对错统计

「六肖十码」页可切换「单期资料／对错统计」。按年份汇总每期一肖与当期完整 7 个开奖结果（含特码）的生肖匹配情况，显示对、错、待开奖及对错占比；支持筛选和分批展开历史期数，点击期数可回到原始资料。

仅按同一年同一期匹配，不使用主博号码或原站的特码对照结论。未开奖、缺失一肖或结果不完整的期数不参与占比，缺失数据单列为「待同步」。统计含历史补抓资料，不代表全部资料均在开奖前保存。数据使用现有公开 JSON，在浏览器中计算，无需改动数据库或采集任务。
