# OFFY 私网增量同步和赠品服务

本阶段保留原机 A 为唯一业务写入端，B 只接收加密恢复点。同步进程不调用 Shopify、4PX 或 ERP，不接管后台和任务。所有命令仅适用于已批准的主机和网络范围。

## 上线准备

1. 从 Docker 正在运行的 app 核对 Git 版本、镜像 ID 和 /data 卷。为原镜像保留回退标签，核对 app、admin、worker、ERP 的容器 ID 和健康状态。禁止重建整套 Compose。
2. 在 A 的生产仓库用 `docker exec -i "$APP" node --input-type=module < deploy/backup-db.mjs` 做一致性备份。保存输出路径，核对文件权限、独立保管的诊断密钥、完整性、外键、迁移记录和主要业务表行数。不可直接复制活跃 WAL 主文件。跨机副本不能替代独立备份。
3. 在 A 私有目录中用 `(umask 077; set -C; openssl rand -hex 32 > .offy-runtime-gifts.local)` 首次生成独立签名密钥。已有文件要保留。用 `bash deploy/update-storefront.sh --kol --check --skip-pull` 预检，再用 `OFFY_VERIFY_CURRENT_OFFERS=1 bash deploy/update-storefront.sh --kol --skip-pull` 启用。脚本在备份后先启动私有 reader，检查签名、当前满 3 和满 6 规则，再更新主站。日后普通发布只检查带签名的实时接口，活动门槛由 Shopify 决定。不要打印 Compose 展开值。
4. 核验主站容器读取专用端点、reader 端口无宿主机映射、后台和 worker 容器不变。只读检查商品、购物袋报价和结账前的拒绝路径，真实 Shopify 建车和下单不在验收范围内。模拟支付网关测试要隔离全部外部调用。

## 两机部署

- 依赖 Python 3.11+（含 SQLite serialize/deserialize）、系统 cryptography 和 OpenSSL 3。两个主机安装同一提交的 `deploy/bridge/live.py` 和 `db/migrations/bridge/clock.sql`，在 /opt/offy-bridge 下保留相对路径，root 持有且禁止其他用户改写。核对校验和。下文用 `bridge` 代指 `/usr/bin/python3 -IB /opt/offy-bridge/deploy/bridge/live.py`。私密文件禁止出现在代码、临时目录或终端输出中。
- 各机使用无登录权限的系统用户和组 offy-bridge，安装同目录的 systemd 单元，不直接启动。每台机必须加服务覆盖配置 `IPAddressAllow=<对端内网 IP>/32`。B 只允许 A 内网 IP 访问 TCP 49361，禁用公网入口。仅在 A 上额外设置 `User=<数据库文件的数字 UID>` 和 `BindReadOnlyPaths=<实际 /data 卷目录>:/run/offy-source`，确认该 UID 非 root，保持服务组 offy-bridge。不得调低数据库文件的访问限制。
- 两端先分别执行 `bridge keys --role a` 和 `bridge keys --role b`，通过受信控制台互换公开指纹。只在本机保存私钥。B 的 store.key 需独立加密保管。证书有效期一年，到期前安排双端维护，禁止覆盖原有密钥或在检查失败时重新初始化。
- 就绪后在 A 重新做一次上述原生备份。使用 `bridge install --db <原库> --backup <刚备份的文件>`，它会检查 15 分钟内的私有备份、诊断密钥副本、结构及迁移记录，先在内存中演练。最后一个短事务安装原生 SQLite 序号表和触发器，返回源标识。锁竞争或校验失败时停止操作。它不会启动同步。后续表结构变化会停止同步，必须在下次数据库迁移前复核触发器覆盖范围。
- 执行 `bridge bind --role b --local <B> --peer <A> --source <源标识> --pin <A 指纹>`。A 的 bind 和 check-source 通过 `systemd-run --wait --pipe --collect -p BindReadOnlyPaths=<卷目录>:/run/offy-source` 启动相同的绝对路径命令，参数为 `bind --role a --local <A> --peer <B> --source <源标识> --pin <B 指纹> --db /run/offy-source/<库文件名>`。只对全新的空状态目录执行 bind。
- 两端将 /etc/offy-bridge 保持为 root:offy-bridge，目录 0750，文件 0640。服务状态目录权限 0700，属主为对应运行 UID。确认 systemd 资源限制生效并核对 UID、内网路由、单元和密钥，先起 B，再起 A。服务使用 TLS 双向验证，B 只持久化加密分块和加密索引。源库上限 128 MiB，接近上限时应重新测试内存与时间预算。

## 核对和回退

- 每轮间隔 60 秒，A 的 `bridge status` 和 B 的 `bridge status` 应有新时间戳，源标识、seq、size 和 digest 一致。B 运行 `bridge verify`，第二次变化后再运行 `bridge verify --previous`。只读内存恢复检查完整性、外键、序号及摘要。超过 3 分钟无新确认、出现 rejected、过期证书或接近容量上限时排查服务日志和资源，保持原机写入。
- 断网演练只暂停 B 上的 offy-bridge，观察 A 重试和真实业务自然写入。恢复 B，确认序号追平、已确认位置单调、字节数及恢复检查。没有自然写入时只能证明重连。同步保存最终一致的数据库状态和上一个恢复点，不提供逐事件重放或双写合并。
- 回退时先停 A 再停 B，只撤销专用私网规则。保留序号表及触发器以便恢复同步。不要覆盖已产生新数据的原库。赠品服务回退应确认老后台仍能查询，按原镜像、原配置只替换 app，验证后才停 reader。保留私钥和校验过的备份。
- 正式交接前另行验证配置回流、订单与事件写入归属、写入冻结后的最终确认、单一 worker、凭据恢复、域名证书和反向回退。禁止将此加密副本直接作为第二个可写库，禁止仅切 DNS 或自动提升。
