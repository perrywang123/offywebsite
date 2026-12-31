import Link from "next/link";
import { useState } from "react";
import type { View } from "./AdminConsole";

const pages: Record<View, [string, string]> = {
  meta: ["广告分析", "M3 3v18h18M8 16v-4m5 4V6m5 10V9"],
  checkouts: ["结账诊断", "M3 6h18v13H3zM3 10h18M7 15h4"],
  collabs: ["Collabs 核对", "M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0m5 0 2 2 4-4"],
  partners: [
    "合作达人",
    "M4 20v-2a4 4 0 0 1 4-4h5a4 4 0 0 1 4 4v2M7 7a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0M18 5q4 3 0 6m1 4q2 1 2 4",
  ],
  codes: ["优惠码管理", "M3 4h9l9 9-8 8L3 11zM8 8h.2"],
  orders: ["订单佣金", "M5 3h14v18l-4-2-3 2-3-2-4 2zM9 8h6m-6 5h4"],
  settlements: ["月度结算", "M3 5h18v15H3zM3 10h18M8 3v4m8-4v4"],
  "home-config": ["首页配置", "m3 10 9-7 9 7v10h-6v-7H9v7H3z"],
  "product-detail": ["详情页配置", "M4 3h16v18H4zM8 7h8v5H8zM8 16h5"],
  about: ["About Us 配置", "M3 5h18v14H3zM3 10h18M9 10v9"],
  "product-priority": ["商品排序", "M4 6h10M4 12h7m-7 6h4M18 5v14m-4-4 4 4 4-4"],
  series: ["系列管理", "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"],
};
const groups: { label: string; views: View[]; legacy?: boolean }[] = [
  { label: "经营分析", views: ["meta", "checkouts", "collabs"] },
  { label: "店铺内容", views: ["home-config", "product-detail", "about"] },
  { label: "商品管理", views: ["product-priority", "series"] },
  { label: "合作管理", legacy: true, views: ["partners", "codes", "orders", "settlements"] },
];
export function pageTitle(view: View) {
  return {
    title: pages[view][0],
    group: groups.find((group) => group.views.includes(view))?.label,
  };
}
export function AdminNavigation({
  current,
  collabs,
  email,
  logout,
}: {
  current: View;
  collabs: boolean;
  email: string;
  logout: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <aside className="sidebar">
      <div className="sidebar-heading">
        <Link className="wordmark" href="/admin">
          OFFY<span>管理后台</span>
        </Link>
        <button
          type="button"
          className="nav-toggle"
          aria-expanded={open}
          aria-controls="admin-menu"
          onClick={() => setOpen(!open)}
        >
          {pageTitle(current).title}
          <svg aria-hidden width="16" height="16" viewBox="0 0 24 24">
            <path d="m5 9 7 7 7-7" stroke="currentColor" strokeWidth="2" fill="none" />
          </svg>
        </button>
      </div>
      <div className="sidebar-menu" id="admin-menu" data-expanded={open}>
        <nav aria-label="后台导航">
          {groups.map(({ label, views, legacy }) => {
            if (legacy && collabs) return null;
            const visible = views.filter((key) => key !== "collabs" || collabs);
            if (!visible.length) return null;
            return (
              <div className="nav-group" key={label}>
                <p className="sidebar-label">{label}</p>
                {visible.map((key) => {
                  const row = (
                    <>
                      <svg
                        aria-hidden
                        viewBox="0 0 24 24"
                        width="18"
                        height="18"
                        stroke="currentColor"
                        fill="none"
                        strokeWidth="1.7"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d={pages[key][1]} />
                      </svg>
                      {pages[key][0]}
                    </>
                  );
                  return (
                    <Link
                      key={key}
                      href={"/admin/" + key}
                      prefetch={false}
                      aria-current={current === key ? "page" : undefined}
                      onClick={() => setOpen(false)}
                    >
                      {row}
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </nav>
        <div className="sidebar-bottom">
          <small>{email}</small>
          <button onClick={logout}>
            退出登录 <span aria-hidden>↗</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
