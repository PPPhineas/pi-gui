import type { ConversationalResult } from "../lib/risk-api";

interface RiskConversationViewProps {
  result: ConversationalResult;
  onQuickReply?: (prompt: string) => void;
}

export function RiskConversationView({ result, onQuickReply }: RiskConversationViewProps) {
  const summaryCards = result.summary_cards ?? [];
  const evidenceGroups = result.evidence_groups ?? [];
  const keyPoints = result.key_points ?? [];
  const tasks = result.recommendation_tasks ?? [];
  const quickReplies = result.quick_replies ?? [];

  return (
    <div className="risk-conversation-view">
      <div className="risk-conversation-main">
        <div className="risk-conversation-opening">{result.opening}</div>

        {summaryCards.length > 0 && (
          <div className="risk-conversation-summary">
            {summaryCards.map((card) => (
              <div key={`${card.label}-${card.value}`} className="risk-conversation-stat">
                <div className="risk-conversation-stat-value">{card.value}</div>
                <div className="risk-conversation-stat-label">{card.label}</div>
              </div>
            ))}
          </div>
        )}

        {evidenceGroups.length > 0 && (
          <div className="risk-conversation-section">
            <div className="risk-conversation-section-title">证据链</div>
            <div className="risk-conversation-evidence">
              {evidenceGroups.slice(0, 4).map((group) => (
                <div key={group.title} className="risk-conversation-evidence-group">
                  <div className="risk-conversation-evidence-title">{group.title}</div>
                  <ul>
                    {(group.items ?? []).slice(0, 4).map((item, index) => (
                      <li key={`${group.title}-${index}`}>{item}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        )}

        {keyPoints.length > 0 && (
          <div className="risk-conversation-section">
            <div className="risk-conversation-section-title">重点点位</div>
            <div className="risk-conversation-points">
              {keyPoints.slice(0, 5).map((point) => (
                <div key={point.monitor_point_code} className="risk-conversation-point">
                  <div className="risk-conversation-point-head">
                    <span className="risk-conversation-code">{point.monitor_point_code}</span>
                    <span className="risk-conversation-badge">{point.risk_label ?? "重点关注"}</span>
                  </div>
                  <div className="risk-conversation-reason">{point.reason}</div>
                  <div className="risk-conversation-suggestion">{point.suggestion}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tasks.length > 0 && (
          <div className="risk-conversation-section">
            <div className="risk-conversation-section-title">处置建议</div>
            <div className="risk-conversation-tasks">
              {tasks.slice(0, 6).map((task, index) => (
                <div key={`${task.priority}-${index}`} className="risk-conversation-task">
                  <span>{task.priority}</span>
                  <p>{task.task}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {quickReplies.length > 0 && (
        <aside className="risk-conversation-quick" aria-label="建议追问">
          <div className="risk-conversation-quick-title">你可以继续问</div>
          {quickReplies.map((item) => (
            <button
              key={item.id}
              type="button"
              className="risk-conversation-quick-link"
              onClick={() => onQuickReply?.(item.prompt)}
              title={item.prompt}
            >
              {item.label}
            </button>
          ))}
        </aside>
      )}
    </div>
  );
}
