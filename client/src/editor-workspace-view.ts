import type * as ReactTypes from "react";
import { getEditorWorkspace, type PaneId } from "./editor-workspace";

type Runtime = { jsx: (...args: any[]) => any; jsxs: (...args: any[]) => any };

/** Uses the host's React runtime, so the recovered editor keeps its hooks and extensions. */
export function createEditorWorkspaceView(React: typeof ReactTypes, runtime: Runtime, createEditor: (id: PaneId) => any) {
  const { jsx, jsxs } = runtime;
  const editors = { left: createEditor("left"), right: createEditor("right") };
  const splitIcon = jsx("svg", { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, "aria-hidden": true, children: [jsx("rect", { x: 3, y: 4, width: 18, height: 16, rx: 2 }), jsx("path", { d: "M12 4v16" })] });

  return function EditorWorkspaceView({ open }: { open: boolean }) {
    const workspace = getEditorWorkspace();
    const state = React.useSyncExternalStore(workspace.subscribe, workspace.getSnapshot, workspace.getSnapshot);
    const root = React.useRef<HTMLDivElement>(null);
    const area = React.useRef<HTMLDivElement>(null);
    const [width, setWidth] = React.useState(0);
    const [merging, setMerging] = React.useState(false);
    const [dragging, setDragging] = React.useState(false);
    React.useLayoutEffect(() => {
      if (!root.current) return;
      const observer = new ResizeObserver(entries => setWidth(entries[0].contentRect.width));
      observer.observe(root.current);
      return () => observer.disconnect();
    }, []);
    const compact = width > 0 && width < 640;
    const updateFromPointer = (clientX: number) => {
      const rect = area.current?.getBoundingClientRect();
      if (!rect?.width) return;
      const min = Math.min(.45, 280 / rect.width);
      workspace.setRatio(Math.max(min, Math.min(1 - min, (clientX - rect.left) / rect.width)));
    };
    const merge = async () => {
      setMerging(true);
      try { await workspace.merge(); }
      finally { setMerging(false); }
    };
    const controls = jsxs("div", { className: "editor-workspace__controls", children: [
      state.split && compact && jsxs("div", { className: "editor-workspace__switch", role: "group", "aria-label": "选择编辑栏", children: (["left", "right"] as PaneId[]).map(id => jsx("button", { type: "button", "aria-pressed": state.active === id, title: (id === "left" ? "左栏" : "右栏") + (state.panes[id].openName ? " · " + state.panes[id].openName : " · 未打开文件"), onClick: () => workspace.activate(id), children: id === "left" ? "左栏" : "右栏" }, id)) }),
      jsx("button", { type: "button", className: "editor-workspace__split", disabled: merging, "aria-pressed": state.split, "aria-label": state.split ? "合并为单栏" : "左右分栏", title: state.split ? "保存两栏并合并，保留当前选中栏" : "左右分栏显示两个文件", onClick: state.split ? merge : workspace.enableSplit, children: [splitIcon, jsx("span", { children: merging ? "正在保存…" : state.split ? "合并为单栏" : "左右分栏" })] }),
    ] });
    const pane = (id: PaneId) => {
      const p = state.panes[id];
      const active = state.active === id;
      const visible = open && (state.split ? !compact || active : active);
      return jsxs("section", {
        key: id,
        className: "editor-workspace__pane" + (active ? " is-active" : ""),
        "data-editor-pane": id,
        "aria-label": id === "left" ? "左侧编辑区" : "右侧编辑区",
        "aria-hidden": !visible,
        inert: !visible,
        style: { display: visible ? "flex" : "none" },
        onPointerDownCapture: () => workspace.activate(id),
        onFocusCapture: () => workspace.activate(id),
        children: [
          jsx(editors[id], { open: visible, workspaceControls: active ? controls : null }),
          state.split && !p.openName && !p.loading && jsxs("div", { className: "editor-workspace__empty", children: [jsx("strong", { children: id === "left" ? "左侧编辑区" : "右侧编辑区" }), jsx("span", { children: "点击此栏，再从左侧选择文件" })] }),
          p.loading && jsx("div", { className: "editor-workspace__notice", role: "status", children: "正在打开文件…" }),
          p.error && jsxs("div", { className: "editor-workspace__notice is-error", role: "status", children: [jsx("span", { children: p.error }), p.retry && jsx("button", { type: "button", onClick: () => void workspace.open(p.retry!.group, p.retry!.name, id), children: "重试" })] }),
        ],
      });
    };
    return jsxs("div", {
      ref: root,
      className: "editor-workspace" + (open ? " is-open" : "") + (state.split ? " is-split" : "") + (compact ? " is-compact" : "") + (dragging ? " is-dragging" : ""),
      "aria-hidden": !open,
      inert: !open,
      children: [
        jsxs("div", { ref: area, className: "editor-workspace__panes", style: state.split && !compact ? { gridTemplateColumns: `minmax(280px, ${state.ratio}fr) 7px minmax(280px, ${1 - state.ratio}fr)` } : undefined, children: [
          pane("left"),
          state.split && !compact && jsx("div", {
            className: "editor-workspace__separator",
            role: "separator",
            tabIndex: 0,
            "aria-label": "调整左右编辑区宽度",
            "aria-orientation": "vertical",
            "aria-valuemin": 20,
            "aria-valuemax": 80,
            "aria-valuenow": Math.round(state.ratio * 100),
            title: "拖动调整宽度，双击恢复等分；方向键调整",
            onDoubleClick: () => workspace.setRatio(.5),
            onPointerDown: (event: ReactTypes.PointerEvent<HTMLDivElement>) => {
              event.preventDefault();
              event.currentTarget.setPointerCapture(event.pointerId);
              setDragging(true);
            },
            onPointerMove: (event: ReactTypes.PointerEvent<HTMLDivElement>) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) updateFromPointer(event.clientX); },
            onPointerUp: (event: ReactTypes.PointerEvent<HTMLDivElement>) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); setDragging(false); },
            onLostPointerCapture: () => setDragging(false),
            onKeyDown: (event: ReactTypes.KeyboardEvent) => {
              if (!["ArrowLeft", "ArrowRight", "Home", "End", "Enter"].includes(event.key)) return;
              event.preventDefault();
              if (event.key === "Enter") workspace.setRatio(.5);
              else {
                const rect = area.current?.getBoundingClientRect();
                const min = rect ? Math.max(.2, 280 / rect.width) : .2;
                const next = event.key === "Home" ? min : event.key === "End" ? 1 - min : state.ratio + (event.key === "ArrowRight" ? .02 : -.02);
                workspace.setRatio(Math.max(min, Math.min(1 - min, next)));
              }
            },
          }),
          pane("right"),
        ] }),
      ],
    });
  };
}
