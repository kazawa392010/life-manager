import { Bot, CalendarRange, ListTree, Send, TrendingUp } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChatBubble } from '../features/assistant/ChatBubble';
import { useAssistant } from '../features/assistant/useAssistant';

export default function AssistantPage() {
  const { messages, sending, error, dataLoading, sendMessage, applyAction, goals } = useAssistant();
  const [draft, setDraft] = useState('');
  const [searchParams, setSearchParams] = useSearchParams();
  const scrollRef = useRef<HTMLDivElement>(null);
  const autoSentRef = useRef(false);

  const goalIdParam = searchParams.get('goal');
  const promptParam = searchParams.get('prompt');
  const targetGoal = goalIdParam ? goals.find((g) => g.id === goalIdParam) : undefined;

  // Deep-link support: a goal-breakdown request from GoalsPage, or a
  // motivation-nudge prompt from the Today page banner. Sent once, then the
  // query params are cleared so refreshing the page doesn't resend it.
  useEffect(() => {
    if (autoSentRef.current || dataLoading) return;
    if (goalIdParam && targetGoal) {
      autoSentRef.current = true;
      void sendMessage(`Hãy chia mục tiêu "${targetGoal.title}" thành các cột mốc (milestone) nhỏ, cụ thể và khả thi.`);
      setSearchParams({}, { replace: true });
    } else if (promptParam) {
      autoSentRef.current = true;
      void sendMessage(promptParam);
      setSearchParams({}, { replace: true });
    }
  }, [goalIdParam, targetGoal, promptParam, dataLoading, sendMessage, setSearchParams]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, sending]);

  function handleSend(text?: string) {
    const toSend = text ?? draft;
    if (!toSend.trim() || sending) return;
    void sendMessage(toSend);
    setDraft('');
  }

  const quickActions = [
    { label: 'Lập lịch hôm nay', icon: CalendarRange, prompt: 'Hãy lập lịch cho hôm nay dựa trên các công việc và mục tiêu của tôi.' },
    { label: 'Lập lịch tuần này', icon: CalendarRange, prompt: 'Hãy đề xuất lịch cho cả tuần này dựa trên các công việc và mục tiêu của tôi.' },
    { label: 'Phân tích xu hướng gần đây', icon: TrendingUp, prompt: 'Hãy phân tích xu hướng hoàn thành công việc của tôi trong 7 ngày qua và viết một báo cáo ngắn.' },
    { label: 'Tôi đang mất động lực', icon: Bot, prompt: 'Dạo này tôi cảm thấy khá mất động lực và hay trì hoãn. Hãy động viên tôi dựa trên những gì tôi đã chia sẻ về bản thân.' },
  ];

  return (
    <div className="flex h-[calc(100vh-10rem)] flex-col space-y-4 md:h-[calc(100vh-6rem)]">
      <header>
        <h1 className="page-title flex items-center gap-2">
          <Bot className="h-6 w-6 text-accent" /> Trợ lý AI
        </h1>
        <p className="text-sm text-muted">
          Hỏi han, nhờ lập lịch, chia mục tiêu thành bước nhỏ, hoặc xin một bản phân tích. AI chỉ <strong>đề xuất</strong> — mọi
          thay đổi dữ liệu đều cần bạn bấm xác nhận.
        </p>
      </header>

      <div className="flex flex-wrap gap-2">
        {quickActions.map((qa) => (
          <button
            key={qa.label}
            type="button"
            className="btn-secondary gap-1.5 px-3 py-1.5 text-xs"
            onClick={() => handleSend(qa.prompt)}
            disabled={sending}
          >
            <qa.icon className="h-3.5 w-3.5" /> {qa.label}
          </button>
        ))}
        {goals.filter((g) => g.status === 'active').length > 0 && (
          <GoalBreakdownPicker goals={goals.filter((g) => g.status === 'active')} onPick={(title) => handleSend(`Hãy chia mục tiêu "${title}" thành các cột mốc nhỏ, cụ thể và khả thi.`)} disabled={sending} />
        )}
      </div>

      <div ref={scrollRef} className="card flex-1 space-y-3 overflow-y-auto p-4">
        {messages.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-sm text-muted">
            <Bot className="h-8 w-8 text-accent/50" />
            <p>Chào bạn! Hỏi mình điều gì đó, hoặc chọn một gợi ý nhanh ở trên.</p>
          </div>
        )}
        {messages.map((m) => (
          <ChatBubble key={m.id} message={m} onApplyAction={(idx) => applyAction(m.id, idx, m.actions![idx])} />
        ))}
        {sending && <p className="text-xs text-muted">Trợ lý đang soạn trả lời…</p>}
      </div>

      {error && <p className="text-sm text-danger">{error}</p>}

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
      >
        <input
          className="input"
          placeholder="Nhắn gì đó cho trợ lý..."
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          disabled={sending}
        />
        <button type="submit" className="btn-primary px-4" disabled={sending || !draft.trim()}>
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}

function GoalBreakdownPicker({
  goals,
  onPick,
  disabled,
}: {
  goals: { id: string; title: string }[];
  onPick: (title: string) => void;
  disabled: boolean;
}) {
  return (
    <label className="btn-secondary flex cursor-pointer items-center gap-1.5 px-3 py-1.5 text-xs">
      <ListTree className="h-3.5 w-3.5 shrink-0" />
      <select
        className="cursor-pointer bg-transparent text-text outline-none disabled:cursor-not-allowed"
        disabled={disabled}
        defaultValue=""
        onChange={(e) => {
          const goal = goals.find((g) => g.id === e.target.value);
          if (goal) onPick(goal.title);
          e.target.value = '';
        }}
      >
        <option value="" disabled>
          Chia mục tiêu thành bước nhỏ…
        </option>
        {goals.map((g) => (
          <option key={g.id} value={g.id}>
            {g.title}
          </option>
        ))}
      </select>
    </label>
  );
}
