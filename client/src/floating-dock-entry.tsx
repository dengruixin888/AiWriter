import { createRoot } from "react-dom/client";
import {
  IconBook2,
  IconBrain,
  IconBulb,
  IconDatabase,
  IconFeather,
  IconSettings,
} from "@tabler/icons-react";
import { FloatingDock, type FloatingDockItem } from "./floating-dock";

function clickFirst(selector: string) {
  document.querySelector<HTMLElement>(selector)?.click();
}

function syncAccountAnchor(source: HTMLElement, avatar: HTMLElement) {
  const rect = avatar.getBoundingClientRect();
  source.style.left = `${rect.left}px`;
  source.style.top = `${rect.top}px`;
  source.style.width = `${rect.width}px`;
  source.style.height = `${rect.height}px`;
}

function goHome() {
  const session =
    document.querySelector<HTMLElement>(".srail__card.is-active .srail__card-main") ??
    document.querySelector<HTMLElement>(".srail__card .srail__card-main");
  if (session) {
    session.click();
    return;
  }
  clickFirst('.srail__entry[aria-label="新会话"]');
}

function items(): FloatingDockItem[] {
  return [
    { title: "首页", icon: <img src="/assets/icon-home.svg" alt="" />, onClick: goHome },
    {
      title: "世界观向量库",
      icon: <IconDatabase size={20} stroke={1.8} />,
      onClick: () => window.dispatchEvent(new Event("aiwriter:open-world-vector")),
    },
    {
      title: "项目长期记忆",
      icon: <IconBrain size={20} stroke={1.8} />,
      onClick: () => {
        window.dispatchEvent(new Event("aiwriter:open-memory-cards"));
        window.dispatchEvent(new Event("aiwriter:open-project-memory"));
      },
    },
    {
      title: "程序记忆",
      icon: <IconFeather size={20} stroke={1.8} />,
      onClick: () => {
        window.dispatchEvent(new Event("aiwriter:open-style-rules"));
        window.dispatchEvent(new Event("aiwriter:open-procedural-memory"));
      },
    },
    { title: "技能广场", icon: <img src="/assets/icon-skill.svg" alt="" />, onClick: () => clickFirst('.librail__plaza') },
    { title: "提示词广场", icon: <IconBulb size={20} />, onClick: () => window.dispatchEvent(new Event("aiwriter:open-prompt-plaza")) },
    { title: "目录栏", icon: <IconBook2 size={20} />, onClick: () => clickFirst('.header__icon-btn[aria-label*="目录栏"]') },
    { title: "设置", icon: <IconSettings size={20} />, onClick: () => clickFirst('.header__icon-btn[aria-label="设置"]') },
  ];
}

function hideObsoleteEntries() {
  document.querySelectorAll<HTMLElement>('.srail__entry[aria-label="新建对话"]').forEach((entry) => {
    if (entry.getAttribute("aria-label") !== "新会话") entry.setAttribute("aria-label", "新会话");
    if (entry.hasAttribute("aria-keyshortcuts")) entry.removeAttribute("aria-keyshortcuts");
    if (entry.hasAttribute("title")) entry.removeAttribute("title");
    const label = entry.querySelector<HTMLElement>(".srail__entry-label");
    if (label && label.textContent !== "新会话") label.textContent = "新会话";
    entry.querySelector<HTMLElement>(".srail__shortcut")?.remove();
  });
  document.querySelectorAll<HTMLElement>('.srail__entry[aria-label="风格蒸馏"]').forEach((entry) => {
    if (entry.style.display !== "none") entry.style.display = "none";
    const row = entry.closest<HTMLElement>(".srail__entryrow");
    if (row && row.style.display !== "none") row.style.setProperty("display", "none");
  });
  document.querySelectorAll<HTMLElement>('.header__icon-btn[aria-label="设置"], .header__icon-btn[aria-label="还原布局"], .header__icon-btn[aria-label*="目录栏"]').forEach((button) => {
    if (button.style.display !== "none") button.style.display = "none";
  });
  document.querySelectorAll<HTMLElement>(".librail__plaza").forEach((source) => {
    const bar = source.closest<HTMLElement>(".librail__topbar");
    if (bar && bar.style.display !== "none") bar.style.setProperty("display", "none");
  });
}

function mountHeaderAccount() {
  const source = document.querySelector<HTMLElement>(".userbar");
  const header = document.querySelector<HTMLElement>(".header");
  const winctl = document.querySelector<HTMLElement>(".winctl");
  if (!source || !header || !winctl) return;
  if (!source.classList.contains("userbar--source-hidden")) {
    source.classList.add("userbar--source-hidden");
  }
  let avatar = header.querySelector<HTMLButtonElement>(".header__account-avatar");
  if (!avatar) {
    avatar = document.createElement("button");
    avatar.type = "button";
    avatar.className = "header__account-avatar";
    avatar.setAttribute("aria-label", "账号");
    avatar.title = "账号";
    avatar.addEventListener("click", () => {
      syncAccountAnchor(source, avatar!);
      source.click();
    });
    header.insertBefore(avatar, winctl);
  }
  const sourceAvatar = source.querySelector(".userbar__avatar");
  const avatarText = sourceAvatar?.textContent?.trim() || "未";
  if (avatar.textContent !== avatarText) avatar.textContent = avatarText;
  avatar.classList.toggle("is-guest", !sourceAvatar?.textContent?.trim());
  syncAccountAnchor(source, avatar);
}

function mount() {
  const spacer = document.querySelector<HTMLElement>(".header__spacer");
  if (!spacer || spacer.dataset.floatingDockMounted === "1") return false;
  spacer.dataset.floatingDockMounted = "1";
  spacer.style.display = "flex";
  spacer.style.alignItems = "center";
  spacer.style.justifyContent = "center";
  spacer.style.pointerEvents = "auto";
  const dragBefore = document.createElement("span");
  dragBefore.className = "floating-dock-drag-region";
  dragBefore.dataset.tauriDragRegion = "true";
  const host = document.createElement("div");
  host.className = "floating-dock-host";
  host.dataset.noWindowDrag = "true";
  const dragAfter = dragBefore.cloneNode() as HTMLSpanElement;
  spacer.append(dragBefore, host, dragAfter);
  createRoot(host).render(<FloatingDock items={items()} />);
  hideObsoleteEntries();
  mountHeaderAccount();
  return true;
}

let scheduled = false;
function updateUI() {
  mount();
  hideObsoleteEntries();
  mountHeaderAccount();
}

function scheduleUpdate() {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    observer.disconnect();
    try {
      updateUI();
    } finally {
      observer.observe(document.documentElement, { childList: true, subtree: true });
    }
  });
}

const observer = new MutationObserver(() => {
  scheduleUpdate();
});

scheduleUpdate();
window.addEventListener("resize", () => {
  const source = document.querySelector<HTMLElement>(".userbar");
  const avatar = document.querySelector<HTMLElement>(".header__account-avatar");
  if (source && avatar) syncAccountAnchor(source, avatar);
}, { passive: true });
observer.observe(document.documentElement, { childList: true, subtree: true });

