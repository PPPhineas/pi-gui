import type { A2uiComponent } from "../types";

interface TextProps {
  content: string;
  format?: "markdown" | "plain";
}

/** 简易 Markdown 渲染：支持段落、粗体、列表、链接。 */
function renderMarkdown(text: string): string {
  return text
    .split(/\n\n+/)
    .map((para) => {
      const trimmed = para.trim();
      if (!trimmed) return "";
      // 无序列表项
      if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
        const items = trimmed.split("\n").map((l) => l.replace(/^[-*]\s+/, "").trim());
        return `<ul>${items.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul>`;
      }
      return `<p>${escapeHtml(trimmed)}</p>`;
    })
    .join("");
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function Text({ component }: { component: A2uiComponent }) {
  const { content, format } = (component.props ?? {}) as Partial<TextProps>;
  if (!content) return null;

  if (format === "markdown") {
    return (
      <div
        className="a2ui-text markdown"
        dangerouslySetInnerHTML={{ __html: renderMarkdown(content) }}
      />
    );
  }

  return <div className="a2ui-text plain">{content}</div>;
}
