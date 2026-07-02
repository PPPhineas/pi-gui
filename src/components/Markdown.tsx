import { createElement, memo, useEffect, useState, type ReactNode } from "react";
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
  onFollowupClick?: (prompt: string) => void;
  onAnnotateBlock?: (block: { blockId: string; blockText: string; blockIndex: number }) => void;
  annotationStatus?: Record<string, "open" | "applied">;
  annotationMode?: boolean;
  activeAnnotationId?: string;
}


const FOLLOWUP_BLOCK_RE = /<followup_suggestions>\s*([\s\S]*?)\s*<\/followup_suggestions>/gi;

function extractFollowups(text: string): { markdown: string; followups: string[] } {
  const followups: string[] = [];
  const markdown = text.replace(FOLLOWUP_BLOCK_RE, (_match, raw: string) => {
    const source = String(raw ?? "").trim();
    try {
      const parsed = JSON.parse(source) as unknown;
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          const value = String(item ?? "").trim();
          if (value) followups.push(value);
        }
      }
    } catch {
      for (const line of source.split(/\r?\n/)) {
        const value = line.replace(/^[-*\d.、\s]+/, "").trim();
        if (value) followups.push(value);
      }
    }
    return "";
  });
  return { markdown: markdown.replace(/<followup_suggestions>[\s\S]*$/i, ""), followups: [...new Set(followups)].slice(0, 4) };
}
function textFromNode(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textFromNode).join("");
  if (node && typeof node === "object" && "props" in node) {
    const props = (node as { props?: { children?: ReactNode } }).props;
    return textFromNode(props?.children);
  }
  return "";
}

function blockIdFor(text: string): string {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `block_${(hash >>> 0).toString(16)}`;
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
  onAnnotateBlock: ((block: { blockId: string; blockText: string; blockIndex: number }) => void) | undefined,
  annotationStatus: Record<string, "open" | "applied"> | undefined,
  annotationMode: boolean,
  activeAnnotationId: string | undefined,
  nextBlockIndex: () => number,
): Components {
  const annotatable =
    (tag: string) =>
    ({ children, node: _node, ...rest }: { children?: ReactNode; node?: unknown } & Record<string, unknown>) => {
      if (!onAnnotateBlock) return createElement(tag, rest, children);
      const blockText = textFromNode(children).trim();
      if (!blockText) return createElement(tag, rest, children);
      const blockId = blockIdFor(blockText);
      const blockIndex = nextBlockIndex();
      const status = annotationStatus?.[blockId];
      const className = [
        typeof rest.className === "string" ? rest.className : "",
        status ? `annotated-block annotation-${status}` : "",
        annotationMode ? "annotatable-block" : "",
        blockId === activeAnnotationId ? "annotation-active" : "",
      ].filter(Boolean).join(" ") || undefined;
      return createElement(
        tag,
        {
          ...rest,
          className,
          id: `annotation-${blockId}`,
          "data-block-id": blockId,
          "data-block-text": blockText,
          "data-block-index": String(blockIndex),
          title: annotationMode ? "点击添加批注" : undefined,
          onClick: annotationMode
            ? () => onAnnotateBlock({ blockId, blockText, blockIndex })
            : undefined,
          onContextMenu: (event: React.MouseEvent) => {
            event.preventDefault();
            onAnnotateBlock({ blockId, blockText, blockIndex });
          },
        },
        children,
      );
    };

  return {
    p: annotatable("p"),
    li: annotatable("li"),
    h1: annotatable("h1"),
    h2: annotatable("h2"),
    h3: annotatable("h3"),
    h4: annotatable("h4"),
    h5: annotatable("h5"),
    h6: annotatable("h6"),
    img: ({ src, alt, ...rest }: { src?: string; alt?: string } & Record<string, unknown>) => {
      const s = typeof src === "string" ? src : "";
      if (a2uiSurface) {
        return renderChartImg({ src: s, alt: alt ?? "", a2uiSurface, rewriteSrc, onAction });
      }
      if (s.startsWith("a2ui:")) return null;
      const resolved = typeof src === "string" && rewriteSrc ? rewriteSrc(s) : s;
      return <img src={resolved} alt={alt ?? ""} loading="lazy" {...rest} />;
    },
  } as unknown as Components;
}

/** 将 Markdown 文本按 `<!--a2ui:component_id-->` 切分为 Markdown 段落 + A2UI 组件交替渲染。 */
function renderSegments(
  text: string,
  a2uiSurface: A2uiSurface,
  rewriteSrc: ((src: string) => string) | undefined,
  onAction: ((action: A2uiAction) => void) | undefined,
  enableHighlight: boolean,
  onAnnotateBlock: ((block: { blockId: string; blockText: string; blockIndex: number }) => void) | undefined,
  annotationStatus: Record<string, "open" | "applied"> | undefined,
  annotationMode: boolean,
  activeAnnotationId: string | undefined,
): ReactNode {
  const segments: ReactNode[] = [];
  const regex = /<!--a2ui:([\w.:-]+)-->/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  let blockIndex = 0;
  const nextBlockIndex = () => blockIndex++;

  const pushMarkdown = (markdown: string) => {
    if (!markdown.trim()) return;
    segments.push(
      <ReactMarkdown
        key={key++}
        remarkPlugins={[remarkGfm]}
        rehypePlugins={enableHighlight ? [rehypeHighlight] : []}
        components={makeMdComponents(
          a2uiSurface,
          rewriteSrc,
          onAction,
          onAnnotateBlock,
          annotationStatus,
          annotationMode,
          activeAnnotationId,
          nextBlockIndex,
        )}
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
  onFollowupClick,
  onAnnotateBlock,
  annotationStatus,
  annotationMode = false,
  activeAnnotationId,
}: MarkdownProps) {
  const [ready, setReady] = useState(!deferRender);
  const { markdown, followups } = extractFollowups(children);
  const hasA2uiMarkers = a2uiSurface && markdown.includes("<!--a2ui:");
  let blockIndex = 0;
  const nextBlockIndex = () => blockIndex++;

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
      renderSegments(
        markdown,
        a2uiSurface!,
        rewriteSrc,
        onA2uiAction,
        enableHighlight,
        onAnnotateBlock,
        annotationStatus,
        annotationMode,
        activeAnnotationId,
      )
    ) : (
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={enableHighlight ? [rehypeHighlight] : []}
        components={makeMdComponents(
          a2uiSurface,
          rewriteSrc,
          onA2uiAction,
          onAnnotateBlock,
          annotationStatus,
          annotationMode,
          activeAnnotationId,
          nextBlockIndex,
        )}
      >
        {stripA2uiMarkers(markdown)}
      </ReactMarkdown>
    )
  ) : (
    <p className="markdown-loading">{loadingLabel}</p>
  );

  return (
    <div className="markdown">
      {content}
      {onFollowupClick && followups.length > 0 && (
        <div className="markdown-followups" aria-label="建议追问">
          <span>你可以继续问：</span>
          {followups.map((item) => (
            <button key={item} type="button" onClick={() => onFollowupClick(item)} title={item}>
              {item}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export const Markdown = memo(MarkdownImpl);
