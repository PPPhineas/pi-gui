import { useEffect, useState } from "react";
import { MessageSquare } from "lucide-react";
import { TitleBar } from "./components/TitleBar";
import { PiChatPanel } from "./panels/PiChatPanel";
import "./App.css";

type View = "pi";

const NAV: { key: View; label: string; icon: typeof MessageSquare }[] = [
  { key: "pi", label: "聊天", icon: MessageSquare },
];

function App() {
  const [view, setView] = useState<View>("pi");

  // 禁用浏览器右键菜单（原生应用感）。
  useEffect(() => {
    const onCtx = (e: MouseEvent) => e.preventDefault();
    document.addEventListener("contextmenu", onCtx);
    return () => document.removeEventListener("contextmenu", onCtx);
  }, []);

  return (
    <div className="app">
      <TitleBar />
      <div className="workbench">
        <nav className="activity-rail">
          {NAV.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              className={`activity-btn${view === key ? " active" : ""}`}
              onClick={() => setView(key)}
              title={label}
            >
              <Icon size={20} />
              <span className="activity-label">{label}</span>
            </button>
          ))}
        </nav>
        <div className="panel-host">
          <div className={`panel-slot${view === "pi" ? "" : " hidden"}`}>
            <PiChatPanel />
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
