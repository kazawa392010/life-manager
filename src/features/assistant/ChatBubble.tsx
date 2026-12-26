import { Bot, User } from 'lucide-react';
import type { AiChatMessage } from '../../types';
import { ActionCard } from './ActionCard';

export function ChatBubble({
  message,
  onApplyAction,
}: {
  message: AiChatMessage;
  onApplyAction: (actionIndex: number) => Promise<void>;
}) {
  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="flex max-w-[85%] items-start gap-2">
          <p
            className="rounded-xl2 rounded-tr-sm px-4 py-2 text-sm text-white shadow-glow-sm"
            style={{ backgroundImage: 'linear-gradient(135deg, rgb(var(--color-accent)), rgb(var(--color-accent-2)))' }}
          >
            {message.content}
          </p>
          <span className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface2">
            <User className="h-4 w-4 text-muted" />
          </span>
        </div>
      </div>
    );
  }

  const reportActions = (message.actions ?? []).filter((a) => a.type === 'generate_report' || a.type === 'review_productivity');
  const writeActions = (message.actions ?? []).filter((a) => a.type !== 'generate_report' && a.type !== 'review_productivity');

  return (
    <div className="flex justify-start">
      <div className="flex w-full max-w-[90%] items-start gap-2">
        <span className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent/15">
          <Bot className="h-4 w-4 text-accent" />
        </span>
        <div className="min-w-0 flex-1 space-y-2">
          {message.content && (
            <p className="whitespace-pre-wrap rounded-xl2 rounded-tl-sm bg-surface2 px-4 py-2 text-sm">{message.content}</p>
          )}

          {reportActions.map((action, i) => (
            <div key={`report-${i}`} className="card whitespace-pre-wrap border-accent2/30 bg-surface2/60 p-4 text-sm leading-relaxed">
              {typeof action.payload.text === 'string' ? action.payload.text : action.summary}
            </div>
          ))}

          {writeActions.length > 0 && (
            <div className="space-y-2">
              {(message.actions ?? []).map((action, index) => {
                if (action.type === 'generate_report' || action.type === 'review_productivity') return null;
                return (
                  <ActionCard
                    key={index}
                    action={action}
                    result={message.actionResults?.[index]}
                    onApply={() => onApplyAction(index)}
                  />
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
