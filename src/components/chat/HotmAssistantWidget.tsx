'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { searchKnowledgeBase, AssistantAnswer } from '@/modules/knowledge/hotm-knowledge-base';
import {
  extractAutoActionLinks,
  resolveHotmMentionHref,
} from '@/modules/knowledge/assistant-links';
import {
  clearAssistantMemory,
  loadAssistantMemory,
  saveAssistantMemory,
  type PersistedChatMessage,
} from '@/components/chat/assistant-memory-store';

type ChatMessage = PersistedChatMessage;

function renderFormattedText(
  text: string,
  enableClickableLinks: boolean,
  onNavigate: () => void
): React.ReactNode {
  return text.split('\n').map((line, lineIdx) => {
    const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`|\/(?:dashboard|marketplace|hotplace|library|auth|p)(?:\/[\w[\]-]+)*)/g);
    return (
      <div key={lineIdx} className={line.trim() === '' ? 'h-2' : ''}>
        {parts.map((part, pIdx) => {
          if (!part) return null;

          if (part.startsWith('**') && part.endsWith('**')) {
            const inner = part.slice(2, -2);
            const href = enableClickableLinks ? resolveHotmMentionHref(inner) : null;
            if (href) {
              return (
                <Link
                  key={pIdx}
                  href={href}
                  onClick={onNavigate}
                  title={`Abrir ${href}`}
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 mx-0.5 rounded-md bg-orange-500/20 hover:bg-orange-600 text-orange-300 hover:text-white border border-orange-500/35 font-extrabold transition"
                >
                  <span>{inner}</span>
                  <span className="text-[10px] opacity-80">↗</span>
                </Link>
              );
            }
            return (
              <strong key={pIdx} className="font-extrabold text-white">
                {inner}
              </strong>
            );
          }

          if (part.startsWith('`') && part.endsWith('`')) {
            const inner = part.slice(1, -1);
            const href = enableClickableLinks ? resolveHotmMentionHref(inner) : null;
            if (href) {
              return (
                <Link
                  key={pIdx}
                  href={href}
                  onClick={onNavigate}
                  title={`Ir para ${href}`}
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 mx-0.5 rounded bg-slate-900/90 hover:bg-orange-600 text-amber-300 hover:text-white border border-amber-400/35 font-mono text-[11px] font-bold transition"
                >
                  <span>{inner}</span>
                  <span className="text-[10px]">↗</span>
                </Link>
              );
            }
            return (
              <code
                key={pIdx}
                className="px-1 py-0.5 rounded bg-slate-900/80 text-amber-300 font-mono text-[11px]"
              >
                {inner}
              </code>
            );
          }

          if (enableClickableLinks && part.startsWith('/')) {
            const href = resolveHotmMentionHref(part);
            if (href) {
              return (
                <Link
                  key={pIdx}
                  href={href}
                  onClick={onNavigate}
                  title={`Ir para ${href}`}
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 mx-0.5 rounded bg-slate-900/90 hover:bg-orange-600 text-amber-300 hover:text-white border border-amber-400/35 font-mono text-[11px] font-bold transition"
                >
                  <span>{part}</span>
                  <span className="text-[10px]">↗</span>
                </Link>
              );
            }
          }

          return <React.Fragment key={pIdx}>{part}</React.Fragment>;
        })}
      </div>
    );
  });
}

export function HotmAssistantWidget() {
  const pathname = usePathname() || '/';
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isTyping, setIsTyping] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [assistantMode, setAssistantMode] = useState<'HELP' | 'PREPARE' | 'EXECUTE'>('HELP');
  const [selectedAgent, setSelectedAgent] = useState<string>('AUTO');
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [memoryHydrated, setMemoryHydrated] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const buildWelcomeMessage = (): ChatMessage => {
    const welcome = searchKnowledgeBase('');
    return {
      id: `msg-welcome-${Date.now()}`,
      sender: 'assistant',
      text: welcome.content,
      mode: 'LOCAL_FALLBACK',
      actionLinks: welcome.actionLinks,
      suggestedFollowUps: welcome.suggestedFollowUps,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setIsOnline(navigator.onLine);
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  // Carregar memória persistente do navegador (ou inicializar com boas-vindas)
  useEffect(() => {
    const saved = loadAssistantMemory();
    if (saved && saved.messages.length > 0) {
      setMessages(saved.messages);
      setAssistantMode(saved.assistantMode);
      setSelectedAgent(saved.selectedAgent);
    } else {
      setMessages([buildWelcomeMessage()]);
    }
    setMemoryHydrated(true);
  }, []);

  // Persistir automaticamente a conversa e preferências em localStorage
  useEffect(() => {
    if (!memoryHydrated || messages.length === 0) return;
    saveAssistantMemory({
      messages,
      assistantMode,
      selectedAgent,
    });
  }, [messages, assistantMode, selectedAgent, memoryHydrated]);

  // Rolar para a última mensagem
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen, isTyping]);

  const handleSend = async (textToSend?: string) => {
    const query = (textToSend ?? input).trim();
    if (!query || isTyping) return;

    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text: query,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const nextHistory = [...messages, userMessage];
    setMessages(nextHistory);
    setInput('');
    setIsTyping(true);

    // Se estiver online, envia para o Assistente HOT-M com o modo selecionado (HELP / PREPARE / EXECUTE)
    if (isOnline) {
      try {
        const res = await fetch('/api/v1/assistant/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: query,
            mode: assistantMode,
            preferredAgentId: selectedAgent !== 'AUTO' ? selectedAgent : undefined,
            currentPath: pathname,
            history: nextHistory.slice(-8).map((m) => ({
              sender: m.sender,
              text: m.text.slice(0, 1450),
            })),
          }),
        });

        const data = await res.json().catch(() => ({}));

        if (res.ok) {
          const replyText = data.reply || searchKnowledgeBase(query).content;
          const serverLinks = Array.isArray(data.actionLinks) ? data.actionLinks : [];
          const assistantMessage: ChatMessage = {
            id: `assistant-${Date.now()}`,
            sender: 'assistant',
            text: replyText,
            mode:
              data.mode === 'PREPARE' || data.mode === 'EXECUTE_PREVIEW' || data.mode === 'GROQ_AI'
                ? data.mode
                : 'LOCAL_FALLBACK',
            routedAgentId: data.routedAgentId,
            confirmation: data.confirmation,
            actionLinks: extractAutoActionLinks(replyText, serverLinks),
            suggestedFollowUps: Array.isArray(data.suggestedFollowUps) ? data.suggestedFollowUps : [],
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          };
          setMessages((prev) => [...prev, assistantMessage]);
          setIsTyping(false);
          return;
        }

        // Em modos PREPARE / EXECUTE, nunca ocultar falhas de autorização ou validação
        if (assistantMode !== 'HELP') {
          setMessages((prev) => [
            ...prev,
            {
              id: `assistant-err-${Date.now()}`,
              sender: 'assistant',
              text: `⚠️ ${data.error || 'Não foi possível concluir a operação solicitada.'}`,
              mode: 'LOCAL_FALLBACK',
              actionLinks:
                res.status === 401
                  ? [{ label: '🔐 Fazer Login', href: '/auth/login' }]
                  : [{ label: '👑 Centro de Agentes', href: '/dashboard/agents' }],
              timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            },
          ]);
          setIsTyping(false);
          return;
        }
      } catch {
        if (assistantMode !== 'HELP') {
          setMessages((prev) => [
            ...prev,
            {
              id: `assistant-err-${Date.now()}`,
              sender: 'assistant',
              text: '⚠️ Erro de comunicação com o servidor. Nenhuma ação foi executada.',
              mode: 'LOCAL_FALLBACK',
              timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            },
          ]);
          setIsTyping(false);
          return;
        }
        // Fallback automático para a base local offline abaixo apenas no modo HELP
      }
    }

    // Fallback instantâneo e determinístico (100% operacional sem internet)
    const response: AssistantAnswer = searchKnowledgeBase(query);
    const assistantMessage: ChatMessage = {
      id: `assistant-${Date.now()}`,
      sender: 'assistant',
      text: response.content,
      mode: 'LOCAL_FALLBACK',
      actionLinks: response.actionLinks,
      suggestedFollowUps: response.suggestedFollowUps,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, assistantMessage]);
    setIsTyping(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void handleSend();
    }
  };

  const handleClearHistory = () => {
    clearAssistantMemory();
    setInput('');
    setConfirmingId(null);
    const fresh = [buildWelcomeMessage()];
    setMessages(fresh);
    saveAssistantMemory({
      messages: fresh,
      assistantMode,
      selectedAgent,
    });
  };

  return (
    <>
      {/* Botão Flutuante (Launcher) */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          style={{ bottom: 'calc(1.25rem + env(safe-area-inset-bottom, 0px))' }}
          className="fixed right-4 z-40 group flex items-center gap-2.5 bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 hover:to-amber-500 text-white px-4 py-3 rounded-full shadow-2xl hover:shadow-orange-600/30 transition duration-300 transform hover:scale-105 active:scale-95 print:hidden"
          title="Assistente HOT-M (IA Online com fallback offline)"
        >
          <span className="relative flex h-3 w-3">
            <span
              className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                isOnline ? 'bg-emerald-300' : 'bg-amber-200'
              }`}
            />
            <span
              className={`relative inline-flex rounded-full h-3 w-3 ${
                isOnline ? 'bg-emerald-400' : 'bg-white'
              }`}
            />
          </span>

          <span className="text-xl">💬</span>
          <span className="text-xs font-black tracking-wide pr-1 hidden sm:inline-block">
            Assistente HOT-M
          </span>
          <span
            className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase ${
              isOnline ? 'bg-emerald-400 text-emerald-950' : 'bg-white/20 text-white'
            }`}
          >
            {isOnline ? '✨ IA Online' : '⚡ Offline'}
          </span>
        </button>
      )}

      {/* Janela do Chat Drawer / Modal */}
      {isOpen && (
        <div
          style={{ bottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))' }}
          className="fixed right-3 left-3 sm:left-auto sm:right-4 z-50 w-auto sm:w-[430px] max-w-[calc(100vw-1.5rem)] h-[610px] max-h-[85vh] bg-slate-900 border border-slate-700/80 rounded-3xl shadow-2xl flex flex-col overflow-hidden text-white animate-fadeIn print:hidden"
        >
          {/* Header do Chat */}
          <div className="bg-gradient-to-r from-orange-600 via-orange-500 to-amber-600 p-4 flex items-center justify-between shrink-0 shadow-md">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/20 backdrop-blur-md flex items-center justify-center text-xl shadow-inner font-black text-white">
                {isOnline ? '✨' : '⚡'}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-extrabold text-sm text-white">Assistente HOT-M</h3>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                      isOnline
                        ? 'bg-emerald-400 text-emerald-950'
                        : 'bg-amber-200 text-amber-950'
                    }`}
                  >
                    {isOnline ? 'IA Online' : 'Modo Offline'}
                  </span>
                </div>
                <p className="text-[11px] text-orange-100 flex items-center gap-1">
                  <span>●</span>{' '}
                  {isOnline
                    ? 'AI Core Gateway · Memória persistente'
                    : 'Base local offline · Memória ativa'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 text-white">
              <button
                type="button"
                onClick={handleClearHistory}
                className="px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-red-600/90 flex items-center gap-1 text-[11px] font-bold transition"
                title="Apagar conversa e limpar memória"
                aria-label="Apagar conversa"
              >
                <span>🗑️</span>
                <span>Apagar</span>
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="w-8 h-8 rounded-lg hover:bg-white/20 flex items-center justify-center text-sm font-bold transition"
                title="Fechar"
                aria-label="Fechar assistente"
              >
                ✕
              </button>
            </div>
          </div>

          {/* Seletor de 3 Modos Oficiais (Ajuda / Preparar / Executar) + Especialista */}
          <div className="bg-slate-950 border-b border-slate-800 px-3 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0 text-[11px]">
            <div className="inline-flex rounded-lg bg-slate-900 border border-slate-800 p-0.5">
              {(
                [
                  { id: 'HELP', label: '💬 Ajuda' },
                  { id: 'PREPARE', label: '📝 Preparar' },
                  { id: 'EXECUTE', label: '⚡ Executar' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setAssistantMode(m.id)}
                  className={`px-2 py-1 rounded-md font-bold transition ${
                    assistantMode === m.id
                      ? 'bg-orange-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {assistantMode !== 'HELP' && (
              <select
                value={selectedAgent}
                onChange={(e) => setSelectedAgent(e.target.value)}
                aria-label="Selecionar especialista"
                className="bg-slate-900 border border-slate-700 text-slate-200 rounded-lg px-2 py-1 text-[11px] font-semibold"
              >
                <option value="AUTO">👑 Auto (Super Agent CEO)</option>
                <option value="SUPER_CEO_AGENT">👑 Super Agente CEO</option>
                <option value="COPYWRITER_OFFER_AGENT">✍️ Copywriter &amp; Ofertas</option>
                <option value="MARKET_RADAR_AGENT">🔎 Radar de Nichos</option>
                <option value="RETENTION_LTV_AGENT">🛡️ Retenção &amp; LTV</option>
                <option value="CLOSER_AGENT">💼 Closer 24/7</option>
                <option value="RECOVERY_AGENT">🔥 Recuperador Multicaixa</option>
                <option value="AFFILIATE_SCOUT_AGENT">🤝 Caçador de Afiliados</option>
                <option value="TRAFFIC_ADS_AGENT">🎯 Tráfego &amp; Pixels</option>
                <option value="CFO_PRICING_AGENT">💰 CFO Precificação</option>
                <option value="GROWTH_AGENT">📈 Growth &amp; Analytics</option>
                <option value="TUTOR_AGENT">🎓 Tutor LMS</option>
              </select>
            )}
          </div>

          {/* Quick Categories Bar (HOT-M 2026) */}
          <div className="bg-slate-950/80 border-b border-slate-800 p-2 overflow-x-auto flex items-center gap-1.5 scrollbar-none shrink-0 text-[11px]">
            <button
              onClick={() => void handleSend('Como usar o Whiteboard Studio 2.0 com Voz Neural HD e MP4?')}
              className="px-2.5 py-1 rounded-full bg-slate-800 hover:bg-orange-600/30 hover:text-orange-400 border border-slate-700 whitespace-nowrap transition"
            >
              ✏️ Whiteboard 2.0 &amp; Voz HD
            </button>
            <button
              onClick={() => void handleSend('Como criar um eBook no Estúdio Editorial ou a partir do YouTube?')}
              className="px-2.5 py-1 rounded-full bg-slate-800 hover:bg-orange-600/30 hover:text-orange-400 border border-slate-700 whitespace-nowrap transition"
            >
              📘 eBooks &amp; YouTube
            </button>
            <button
              onClick={() => void handleSend('Como usar o Super Agente CEO e os 11 especialistas?')}
              className="px-2.5 py-1 rounded-full bg-slate-800 hover:bg-orange-600/30 hover:text-orange-400 border border-slate-700 whitespace-nowrap transition"
            >
              🤖 12 Agentes IA
            </button>
            <button
              onClick={() => void handleSend('Como cadastrar um SaaS, Site ou Assinatura na HOT-M?')}
              className="px-2.5 py-1 rounded-full bg-slate-800 hover:bg-orange-600/30 hover:text-orange-400 border border-slate-700 whitespace-nowrap transition"
            >
              🚀 SaaS, Sites &amp; Ranking
            </button>
            <button
              onClick={() => void handleSend('Quais meios de pagamento o HOT-M aceita?')}
              className="px-2.5 py-1 rounded-full bg-slate-800 hover:bg-orange-600/30 hover:text-orange-400 border border-slate-700 whitespace-nowrap transition"
            >
              💳 Express / PayPay / PayPal
            </button>
            <button
              onClick={() => void handleSend('Como solicitar saque para minha conta bancária?')}
              className="px-2.5 py-1 rounded-full bg-slate-800 hover:bg-orange-600/30 hover:text-orange-400 border border-slate-700 whitespace-nowrap transition"
            >
              💰 Saques &amp; Carteira
            </button>
          </div>

          {/* Área de Mensagens (Scrollable) */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs leading-relaxed">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl p-3.5 space-y-2.5 shadow-sm ${
                    msg.sender === 'user'
                      ? 'bg-orange-600 text-white rounded-br-xs'
                      : 'bg-slate-800/90 text-slate-100 border border-slate-700/60 rounded-bl-xs'
                  }`}
                >
                  {/* Texto da Mensagem com módulos, botões e rotas clicáveis */}
                  <div className="space-y-1">
                    {renderFormattedText(msg.text, msg.sender === 'assistant', () => setIsOpen(false))}
                  </div>

                  {/* Cartão de Confirmação Humana (MODO EXECUTAR) */}
                  {msg.confirmation && (
                    <div className="mt-2 p-2.5 rounded-xl bg-slate-950/90 border border-orange-500/40 space-y-2">
                      <div className="flex items-center justify-between text-[10px] font-black uppercase text-orange-400">
                        <span>⚡ {msg.confirmation.actionType}</span>
                        <span>{msg.confirmation.status}</span>
                      </div>
                      <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-slate-300">
                        {msg.confirmation.effects.map((ef, idx) => (
                          <li key={idx}>{ef}</li>
                        ))}
                      </ul>
                      {msg.confirmation.status === 'PENDING' && (
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            disabled={confirmingId === msg.confirmation.confirmationId}
                            onClick={async () => {
                              const cid = msg.confirmation!.confirmationId;
                              setConfirmingId(cid);
                              try {
                                const res = await fetch('/api/v1/assistant/confirm', {
                                  method: 'POST',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({ confirmationId: cid, decision: 'CONFIRM' }),
                                });
                                const data = await res.json().catch(() => ({}));
                                setMessages((prev) =>
                                  prev.map((m) =>
                                    m.id === msg.id && m.confirmation
                                      ? {
                                          ...m,
                                          confirmation: {
                                            ...m.confirmation,
                                            status: data.status || (res.ok ? 'EXECUTED' : 'FAILED'),
                                            result: data.result,
                                            error: data.error,
                                          },
                                        }
                                      : m
                                  )
                                );
                              } finally {
                                setConfirmingId(null);
                              }
                            }}
                            className="flex-1 py-1.5 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black transition disabled:opacity-50"
                          >
                            {confirmingId === msg.confirmation.confirmationId
                              ? 'A executar...'
                              : '✅ Confirmar Execução'}
                          </button>
                          <button
                            type="button"
                            disabled={confirmingId === msg.confirmation.confirmationId}
                            onClick={async () => {
                              const cid = msg.confirmation!.confirmationId;
                              setConfirmingId(cid);
                              try {
                                await fetch('/api/v1/assistant/confirm', {
                                  method: 'POST',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({ confirmationId: cid, decision: 'REJECT' }),
                                });
                                setMessages((prev) =>
                                  prev.map((m) =>
                                    m.id === msg.id && m.confirmation
                                      ? { ...m, confirmation: { ...m.confirmation, status: 'REJECTED' } }
                                      : m
                                  )
                                );
                              } finally {
                                setConfirmingId(null);
                              }
                            }}
                            className="py-1.5 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-bold transition disabled:opacity-50"
                          >
                            ✕ Cancelar
                          </button>
                        </div>
                      )}
                      {msg.confirmation.status === 'EXECUTED' && (
                        <p className="text-[11px] font-bold text-emerald-400">
                          ✅ Executado com sucesso e registado em auditoria.
                        </p>
                      )}
                      {msg.confirmation.status === 'FAILED' && (
                        <p className="text-[11px] font-bold text-rose-400">
                          ⚠️ Falha real: {msg.confirmation.error || 'Erro na execução.'}
                        </p>
                      )}
                      {msg.confirmation.status === 'REJECTED' && (
                        <p className="text-[11px] text-slate-400">Cancelado pelo utilizador.</p>
                      )}
                    </div>
                  )}

                  {/* Links de Ação Rápidos */}
                  {msg.actionLinks && msg.actionLinks.length > 0 && (
                    <div className="pt-2 border-t border-slate-700/60 flex flex-wrap gap-1.5">
                      {msg.actionLinks.map((link, idx) => (
                        <Link
                          key={idx}
                          href={link.href}
                          onClick={() => setIsOpen(false)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-orange-600/20 hover:bg-orange-600 text-orange-400 hover:text-white border border-orange-500/30 text-[11px] font-bold transition"
                        >
                          <span>{link.label}</span>
                          <span>&rarr;</span>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>

                {/* Perguntas Sugeridas (Follow-up chips) */}
                {msg.sender === 'assistant' &&
                  msg.suggestedFollowUps &&
                  msg.suggestedFollowUps.length > 0 && (
                    <div className="mt-2 space-y-1 max-w-[95%]">
                      <span className="text-[10px] text-slate-500 font-semibold uppercase">
                        Sugestões:
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {msg.suggestedFollowUps.map((suggestion, sIdx) => (
                          <button
                            key={sIdx}
                            onClick={() => void handleSend(suggestion)}
                            className="text-left px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700/80 text-[11px] transition"
                          >
                            💬 {suggestion}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                <span className="text-[9px] text-slate-500 mt-1 px-1 flex items-center gap-1.5">
                  <span>{msg.timestamp}</span>
                  {msg.sender === 'assistant' && msg.mode && (
                    <span className="text-slate-600">
                      &bull; {msg.mode === 'GROQ_AI' ? '✨ Groq IA' : '⚡ Base HOT-M'}
                    </span>
                  )}
                </span>
              </div>
            ))}

            {isTyping && (
              <div className="flex items-center gap-1.5 p-3 rounded-2xl bg-slate-800/60 border border-slate-700/60 max-w-[145px]">
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-bounce" />
                <div className="w-1.5 h-1.5 rounded-full bg-orange-400 animate-bounce [animation-delay:0.2s]" />
                <div className="w-1.5 h-1.5 rounded-full bg-amber-300 animate-bounce [animation-delay:0.4s]" />
                <span className="text-[10px] text-slate-400 font-medium ml-1">Pensando...</span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Campo de Entrada de Mensagem */}
          <div className="p-3 bg-slate-950 border-t border-slate-800 shrink-0">
            <div className="relative flex items-center">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Pergunte sobre Super Agente CEO, Vídeo 8s, 1ª Página, Planos PRO, Saque Express..."
                className="w-full pl-3.5 pr-12 py-3 rounded-xl bg-slate-900 border border-slate-700 text-white placeholder-slate-500 text-xs focus:outline-none focus:ring-2 focus:ring-orange-500 shadow-inner"
              />
              <button
                onClick={() => void handleSend()}
                disabled={!input.trim() || isTyping}
                className="absolute right-2 p-2 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-40 text-white transition disabled:cursor-not-allowed"
                title="Enviar"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2.5"
                    d="M14 5l7 7m0 0l-7 7m7-7H3"
                  />
                </svg>
              </button>
            </div>
            <p className="text-[9px] text-slate-500 text-center mt-1.5">
              ✨ Assistente Híbrido HOT-M • IA Online (Groq) + Fallback Offline Instantâneo
            </p>
          </div>
        </div>
      )}
    </>
  );
}

export default HotmAssistantWidget;
