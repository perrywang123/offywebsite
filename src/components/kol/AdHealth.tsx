import { useEffect, useState } from "react";
import type { EventQuality } from "@/server/meta/quality";
import type { readRemoteSender } from "@/server/meta/sender";
import { timestamp } from "./AdComparison";
import { Icon } from "./AdAnalysisUi";

const labels = { AddToCart: "加购", InitiateCheckout: "发起结账", Purchase: "购买" };
const pct = (n?: number | null) => (n == null ? "—" : n + "%");

export function AdHealth({
  sender,
  failed,
}: {
  sender?: ReturnType<typeof readRemoteSender>;
  failed: boolean;
}) {
  const [quality, setQuality] = useState<{ rows: EventQuality[] | null; at?: number }>();
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        const response = await fetch("/api/admin/kol/meta/quality", {
          headers: { "x-offy-report": "quality" },
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw Error();
        const data = await response.json();
        if (!controller.signal.aborted) setQuality(data);
      } catch {
        if (!controller.signal.aborted) setQuality({ rows: null });
      }
    };
    const timer = window.setTimeout(load, 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [retry]);
  const sync = !failed && sender?.state === "synced" ? sender : null;
  const cart = quality?.rows?.find((row) => row.name === "AddToCart");
  const purchase = quality?.rows?.find((row) => row.name === "Purchase");
  return (
    <div className="ad-workspace">
      <section className="panel health">
        <div className="hrow">
          <h2>加购与购买追踪</h2>
          <button
            className="link"
            disabled={!quality}
            onClick={() => {
              setQuality(undefined);
              setRetry((n) => n + 1);
            }}
          >
            {quality ? "刷新 Meta" : "读取 Meta…"}
          </button>
        </div>
        <div className="readings">
          <div className="stat">
            <div>主站加购回执</div>
            <strong>{sync && sync.total > 0 ? sync.sent + " / " + sync.total : "—"}</strong>
            <small>全站近 24 小时{sync && !sync.total ? " · 无加购样本" : ""}</small>
          </div>
          <div className="stat">
            <div>新后台同步至</div>
            <strong>{sync ? timestamp(sync.syncedAt).slice(11) : "—"}</strong>
            <small>
              {sync ? timestamp(sync.syncedAt).slice(0, 10) + " · 上海时间" : "同步状态待确认"}
            </small>
          </div>
          <div className="stat">
            <div>Meta 加购覆盖</div>
            <strong>{pct(cart?.coverage)}</strong>
            <small>数据集汇总</small>
          </div>
          <div className="stat">
            <div>购买事件 ID 覆盖</div>
            <strong>{pct(purchase?.browserId)}</strong>
            <small>去重线索 · Shopify 上报</small>
          </div>
        </div>
        {sync && sync.sent < sync.total && (
          <p className="warning" role="status">
            近 24 小时有 {sync.total - sync.sent} 条加购缺少成功回执，可展开下方发送详情。
          </p>
        )}
        <p>主站回执只反映发送结果。Meta 按自己的统计时段汇总，无法据此确认某一单已去重或归因。</p>
        {quality && !quality.rows && (
          <p className="warning">
            Meta 暂未返回质量数据，请核对读取权限和数据集。主站回执仍可单独查看。
          </p>
        )}
        {quality?.rows && (
          <details>
            <summary>
              Meta 事件覆盖明细 {quality.at && " · " + timestamp(quality.at) + " 读取"}
              <Icon name="down" s={15} />
            </summary>
            <table>
              <thead>
                <tr>
                  <th>事件</th>
                  <th>事件覆盖</th>
                  <th>浏览器事件 ID 覆盖</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(labels).map(([key, label]) => {
                  const r = quality.rows?.find((row) => row.name === key);
                  return (
                    <tr key={key}>
                      <td>{label}</td>
                      <td>{pct(r?.coverage)}</td>
                      <td>{pct(r?.browserId)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </details>
        )}
      </section>
    </div>
  );
}
