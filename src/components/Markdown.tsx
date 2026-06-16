import { memo, useEffect, useState, type ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import type { A2uiSurface, A2uiAction } from "../lib/a2ui";
import { A2uiRenderer } from "../lib/a2ui/A2uiRenderer";
import { isChartComponent, renderChartImg } from "../lib/a2ui/ChartInline";
import "highlight.js/styles/github-dark.css";

interface MarkdownProps {
  children: string;
  rewriteSrc?: (src: string) => string;
  a2uiSurface?: A2uiSurface;
  enableHighlight?: boolean;
  deferRender?: boolean;
  deferMs?: number;
  loadingLabel?: string;
  onA2uiAction?: (action: A2uiAction) => void;
}

/** 从纯文本中移除所有 `<!--a2ui:xxx-->` 注释标记。 */
function stripA2uiMarkers(text: string): string {
  return text.replace(/<!--a2ui:([\w.:-]+)-->/g, "");
}

/** 公共 Markdown 组件配置（仅 img 拦截，供分段渲染复用） */
function makeMdComponents(
  a2uiSurface: A2uiSurface | undefined,
  rewriteSrc: ((src: string) => string) | undefined,
  onAction: ((action: A2uiAction) => void) | undefined,
): Components {
  return {
    img: ({ src, alt, ...rest }) => {
      const s = typeof src === "string" ? src : "";
      if (a2uiSurface) {
        return renderChartImg({ src: s, alt: alt ?? "", a2uiSurface, rewriteSrc, onAction });
      }
      if (s.startsWith("a2ui:")) return null;
      const resolved = typeof src === "string" && rewriteSrc ? rewriteSrc(s) : s;
      return <img src={resolved} alt={alt ?? ""} loading="lazy" {...rest} />;
    },
  };
}

/** 将 Markdown 文本按 `<!--a2ui:component_id-->` 切分为 Markdown 段落 + A2UI 组件交替渲染。 */
function renderSegments(
  text: string,
  a2uiSurface: A2uiSurface,
  rewriteSrc: ((src: string) => string) | undefined,
  onAction: ((action: A2uiAction) => void) | undefined,
  enableHighlight: boolean,
): ReactNode {
  const segments: ReactNode[] = [];
  const regex = /<!--a2ui:([\w.:-]+)-->/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  const pushMarkdown = (markdown: string) => {
    if (!markdown.trim()) return;
    segments.push(
      <ReactMarkdown
        key={key++}
        remarkPlugins={[remarkGfm]}
        rehypePlugins={enableHighlight ? [rehypeHighlight] : []}
        components={makeMdComponents(a2uiSurface, rewriteSrc, onAction)}
      >
        {markdown}
      </ReactMarkdown>,
    );
  };

  while ((match = regex.exec(text)) !== null) {
    // Markdown 段落（匹配之前的文本）
    if (match.index > lastIndex) {
      pushMarkdown(text.slice(lastIndex, match.index));
    }
    // 报告正文只内联替换图表组件；非图表标记由原始 Markdown 图片/SVG 承载。
    const componentId = match[1];
    const component = a2uiSurface.components.find((c) => c.id === componentId);
    if (component && isChartComponent(component)) {
      segments.push(
        <div key={key++} className="a2ui-inline-block" data-a2ui-id={componentId}>
          <A2uiRenderer
            surface={{ ...a2uiSurface, components: [component] }}
            onAction={onAction ?? (() => {})}
          />
        </div>,
      );
    }
    lastIndex = match.index + match[0].length;
  }
  // 尾部文本
  if (lastIndex < text.length) {
    pushMarkdown(text.slice(lastIndex));
  }
  return segments.length === 1 ? segments[0] : <>{segments}</>;
}

function MarkdownImpl({
  children,
  rewriteSrc,
  a2uiSurface,
  enableHighlight = true,
  deferRender = false,
  deferMs = 300,
  loadingLabel = "正在处理内容…",
  onA2uiAction,
}: MarkdownProps) {
  const [ready, setReady] = useState(!deferRender);
  const hasA2uiMarkers = a2uiSurface && children.includes("<!--a2ui:");

  useEffect(() => {
    if (!deferRender) {
      setReady(true);
      return;
    }
    setReady(false);
    const timer = window.setTimeout(() => setReady(true), deferMs);
    return () => window.clearTimeout(timer);
  }, [children, deferMs, deferRender]);

  const content = ready ? (
    hasA2uiMarkers ? (
      renderSegments(children, a2uiSurface!, rewriteSrc, onA2uiAction, enableHighlight)
    ) : (
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={enableHighlight ? [rehypeHighlight] : []}
        components={makeMdComponents(a2uiSurface, rewriteSrc, onA2uiAction)}
      >
        {stripA2uiMarkers(children)}
      </ReactMarkdown>
    )
  ) : (
    <p className="markdown-loading">{loadingLabel}</p>
  );

  return <div className="markdown">{content}</div>;
}

export const Markdown = memo(MarkdownImpl);
