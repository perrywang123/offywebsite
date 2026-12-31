"use client";
import { createContext, useContext, useEffect, useState } from "react";

export const PublicationTracking = createContext(false);
const changed = "offy-edition-saved";
export function usePublicationMessage() {
  const tracked = useContext(PublicationTracking);
  return (original: string) => {
    if (!tracked) return original;
    window.dispatchEvent(new Event(changed));
    return "已保存，请查看主站生效状态";
  };
}
const labels = {
  unconfirmed: "主站回执已超时，请检查连接",
  active: "已生效",
  restored: "已回退，主站正在使用之前的内容",
  pending: "已保存，待主站生效",
  failed: "发布失败",
};
type Receipt = { state: string; version: number; overdue: boolean; syncedAt?: number | null };
export function PublicationStatus({ read }: { read: () => Promise<Receipt> }) {
  const [text, setText] = useState("");
  useEffect(() => {
    let revision = 0;
    const refresh = async () => {
      const seq = ++revision;
      try {
        const receipt = await read();
        if (seq !== revision) return;
        const { state, version, overdue } = receipt;
        if (!Object.hasOwn(labels, state) || !Number.isSafeInteger(version)) throw Error();
        const label = labels[state as keyof typeof labels];
        setText(
          [
            label,
            receipt.syncedAt
              ? "主站事件同步至 " +
                new Date(receipt.syncedAt).toLocaleString("zh-CN", { hour12: false })
              : "",
            state === "failed" ? (version ? "主站仍显示上一版" : "暂无可用版本") : "",
            version ? "主站版本 " + version : "",
            overdue ? "已超过 60 秒，请检查发布任务" : "",
          ]
            .filter(Boolean)
            .join(" · "),
        );
      } catch {
        if (seq === revision) setText("主站状态暂时无法确认，正在重试");
      }
    };
    const update = () => {
      setText("正在确认主站状态");
      void refresh();
    };
    void refresh();
    const timer = setInterval(refresh, 10000);
    window.addEventListener(changed, update);
    return () => {
      revision++;
      clearInterval(timer);
      window.removeEventListener(changed, update);
    };
  }, [read]);
  return text ? (
    <p role="status" className="muted">
      {text}
    </p>
  ) : null;
}
