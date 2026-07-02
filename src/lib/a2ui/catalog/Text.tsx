import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { A2uiComponent } from "../types";

interface TextProps {
  title?: string;
  content: string;
  format?: "markdown" | "plain";
}

export function Text({ component }: { component: A2uiComponent }) {
  const { title, content, format } = (component.props ?? {}) as Partial<TextProps>;
  if (!content) return null;
  const displayTitle = title ?? (component.id === "text_limitations" ? "数据局限说明" : "");

  if (format === "markdown") {
    return (
      <div className="a2ui-card generic-text">
        {displayTitle && (
          <div className="a2ui-card-head">
            <span className="a2ui-card-label">{displayTitle}</span>
          </div>
        )}
        <div className="a2ui-text markdown">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
        </div>
      </div>
    );
  }

  return (
    <div className="a2ui-card generic-text">
      {displayTitle && (
        <div className="a2ui-card-head">
          <span className="a2ui-card-label">{displayTitle}</span>
        </div>
      )}
      <div className="a2ui-text plain">{content}</div>
    </div>
  );
}
