import type { traceEvidence } from "@/server/meta/evidence";
import { metaEvidenceTime as time } from "./MetaOrderReconciliation";

type Delivery = NonNullable<ReturnType<typeof traceEvidence>>["delivery"];
const outcomes = {
  accepted: "接口已接收",
  rejected: "接口未确认接收",
  http_error: "HTTP 请求失败",
  invalid_response: "响应无法解析",
  timeout: "请求超时",
  transport_error: "网络请求失败",
};
const topics = {
  deduplication: "去重标识",
  browser_id: "浏览器标识",
  click_id: "点击标识",
  timing: "事件时间",
  matching: "匹配字段",
  product: "商品字段",
  other: "其他",
};
const modes = { live: "正式", test: "测试", simulation: "本地模拟" };
const fields = {
  agent: "浏览器类型",
  ip: "IP",
  externalId: "外部编号",
  fbp: "fbp",
  fbc: "fbc",
} as const;

export function MetaDeliveryDetails({
  delivery,
  createdAt,
  attempts,
}: {
  delivery: Delivery;
  createdAt: number;
  attempts: number;
}) {
  if (!delivery)
    return attempts > 0 ? (
      <p className="muted">这条记录没有保存逐次发送明细。请以原有状态为准。</p>
    ) : null;
  const ingested = delivery.ingestedAt;
  return (
    <section aria-label="加购发送诊断">
      <h4>加购发送诊断</h4>
      <p className="muted">
        时间按上海时区显示。接口接收不代表浏览器与服务器事件已配对、去重或计入广告转化。
      </p>
      {ingested !== null && (
        <p>
          主站收到事件 {time(ingested)} ·{" "}
          {ingested >= createdAt
            ? `与浏览器时间相差 ${ingested - createdAt} ms`
            : "浏览器时间快于主站，需核对时钟"}
        </p>
      )}
      {delivery.attempts
        .slice()
        .reverse()
        .map((a) => {
          const present = (Object.keys(fields) as (keyof typeof fields)[])
            .filter((k) => a.signals[k])
            .map((k) => fields[k]);
          return (
            <div key={a.attempt}>
              <strong>
                第 {a.attempt} 次 · {modes[a.mode]} · {outcomes[a.outcome]}
              </strong>
              <dl>
                <dt>发送时间</dt>
                <dd>
                  {time(a.startedAt)} · 请求耗时 {a.elapsedMs} ms
                </dd>
                <dt>目标</dt>
                <dd>
                  Pixel {a.pixelId ?? "—"} · {a.version ?? "—"}
                </dd>
                <dt>事件编号核对</dt>
                <dd>
                  {a.eventIdMatches == null
                    ? "未核对"
                    : a.eventIdMatches
                      ? "与站内事件编号一致"
                      : "与站内事件编号不一致"}
                </dd>
                <dt>接口响应</dt>
                <dd>
                  HTTP {a.httpStatus ?? "—"} · 接收 {a.received ?? "—"} 条
                  {a.code != null && ` · 错误码 ${a.code}`}
                  {a.subcode != null && ` · 子码 ${a.subcode}`}
                </dd>
                <dt>Meta 追踪号</dt>
                <dd>{a.traceId ?? "未取得"}</dd>
                <dt>返回提示</dt>
                <dd>
                  {a.messageCount == null
                    ? "未提供"
                    : a.messageCount === 0
                      ? "无"
                      : `${a.messageCount} 条 · ${a.categories.map((k) => topics[k]).join("、")}${a.messageCount > 16 ? "（仅分类前 16 条）" : ""}`}
                </dd>
                <dt>携带的匹配字段</dt>
                <dd>{present.join("、") || "无"}</dd>
              </dl>
            </div>
          );
        })}
    </section>
  );
}
