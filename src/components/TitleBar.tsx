import { useEffect, useState } from "react";
import { Minus, Square, Copy, X } from "lucide-react";

/**
 * 无边框窗口的自定义标题栏。整行作为 Electron 拖拽区，右侧三个窗口按钮
 * 通过 preload 暴露的 window.piGui.window 控制。
 */
export function TitleBar() {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    const win = window.piGui.window;
    win.isMaximized().then(setMaximized);
    return win.onMaximizedChange(setMaximized);
  }, []);

  const win = window.piGui.window;

  return (
    <div className="titlebar">
      <div className="titlebar-brand">
        <span className="titlebar-dot" />
        <span className="titlebar-title">GeoSafeAIStudio</span>
      </div>
      <div className="titlebar-controls">
        <button
          className="titlebar-btn"
          onClick={() => win.minimize()}
          title="最小化"
        >
          <Minus size={15} />
        </button>
        <button
          className="titlebar-btn"
          onClick={() => win.toggleMaximize()}
          title={maximized ? "还原" : "最大化"}
        >
          {maximized ? <Copy size={13} /> : <Square size={13} />}
        </button>
        <button
          className="titlebar-btn titlebar-close"
          onClick={() => win.close()}
          title="关闭"
        >
          <X size={16} />
        </button>
      </div>
    </div>
  );
}
