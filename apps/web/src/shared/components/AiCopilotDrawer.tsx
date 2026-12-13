import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { Sparkles, X, Send, ArrowRight, Database } from 'lucide-react';
import { aiApi } from '../api/endpoints';

interface AiCopilotDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  contextModule?: string;
}

interface CopilotMessage {
  role: 'user' | 'assistant';
  text: string;
  highlights?: Array<{ label: string; value: string }>;
  suggestedActions?: Array<{ label: string; route: string }>;
}

const QUICK_PROMPTS = [
  'What are our production bottlenecks and delay risks today?',
  'Summarize sales pipeline and pending e-sign contracts',
  'Which raw glass materials need urgent auto-reorder?',
  'Give me a finance cash, AR aging, and VAT summary',
];

export function AiCopilotDrawer({ isOpen, onClose, contextModule }: AiCopilotDrawerProps) {
  const navigate = useNavigate();
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<CopilotMessage[]>([
    {
      role: 'assistant',
      text: 'I am your Yasrah Operations Copilot (AI-016). Ask me about production bottlenecks, sales contracts, raw glass reorder alerts, or finance receivables.',
      suggestedActions: [
        { label: 'Open AI Intelligence Hub', route: '/ai-intelligence' },
        { label: 'Commercial Launch Center', route: '/commercial-readiness' },
      ],
    },
  ]);

  const askMutation = useMutation({
    mutationFn: (prompt: string) => aiApi.askAssistant({ prompt, contextModule }),
    onSuccess: (res) => {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: res.answer,
          highlights: res.highlights,
          suggestedActions: res.suggestedActions,
        },
      ]);
    },
    onError: () => {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: 'Could not reach AI Copilot service. Please retry in a moment.' },
      ]);
    },
  });

  if (!isOpen) return null;

  const submitPrompt = (text: string) => {
    const clean = text.trim();
    if (!clean || askMutation.isPending) return;
    setMessages((prev) => [...prev, { role: 'user', text: clean }]);
    setInput('');
    askMutation.mutate(clean);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" role="dialog" aria-modal="true" aria-label="AI Operations Copilot">
      <div className="w-full max-w-md h-full bg-[var(--color-bg-surface)] border-l border-[var(--color-border-subtle)] flex flex-col shadow-2xl">
        <div className="px-4 py-3.5 border-b border-[var(--color-border-subtle)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--color-brand-primary)]" />
            <div>
              <h2 className="text-sm font-bold text-[var(--color-text-primary)]">Yasrah AI Copilot</h2>
              <p className="text-[11px] text-[var(--color-text-muted)]">Live ERP Assistant (AI-016 &amp; AI-018)</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-primary)]"
            aria-label="Close AI Copilot"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {messages.map((msg, idx) => (
            <div
              key={idx}
              className={`rounded-xl p-3 text-xs space-y-2 ${
                msg.role === 'user'
                  ? 'ml-8 bg-[var(--color-brand-primary)] text-white'
                  : 'mr-4 bg-[var(--color-bg-primary)] border border-[var(--color-border-subtle)] text-[var(--color-text-primary)]'
              }`}
            >
              <p className="leading-relaxed">{msg.text}</p>
              {msg.highlights && msg.highlights.length > 0 && (
                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  {msg.highlights.map((h) => (
                    <div key={h.label} className="p-1.5 rounded bg-[var(--color-bg-surface)] border border-[var(--color-border-subtle)]">
                      <div className="text-[10px] text-[var(--color-text-muted)]">{h.label}</div>
                      <div className="font-mono font-bold text-xs">{h.value}</div>
                    </div>
                  ))}
                </div>
              )}
              {msg.suggestedActions && msg.suggestedActions.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {msg.suggestedActions.map((act) => (
                    <button
                      key={act.route}
                      type="button"
                      onClick={() => {
                        navigate(act.route);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[var(--color-bg-surface)] border border-[var(--color-border-subtle)] text-[11px] font-medium hover:border-[var(--color-brand-primary)]"
                    >
                      {act.label} <ArrowRight className="w-3 h-3" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
          {askMutation.isPending && (
            <div className="text-xs text-[var(--color-text-muted)] flex items-center gap-2 px-2">
              <Database className="w-3.5 h-3.5" /> Querying live ERP state...
            </div>
          )}
        </div>

        <div className="p-3 border-t border-[var(--color-border-subtle)] space-y-2.5 bg-[var(--color-bg-surface)]">
          <div className="flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((qp) => (
              <button
                key={qp}
                type="button"
                onClick={() => submitPrompt(qp)}
                className="text-[11px] px-2 py-1 rounded border border-[var(--color-border-subtle)] bg-[var(--color-bg-primary)] text-[var(--color-text-secondary)] hover:border-[var(--color-brand-primary)] text-left"
              >
                {qp}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitPrompt(input);
            }}
            className="flex items-center gap-2"
          >
            <input
              className="input flex-1 text-xs"
              placeholder="Ask anything across Production, Sales, CRM, Finance..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
            <button
              type="submit"
              disabled={!input.trim() || askMutation.isPending}
              className="btn-primary px-3 py-2"
              aria-label="Send message"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
