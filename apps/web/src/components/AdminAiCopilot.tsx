import React, { useState, useRef, useEffect } from 'react';
import { Sparkles, Send, Bot, Calculator, ArrowRight, Download } from 'lucide-react';
import { apiRequest, getToken } from '../lib/api';
import { useApp } from '../context/AppContext';

export interface AdminAiHighlight {
  label: string;
  value: string;
  tone?: 'neutral' | 'positive' | 'warning' | 'danger';
}

export interface AdminAiTable {
  title: string;
  columns: string[];
  rows: string[][];
}

export interface AdminAiAction {
  label: string;
  targetTab: string;
}

interface AdminAiReply {
  question: string;
  topic: string;
  engine: string;
  answer: string;
  highlights: AdminAiHighlight[];
  table?: AdminAiTable;
  suggestedActions: AdminAiAction[];
  generatedAt: string;
}

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  reply?: AdminAiReply;
}

const QUICK_PROMPTS_VI = [
  'Báo cáo nhanh tình hình công việc hôm nay?',
  'Tổng hợp kế toán, 5 dòng doanh thu & đối soát phải trả đối tác?',
  'Có bao nhiêu đánh giá gian lận AI & khiếu nại cần xử lý?',
  'Top doanh nghiệp xếp hạng cao nhất & tình hình đặt lịch?',
  'Hiệu suất quảng cáo CPC & doanh thu Ads hiện tại?',
  'Danh sách nhân sự công ty 4 cấp & tình trạng hệ thống / sao lưu DB?',
];

const QUICK_PROMPTS_EN = [
  'Give me a live executive work briefing for today',
  'Full accounting P&L report, 5-stream revenue & merchant payables',
  'How many AI-flagged reviews and open disputes need action?',
  'Top performing merchants and current booking volume',
  'Sponsored CPC Ads performance and CTR report',
  '4-tier company staff roster and Go-Live / DB backup status',
];

export const AdminAiCopilot: React.FC<{
  onNavigateTab: (tab: string) => void;
  canFinance: boolean;
  initialQuestion?: string;
  onConsumedInitial?: () => void;
}> = ({ onNavigateTab, canFinance, initialQuestion, onConsumedInitial }) => {
  const { selectedLang, notify } = useApp();
  const isVi = selectedLang === 'vi';
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [turns, setTurns] = useState<ChatTurn[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: isVi
        ? 'Xin chào! Tôi là Trợ lý AI Tổng hợp & Kế toán của ORBIS — kết nối trực tiếp cơ sở dữ liệu sống của công ty. Chị có thể hỏi bất kỳ thông tin công việc nào: báo cáo doanh thu, đối soát kế toán 8% / 92%, công nợ từng đối tác, đơn hoàn tiền, gian lận AI, tranh chấp, nhân sự 4 cấp hay tình trạng hệ thống.'
        : 'Hello! I am the ORBIS AI Chief-of-Staff & Accountant — connected live to your database. Ask anything about daily operations, 5-stream revenue, 8%/92% accounting settlements, merchant payables, refunds, AI fraud queue, disputes, 4-tier staff, or system health.',
    },
  ]);
  const bottomRef = useRef<HTMLDivElement>(null);

  const askQuestion = async (raw: string) => {
    const q = raw.trim();
    if (!q || loading) return;
    setInput('');
    const userTurn: ChatTurn = { id: `u_${Date.now()}`, role: 'user', text: q };
    setTurns((prev) => [...prev, userTurn]);
    setLoading(true);
    try {
      const res = await apiRequest<AdminAiReply>('/admin/ai/assistant', {
        method: 'POST',
        body: JSON.stringify({ question: q, lang: selectedLang }),
      });
      setTurns((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: res.answer,
          reply: res,
        },
      ]);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'AI Assistant error', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialQuestion && initialQuestion.trim()) {
      askQuestion(initialQuestion);
      onConsumedInitial?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuestion]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [turns, loading]);

  const handleDownloadCsv = async () => {
    try {
      const token = getToken();
      const res = await fetch('/api/admin/accounting/export.csv', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Could not export CSV');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `orbis-accounting-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      notify(isVi ? 'Đã xuất sổ kế toán Excel (CSV)!' : 'Accounting CSV ledger exported!', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Export failed', 'error');
    }
  };

  const quickPrompts = isVi ? QUICK_PROMPTS_VI : QUICK_PROMPTS_EN;

  return (
    <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-stone-200/90 dark:border-zinc-800 overflow-hidden flex flex-col">
      {/* Copilot Header */}
      <div className="px-5 py-4 bg-stone-950 text-white flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-amber-400/15 border border-amber-400/30 text-amber-300 flex items-center justify-center">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <div className="font-display font-bold text-sm flex items-center gap-2">
              <span>{isVi ? 'Trợ lý AI Tổng hợp & Kế toán ORBIS' : 'ORBIS AI Chief-of-Staff & Accountant'}</span>
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">LIVE SQL</span>
            </div>
            <div className="text-[11px] text-stone-400">
              {isVi
                ? 'Hỏi đáp tức thì số liệu doanh thu, công nợ đối tác, hoàn tiền, gian lận AI, nhân sự & vận hành'
                : 'Real-time answers grounded in live SQL accounting, operations, fraud, staff & system data'}
            </div>
          </div>
        </div>
        {canFinance && (
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-amber-300" />
            <span>{isVi ? 'Xuất Sổ Kế Toán (CSV)' : 'Export Accounting CSV'}</span>
          </button>
        )}
      </div>

      {/* Quick Prompt Chips */}
      <div className="px-5 py-3 bg-stone-50/80 dark:bg-zinc-950/60 border-b border-stone-200/80 dark:border-zinc-800 flex flex-wrap gap-1.5">
        {quickPrompts.map((prompt) => (
          <button
            type="button"
            key={prompt}
            disabled={loading}
            onClick={() => askQuestion(prompt)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 hover:border-stone-900 dark:hover:border-white text-[11px] font-medium text-stone-700 dark:text-stone-200 transition cursor-pointer"
          >
            <Calculator className="w-3 h-3 text-amber-500 shrink-0" />
            <span>{prompt}</span>
          </button>
        ))}
      </div>

      {/* Live Conversation Stream */}
      <div className="p-5 space-y-4 max-h-[540px] overflow-y-auto">
        {turns.map((turn) => (
          <div key={turn.id} className={`flex ${turn.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[92%] rounded-2xl p-4 text-xs sm:text-[13px] space-y-3 ${
                turn.role === 'user'
                  ? 'bg-stone-900 dark:bg-white text-white dark:text-stone-950 font-medium'
                  : 'bg-stone-50 dark:bg-zinc-800/70 border border-stone-200/80 dark:border-zinc-700/80 text-stone-800 dark:text-stone-100 w-full'
              }`}
            >
              <div className="whitespace-pre-line leading-relaxed">{turn.text}</div>

              {turn.reply?.highlights && turn.reply.highlights.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                  {turn.reply.highlights.map((h) => (
                    <div
                      key={h.label}
                      className="p-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200/80 dark:border-zinc-700"
                    >
                      <div className="text-[10px] font-semibold text-stone-500">{h.label}</div>
                      <div
                        className={`text-sm font-display font-extrabold mt-0.5 tabular-nums ${
                          h.tone === 'positive'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : h.tone === 'danger'
                            ? 'text-rose-600 dark:text-rose-400'
                            : h.tone === 'warning'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-stone-900 dark:text-white'
                        }`}
                      >
                        {h.value}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {turn.reply?.table && turn.reply.table.rows.length > 0 && (
                <div className="rounded-xl bg-white dark:bg-zinc-900 border border-stone-200/80 dark:border-zinc-700 overflow-hidden">
                  <div className="px-3 py-2 bg-stone-100/70 dark:bg-zinc-800 text-[11px] font-bold text-stone-700 dark:text-stone-200">
                    {turn.reply.table.title}
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-[11px] text-start tabular-nums">
                      <thead>
                        <tr className="border-b border-stone-200/80 dark:border-zinc-700 text-stone-500">
                          {turn.reply.table.columns.map((col) => (
                            <th key={col} className="py-2 px-3 font-semibold text-start whitespace-nowrap">
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100 dark:divide-zinc-800">
                        {turn.reply.table.rows.map((row, idx) => (
                          <tr key={idx}>
                            {row.map((cell, ci) => (
                              <td key={ci} className="py-1.5 px-3 whitespace-nowrap">
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {turn.reply?.suggestedActions && turn.reply.suggestedActions.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {turn.reply.suggestedActions.map((act) => (
                    <button
                      type="button"
                      key={act.label}
                      onClick={() => onNavigateTab(act.targetTab)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-stone-900 dark:bg-white text-white dark:text-stone-950 text-[11px] font-bold cursor-pointer hover:opacity-90"
                    >
                      <span>{act.label}</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex items-center gap-2 text-xs text-stone-500">
            <Sparkles className="w-4 h-4 text-amber-500 animate-spin" />
            <span>{isVi ? 'Đang truy vấn dữ liệu sống & tổng hợp báo cáo...' : 'Querying live ledger & operations database...'}</span>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          askQuestion(input);
        }}
        className="p-3.5 border-t border-stone-200/80 dark:border-zinc-800 bg-stone-50/50 dark:bg-zinc-950/40 flex gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            isVi
              ? 'Hỏi bất cứ gì về doanh thu, công nợ kế toán, hoàn tiền, gian lận, nhân sự, lịch đặt...'
              : 'Ask anything about revenue, accounting payables, refunds, fraud, staff, bookings...'
          }
          className="flex-1 px-4 py-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-stone-900 dark:focus:ring-white"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 dark:bg-white dark:text-stone-950 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" />
          <span>{isVi ? 'Hỏi AI' : 'Ask AI'}</span>
        </button>
      </form>
    </div>
  );
};
