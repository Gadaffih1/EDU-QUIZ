import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  Link2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Plus,
  QrCode,
  Send,
  ShieldCheck,
  StopCircle,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AnonymousQaPublicState,
  AnonymousQaSession,
  AnonymousQuestionType,
  AnonymousResponseItem,
  UserProfile,
} from '../types/eduquizz.ts';
import { KENYAN_CBC_GRADES, KENYAN_LEARNING_AREAS } from '../data/sampleData.ts';
import {
  createAnonymousQaSession,
  deleteAnonymousQaResponse,
  getHostedAnonymousQaSession,
  listHostedAnonymousQaSessions,
  lookupAnonymousQaByCode,
  submitAnonymousQaResponse,
  updateHostedAnonymousQaSession,
  type HostedAnonymousQaBundle,
} from '../lib/firestoreService.ts';
import { Button, Card, EduQuizzMark, NoticeBanner } from '../components/ui/DesignSystem.tsx';

function formatCodeDisplay(code: string): string {
  const clean = code.replace(/\D/g, '').slice(0, 6);
  if (clean.length === 6) {
    return `${clean.slice(0, 3)} ${clean.slice(3)}`;
  }
  return clean;
}

function getOrCreateEphemeralNonce(): string {
  const bytes = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

function getWsUrl(): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws/anon`;
}

function PollBreakdown({
  options,
  responses,
}: {
  options: string[];
  responses: AnonymousResponseItem[];
}) {
  const total = responses.length;
  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const opt of options) map.set(opt, 0);
    for (const r of responses) {
      map.set(r.content, (map.get(r.content) || 0) + 1);
    }
    return map;
  }, [options, responses]);

  return (
    <div className="space-y-3.5">
      {options.map((option) => {
        const count = counts.get(option) || 0;
        const pct = total > 0 ? Math.round((count / total) * 100) : 0;
        return (
          <div
            key={option}
            className="p-4 rounded-2xl bg-[#FAF9FC] dark:bg-[#110D1D] border border-[#E7E0F5] dark:border-[#2C2447] space-y-2"
          >
            <div className="flex items-baseline justify-between gap-4">
              <p className="text-base font-semibold text-[#171226] dark:text-white leading-snug">
                {option}
              </p>
              <span className="text-sm font-mono font-bold tabular-nums text-[#5B21B6] dark:text-[#DDD6FE] shrink-0">
                {count} ({pct}%)
              </span>
            </div>
            <div className="h-3 rounded-full bg-[#EAE3F8] dark:bg-[#231B3B] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#6D28D9] dark:bg-[#A855F7] transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function AnonymousResponseWall({
  questionType,
  options,
  responses,
  canModerate,
  onDeleteResponse,
  projectorMode = false,
}: {
  questionType: AnonymousQuestionType;
  options: string[];
  responses: AnonymousResponseItem[];
  canModerate?: boolean;
  onDeleteResponse?: (id: string) => void;
  projectorMode?: boolean;
}) {
  if (questionType === 'choice') {
    return <PollBreakdown options={options} responses={responses} />;
  }

  if (responses.length === 0) {
    return (
      <div className="py-12 px-6 text-center rounded-2xl border border-dashed border-[#D8CFF0] dark:border-[#342B54] bg-[#FAF9FC]/70 dark:bg-[#110D1D]/60">
        <p className="text-base font-semibold text-[#171226] dark:text-white">
          Waiting for anonymous responses
        </p>
        <p className="mt-1.5 text-sm text-[#5C5375] dark:text-[#A99FC4] max-w-md mx-auto">
          Responses appear here in real time as participants submit them. No names are requested or shown.
        </p>
      </div>
    );
  }

  return (
    <div
      className={`grid grid-cols-1 ${
        projectorMode ? 'md:grid-cols-2 xl:grid-cols-3 gap-5' : 'sm:grid-cols-2 gap-3.5'
      }`}
    >
      {responses.map((item) => (
        <article
          key={item.id}
          className="group relative p-5 rounded-2xl bg-[#FAF9FC] dark:bg-[#110D1D] border border-[#E5DDF5] dark:border-[#2E254B] transition-transform duration-150"
        >
          <p
            className={`${
              projectorMode ? 'text-lg sm:text-xl leading-relaxed' : 'text-base leading-relaxed'
            } text-[#171226] dark:text-[#F5F3FA] whitespace-pre-wrap break-words pr-7`}
          >
            {item.content}
          </p>
          {canModerate && onDeleteResponse && (
            <button
              type="button"
              onClick={() => onDeleteResponse(item.id)}
              title="Remove response"
              aria-label="Remove response"
              className="absolute top-3 right-3 min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-xl text-[#7A7194] hover:text-[#DC2626] hover:bg-[#FEF2F2] dark:hover:bg-[#450A0A]/40 opacity-75 group-hover:opacity-100 focus-visible:opacity-100 transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </article>
      ))}
    </div>
  );
}

export function AnonymousQaView({
  user,
  initialCode = '',
  standalone = false,
  onExitStandalone,
}: {
  user: UserProfile | null;
  initialCode?: string;
  standalone?: boolean;
  onExitStandalone?: () => void;
}) {
  const canHost =
    user !== null && (user.role === 'teacher' || user.role === 'admin' || user.role === 'reviewer');

  // Mode: 'hub' (compose / join), 'host' (live board), 'participant' (zero-name responder)
  const [mode, setMode] = useState<'hub' | 'host' | 'participant'>(() =>
    initialCode ? 'participant' : 'hub'
  );

  // Shared UI feedback
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [copiedField, setCopiedField] = useState<string>('');

  // Teacher composer state
  const [questionPrompt, setQuestionPrompt] = useState('');
  const [questionType, setQuestionType] = useState<AnonymousQuestionType>('open');
  const [choiceOptions, setChoiceOptions] = useState<string[]>(['', '']);
  const [grade, setGrade] = useState(user?.gradeFocus || '');
  const [learningArea, setLearningArea] = useState('');
  const [allowMultipleResponses, setAllowMultipleResponses] = useState(false);
  const [shareResponsesWithParticipants, setShareResponsesWithParticipants] = useState(false);
  const [launching, setLaunching] = useState(false);

  // Recent hosted sessions
  const [recentSessions, setRecentSessions] = useState<
    Array<AnonymousQaSession & { responseCount: number; connectedCount: number }>
  >([]);
  const [loadingRecent, setLoadingRecent] = useState(false);

  // Active host session bundle
  const [hostedBundle, setHostedBundle] = useState<HostedAnonymousQaBundle | null>(null);
  const [liveState, setLiveState] = useState<AnonymousQaPublicState | null>(null);
  const [projectorMode, setProjectorMode] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [showNextQuestionForm, setShowNextQuestionForm] = useState(false);
  const [nextPrompt, setNextPrompt] = useState('');
  const [nextType, setNextType] = useState<AnonymousQuestionType>('open');
  const [nextOptions, setNextOptions] = useState<string[]>(['', '']);
  const [updatingHost, setUpdatingHost] = useState(false);

  // Participant join & response state (STRICTLY NO NAME FIELD)
  const [joinCodeInput, setJoinCodeInput] = useState(initialCode.replace(/\D/g, '').slice(0, 6));
  const [joining, setJoining] = useState(false);
  const [responseText, setResponseText] = useState('');
  const [selectedChoice, setSelectedChoice] = useState('');
  const [submittingResponse, setSubmittingResponse] = useState(false);
  const [submittedQuestionIndex, setSubmittedQuestionIndex] = useState<number | null>(null);
  const [wsConnected, setWsConnected] = useState(false);

  const clientNonceRef = useRef<string>(getOrCreateEphemeralNonce());
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const copyText = (value: string, field: string) => {
    void navigator.clipboard?.writeText(value);
    setCopiedField(field);
    setTimeout(() => setCopiedField(''), 1800);
  };

  const loadRecentSessions = useCallback(async () => {
    if (!canHost) return;
    setLoadingRecent(true);
    try {
      const list = await listHostedAnonymousQaSessions();
      setRecentSessions(list);
    } catch {
      // Quiet fallback
    } finally {
      setLoadingRecent(false);
    }
  }, [canHost]);

  useEffect(() => {
    if (canHost && mode === 'hub') {
      void loadRecentSessions();
    }
  }, [canHost, mode, loadRecentSessions]);

  // Apply incoming WebSocket events idempotently
  const handleWsMessage = useCallback((raw: string) => {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }

    const eventType = String(msg.type || '');

    if (eventType === 'anon:state' || eventType === 'anon:question_updated') {
      const incoming = msg.state as AnonymousQaPublicState | undefined;
      if (!incoming) return;
      setLiveState((prev) => {
        if (prev && prev.questionIndex !== incoming.questionIndex) {
          // Teacher launched a fresh question — reset participant response input
          setResponseText('');
          setSelectedChoice('');
          setSubmittedQuestionIndex(null);
        }
        return incoming;
      });
      return;
    }

    if (eventType === 'anon:response_created') {
      const incomingResp = msg.response as AnonymousResponseItem | undefined;
      const incomingCount = Number(msg.responseCount);
      if (!incomingResp) return;
      setLiveState((prev) => {
        if (!prev || prev.sessionId !== incomingResp.sessionId) return prev;
        if (incomingResp.questionIndex !== prev.questionIndex) return prev;
        // Idempotent duplicate guard
        if (prev.responses.some((r) => r.id === incomingResp.id)) {
          return {
            ...prev,
            responseCount: Number.isFinite(incomingCount) ? incomingCount : prev.responseCount,
          };
        }
        return {
          ...prev,
          responses: [incomingResp, ...prev.responses],
          responseCount: Number.isFinite(incomingCount) ? incomingCount : prev.responses.length + 1,
        };
      });
      return;
    }

    if (eventType === 'anon:response_count') {
      const incomingCount = Number(msg.responseCount);
      setLiveState((prev) =>
        prev && Number.isFinite(incomingCount) ? { ...prev, responseCount: incomingCount } : prev
      );
      return;
    }

    if (eventType === 'anon:response_removed') {
      const removedId = String(msg.responseId || '');
      const incomingCount = Number(msg.responseCount);
      setLiveState((prev) => {
        if (!prev) return prev;
        const filtered = prev.responses.filter((r) => r.id !== removedId);
        return {
          ...prev,
          responses: filtered,
          responseCount: Number.isFinite(incomingCount) ? incomingCount : filtered.length,
        };
      });
      return;
    }

    if (eventType === 'anon:presence') {
      const count = Number(msg.connectedCount);
      setLiveState((prev) =>
        prev && Number.isFinite(count) ? { ...prev, connectedCount: count } : prev
      );
    }
  }, []);

  // Real WebSocket lifecycle with auto-reconnect
  useEffect(() => {
    const isHostActive = mode === 'host' && hostedBundle !== null;
    const isParticipantActive = mode === 'participant' && liveState !== null;

    if (!isHostActive && !isParticipantActive) {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      setWsConnected(false);
      return;
    }

    let cancelled = false;
    let attempt = 0;

    const connect = () => {
      if (cancelled) return;
      const ws = new WebSocket(getWsUrl());
      wsRef.current = ws;

      ws.onopen = () => {
        if (cancelled) return;
        attempt = 0;
        setWsConnected(true);
        if (isHostActive && hostedBundle) {
          ws.send(
            JSON.stringify({
              type: 'anon:host_attach',
              sessionId: hostedBundle.session.id,
              hostToken: hostedBundle.hostToken,
            })
          );
        } else if (isParticipantActive && liveState) {
          ws.send(
            JSON.stringify({
              type: 'anon:join',
              code: liveState.code,
            })
          );
        }
      };

      ws.onmessage = (event) => {
        if (typeof event.data === 'string') {
          handleWsMessage(event.data);
        }
      };

      ws.onclose = () => {
        if (cancelled) return;
        setWsConnected(false);
        const delay = Math.min(8000, 900 * Math.pow(1.6, attempt));
        attempt += 1;
        reconnectTimerRef.current = setTimeout(connect, delay);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [mode, hostedBundle?.session.id, hostedBundle?.hostToken, liveState?.code, handleWsMessage]);

  const handleJoinByCode = useCallback(async (rawCode: string) => {
    const clean = rawCode.replace(/\D/g, '').slice(0, 6);
    if (clean.length < 4) {
      setError('Enter the 6-digit code displayed by your teacher.');
      return;
    }
    setJoining(true);
    setError('');
    setNotice('');
    try {
      const state = await lookupAnonymousQaByCode(clean);
      setLiveState(state);
      setJoinCodeInput(clean);
      setResponseText('');
      setSelectedChoice('');
      setSubmittedQuestionIndex(null);
      setMode('participant');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No anonymous question found for that code.');
    } finally {
      setJoining(false);
    }
  }, []);

  // Auto-join when opened with ?anonCode=123456
  useEffect(() => {
    if (initialCode) {
      void handleJoinByCode(initialCode);
    }
  }, [initialCode, handleJoinByCode]);

  const handleLaunchSession = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedPrompt = questionPrompt.trim();
    if (trimmedPrompt.length < 3) {
      setError('Write a question prompt before launching.');
      return;
    }
    const cleanOptions = choiceOptions.map((o) => o.trim()).filter(Boolean);
    if (questionType === 'choice' && cleanOptions.length < 2) {
      setError('Add at least 2 answer choices for an anonymous poll.');
      return;
    }

    setLaunching(true);
    setError('');
    setNotice('');
    try {
      const bundle = await createAnonymousQaSession({
        questionPrompt: trimmedPrompt,
        questionType,
        options: questionType === 'choice' ? cleanOptions : [],
        grade: grade || undefined,
        learningArea: learningArea || undefined,
        allowMultipleResponses,
        shareResponsesWithParticipants,
      });
      setHostedBundle(bundle);
      setLiveState(bundle.state);
      setMode('host');
      setShowNextQuestionForm(false);
      setNotice('Question launched. Share the displayed code — participants join and respond without entering names.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to launch anonymous question.');
    } finally {
      setLaunching(false);
    }
  };

  const handleResumeHosted = async (sessionId: string) => {
    setError('');
    setNotice('');
    try {
      const bundle = await getHostedAnonymousQaSession(sessionId);
      setHostedBundle(bundle);
      setLiveState(bundle.state);
      setMode('host');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reopen session.');
    }
  };

  const handleToggleHostSetting = async (
    patch: Parameters<typeof updateHostedAnonymousQaSession>[1]
  ) => {
    if (!hostedBundle) return;
    setUpdatingHost(true);
    setError('');
    try {
      const updated = await updateHostedAnonymousQaSession(hostedBundle.session.id, patch);
      setHostedBundle((prev) => (prev ? { ...prev, session: updated.session, state: updated.state } : prev));
      setLiveState(updated.state);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update live session.');
    } finally {
      setUpdatingHost(false);
    }
  };

  const handleLaunchNextQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hostedBundle) return;
    const trimmed = nextPrompt.trim();
    if (trimmed.length < 3) {
      setError('Enter the next question prompt.');
      return;
    }
    const cleanOptions = nextOptions.map((o) => o.trim()).filter(Boolean);
    if (nextType === 'choice' && cleanOptions.length < 2) {
      setError('Add at least 2 options for an anonymous poll.');
      return;
    }
    setUpdatingHost(true);
    setError('');
    try {
      const updated = await updateHostedAnonymousQaSession(hostedBundle.session.id, {
        nextQuestion: true,
        questionPrompt: trimmed,
        questionType: nextType,
        options: nextType === 'choice' ? cleanOptions : [],
      });
      setHostedBundle((prev) => (prev ? { ...prev, session: updated.session, state: updated.state } : prev));
      setLiveState(updated.state);
      setNextPrompt('');
      setNextOptions(['', '']);
      setShowNextQuestionForm(false);
      setNotice(`Question ${updated.state.questionIndex} is now live on code ${formatCodeDisplay(updated.state.code)}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to launch next question.');
    } finally {
      setUpdatingHost(false);
    }
  };

  const handleRemoveResponse = async (responseId: string) => {
    if (!hostedBundle) return;
    try {
      await deleteAnonymousQaResponse(hostedBundle.session.id, responseId);
      setLiveState((prev) => {
        if (!prev) return prev;
        const filtered = prev.responses.filter((r) => r.id !== responseId);
        return { ...prev, responses: filtered, responseCount: filtered.length };
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove response.');
    }
  };

  const handleExportResponses = () => {
    if (!liveState) return;
    const lines = [
      `EduQuiz Anonymous Q&A`,
      `Code: ${liveState.code}`,
      `Question ${liveState.questionIndex}: ${liveState.questionPrompt}`,
      `Responses (${liveState.responses.length}):`,
      '',
      ...liveState.responses.map((r, i) => `${i + 1}. ${r.content}`),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `anonymous-responses-${liveState.code}-q${liveState.questionIndex}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSubmitAnonymous = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!liveState) return;
    const payload = liveState.questionType === 'choice' ? selectedChoice : responseText.trim();
    if (!payload) {
      setError(
        liveState.questionType === 'choice'
          ? 'Select an option before submitting.'
          : 'Write your anonymous response before submitting.'
      );
      return;
    }

    setSubmittingResponse(true);
    setError('');
    try {
      const result = await submitAnonymousQaResponse(
        liveState.code,
        payload,
        clientNonceRef.current
      );
      setSubmittedQuestionIndex(result.questionIndex);
      setResponseText('');
      setSelectedChoice('');
      if (liveState.allowMultipleResponses) {
        // Fresh ephemeral nonce for next anonymous response if multiple allowed
        clientNonceRef.current = getOrCreateEphemeralNonce();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit response.');
    } finally {
      setSubmittingResponse(false);
    }
  };

  // =========================================================================
  // VIEW 1: PARTICIPANT ZERO-NAME RESPONDER VIEW
  // =========================================================================
  if (mode === 'participant' && liveState) {
    const alreadySubmittedCurrent =
      submittedQuestionIndex === liveState.questionIndex && !liveState.allowMultipleResponses;

    return (
      <div className={standalone ? 'min-h-screen eduquiz-canvas-bg px-4 py-6 sm:px-6' : 'space-y-6'}>
        <div className="max-w-3xl mx-auto space-y-6">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              {standalone && <EduQuizzMark size={28} />}
              <div>
                <h1 className="text-lg sm:text-xl font-bold font-display text-[#171226] dark:text-white">
                  Anonymous Q&amp;A
                </h1>
                <p className="text-xs text-[#5C5375] dark:text-[#A99FC4]">
                  Code <span className="font-mono font-bold tabular-nums">{formatCodeDisplay(liveState.code)}</span>
                  {' · '}Question {liveState.questionIndex}
                  {liveState.learningArea ? ` · ${liveState.learningArea}` : ''}
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                if (standalone && onExitStandalone) {
                  onExitStandalone();
                } else {
                  setLiveState(null);
                  setMode('hub');
                }
              }}
            >
              <ArrowLeft className="w-4 h-4" />
              Leave
            </Button>
          </div>

          {error && <NoticeBanner tone="error" message={error} onDismiss={() => setError('')} />}

          <Card className="space-y-6">
            {/* Explicit Zero-Name Anonymity Reassurance */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#EFEAF8] dark:border-[#2A2340] text-xs text-[#5C5375] dark:text-[#A99FC4]">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#065F46] dark:text-[#6EE7B7]">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                Anonymous mode · No name is collected or displayed
              </span>
              <span className="font-mono tabular-nums">
                {liveState.responseCount} {liveState.responseCount === 1 ? 'response' : 'responses'}
              </span>
            </div>

            {/* Active Question Prompt */}
            <div>
              <h2 className="text-xl sm:text-2xl font-bold font-display text-[#171226] dark:text-white leading-snug [text-wrap:balance]">
                {liveState.questionPrompt}
              </h2>
            </div>

            {/* Session Ended or Paused */}
            {liveState.status === 'ended' ? (
              <div className="p-5 rounded-2xl bg-[#FAF9FC] dark:bg-[#110D1D] border border-[#E5DDF5] dark:border-[#2E254B] text-center space-y-1">
                <p className="text-base font-semibold text-[#171226] dark:text-white">
                  This anonymous question session has ended.
                </p>
                <p className="text-sm text-[#5C5375] dark:text-[#A99FC4]">
                  Thank you for participating.
                </p>
              </div>
            ) : !liveState.acceptingResponses ? (
              <div className="p-5 rounded-2xl bg-[#FFFBEB] dark:bg-[#2B200B] border border-[#FDE68A] dark:border-[#6B4E16] text-center space-y-1">
                <p className="text-base font-semibold text-[#92400E] dark:text-[#FDE68A]">
                  Responses are paused by the teacher
                </p>
                <p className="text-sm text-[#78350F] dark:text-[#FCD34D]">
                  Stay on this page — it will update automatically when responses reopen or the next question launches.
                </p>
              </div>
            ) : alreadySubmittedCurrent ? (
              <div className="p-6 rounded-2xl bg-[#ECFDF5] dark:bg-[#0D2B22] border border-[#A7F3D0] dark:border-[#1E5C49] text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-[#059669] dark:text-[#34D399] mx-auto" />
                <p className="text-base font-bold text-[#065F46] dark:text-[#D1FAE5]">
                  Your anonymous response was submitted
                </p>
                <p className="text-sm text-[#047857] dark:text-[#A7F3D0]">
                  No name was recorded. Stay on this screen if your teacher launches another question on code{' '}
                  <span className="font-mono font-bold">{formatCodeDisplay(liveState.code)}</span>.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmitAnonymous} className="space-y-4">
                {submittedQuestionIndex === liveState.questionIndex && liveState.allowMultipleResponses && (
                  <NoticeBanner
                    tone="success"
                    message="Response sent anonymously. You can submit another response below."
                  />
                )}

                {liveState.questionType === 'choice' ? (
                  <div className="grid grid-cols-1 gap-2.5">
                    {liveState.options.map((opt) => {
                      const active = selectedChoice === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setSelectedChoice(opt)}
                          className={`w-full min-h-[48px] px-4 py-3 rounded-2xl text-left text-base font-medium border transition-all duration-150 cursor-pointer flex items-center justify-between gap-3 ${
                            active
                              ? 'bg-[#EAE0FF] dark:bg-[#341E66] border-[#6D28D9] text-[#2E1065] dark:text-white'
                              : 'bg-[#FAF9FC] dark:bg-[#110D1D] border-[#DED7EC] dark:border-[#342B4F] text-[#171226] dark:text-[#F5F3FA] hover:border-[#A78BFA]'
                          }`}
                        >
                          <span>{opt}</span>
                          {active && <Check className="w-5 h-5 text-[#6D28D9] dark:text-[#DDD6FE] shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="anon-response-input"
                      className="block text-sm font-medium text-[#3C3357] dark:text-[#CFC7E6]"
                    >
                      Your response (no name needed)
                    </label>
                    <textarea
                      id="anon-response-input"
                      rows={4}
                      maxLength={500}
                      value={responseText}
                      onChange={(e) => setResponseText(e.target.value)}
                      placeholder="Type your answer or thought here..."
                      className="w-full p-4 rounded-2xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-base text-[#171226] dark:text-white placeholder:text-[#7A7194] focus:outline-none focus:border-[#6D28D9]"
                    />
                    <div className="flex justify-between text-xs text-[#6B6285] dark:text-[#988EB5]">
                      <span>Submitted without any name or identifier</span>
                      <span className="font-mono tabular-nums">{responseText.length} / 500</span>
                    </div>
                  </div>
                )}

                <div className="flex justify-end">
                  <Button type="submit" size="lg" tint="mint" disabled={submittingResponse}>
                    <Send className="w-4 h-4" />
                    {submittingResponse ? 'Sending...' : 'Submit Anonymously'}
                  </Button>
                </div>
              </form>
            )}
          </Card>

          {/* Optional Shared Anonymous Response Wall (only if teacher enables it) */}
          {liveState.shareResponsesWithParticipants && (
            <Card className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-base font-bold font-display text-[#171226] dark:text-white">
                  Live Anonymous Responses
                </h3>
                <span className="text-xs font-mono tabular-nums text-[#6B6285] dark:text-[#988EB5]">
                  {liveState.responseCount} total
                </span>
              </div>
              <AnonymousResponseWall
                questionType={liveState.questionType}
                options={liveState.options}
                responses={liveState.responses}
              />
            </Card>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: TEACHER LIVE HOST BOARD (ZERO-NAME RESPONSE WALL + JOIN CODE)
  // =========================================================================
  if (mode === 'host' && hostedBundle && liveState) {
    const shareLink = `${window.location.origin}/?anonCode=${liveState.code}`;

    return (
      <div className="space-y-6">
        {/* Top Action & Status Row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setProjectorMode(false);
                setMode('hub');
                void loadRecentSessions();
              }}
            >
              <ArrowLeft className="w-4 h-4" />
              All Questions
            </Button>
            <div className="text-xs sm:text-sm text-[#5C5375] dark:text-[#A99FC4]">
              Question {liveState.questionIndex}
              {' · '}
              {liveState.questionType === 'choice' ? 'Anonymous Poll' : 'Open Response'}
              {' · '}
              <span className="font-mono font-semibold tabular-nums">
                {liveState.responseCount} {liveState.responseCount === 1 ? 'response' : 'responses'}
              </span>
              {' · '}
              <span className="font-mono tabular-nums">{liveState.connectedCount} joined</span>
              {wsConnected ? ' · Live' : ' · Reconnecting'}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setProjectorMode((p) => !p)}
            >
              {projectorMode ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              {projectorMode ? 'Exit Projector' : 'Projector View'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowQrModal((v) => !v)}
            >
              <QrCode className="w-4 h-4" />
              QR Code
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={liveState.responses.length === 0}
              onClick={handleExportResponses}
            >
              <Download className="w-4 h-4" />
              Export TXT
            </Button>
          </div>
        </div>

        {error && <NoticeBanner tone="error" message={error} onDismiss={() => setError('')} />}
        {notice && <NoticeBanner tone="success" message={notice} onDismiss={() => setNotice('')} />}

        {/* Prominent Join Code Banner — Always Visible for Classroom Projection */}
        <Card className="bg-[#F6F2FF] dark:bg-[#19122F] border-[#CFC0FA] dark:border-[#3D2E6B]">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD]">
                Join code · Participants respond anonymously (no name required)
              </p>
              <div className="flex flex-wrap items-center gap-4">
                <span className="font-mono font-extrabold tracking-[0.18em] tabular-nums text-3xl sm:text-5xl text-[#171226] dark:text-white select-all">
                  {formatCodeDisplay(liveState.code)}
                </span>
                <span className="text-sm font-semibold text-[#3C3357] dark:text-[#CFC7E6]">
                  {liveState.status === 'ended'
                    ? 'Session Ended'
                    : liveState.acceptingResponses
                      ? 'Accepting Anonymous Responses'
                      : 'Responses Paused'}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => copyText(liveState.code, 'code')}
              >
                {copiedField === 'code' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copiedField === 'code' ? 'Code Copied' : 'Copy Code'}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => copyText(shareLink, 'link')}
              >
                {copiedField === 'link' ? <Check className="w-4 h-4" /> : <Link2 className="w-4 h-4" />}
                {copiedField === 'link' ? 'Link Copied' : 'Copy Join Link'}
              </Button>
            </div>
          </div>
        </Card>

        {/* Two-Zone Classroom Layout (70% Live Response Stage / 30% Control Deck) */}
        <div className={`grid grid-cols-1 ${projectorMode ? '' : 'lg:grid-cols-12'} gap-6 items-start`}>
          {/* Left / Main Stage: Question Prompt + Anonymous Response Wall */}
          <Card className={`${projectorMode ? '' : 'lg:col-span-8'} space-y-6`}>
            <div className="pb-4 border-b border-[#EFEAF8] dark:border-[#2A2340]">
              <p className="text-xs text-[#6B6285] dark:text-[#988EB5]">
                Active Question {liveState.questionIndex}
                {liveState.grade ? ` · ${liveState.grade}` : ''}
                {liveState.learningArea ? ` · ${liveState.learningArea}` : ''}
              </p>
              <h2
                className={`mt-1.5 font-display font-bold text-[#171226] dark:text-white leading-snug [text-wrap:balance] ${
                  projectorMode ? 'text-2xl sm:text-4xl' : 'text-xl sm:text-2xl'
                }`}
              >
                {liveState.questionPrompt}
              </h2>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#463D5E] dark:text-[#CFC7E6]">
                  Anonymous Responses Only ({liveState.responseCount})
                </h3>
                <span className="text-xs text-[#6B6285] dark:text-[#988EB5]">
                  Zero names stored or shown
                </span>
              </div>

              <AnonymousResponseWall
                questionType={liveState.questionType}
                options={liveState.options}
                responses={liveState.responses}
                canModerate
                onDeleteResponse={(id) => void handleRemoveResponse(id)}
                projectorMode={projectorMode}
              />
            </div>
          </Card>

          {/* Right Control Deck (Hidden in Projector Mode) */}
          {!projectorMode && (
            <div className="lg:col-span-4 space-y-4">
              <Card className="space-y-3">
                <h3 className="text-sm font-bold font-display text-[#171226] dark:text-white">
                  Live Session Controls
                </h3>

                {liveState.status === 'active' ? (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={updatingHost}
                    onClick={() =>
                      void handleToggleHostSetting({
                        acceptingResponses: !liveState.acceptingResponses,
                      })
                    }
                    className="w-full justify-center"
                  >
                    {liveState.acceptingResponses ? (
                      <>
                        <Pause className="w-4 h-4" />
                        Pause Responses
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4" />
                        Resume Responses
                      </>
                    )}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    tint="mint"
                    disabled={updatingHost}
                    onClick={() =>
                      void handleToggleHostSetting({
                        status: 'active',
                        acceptingResponses: true,
                      })
                    }
                    className="w-full justify-center"
                  >
                    <Play className="w-4 h-4" />
                    Reopen Session
                  </Button>
                )}

                <Button
                  type="button"
                  variant="outline"
                  disabled={updatingHost}
                  onClick={() =>
                    void handleToggleHostSetting({
                      shareResponsesWithParticipants: !liveState.shareResponsesWithParticipants,
                    })
                  }
                  className="w-full justify-center"
                >
                  {liveState.shareResponsesWithParticipants ? (
                    <>
                      <EyeOff className="w-4 h-4" />
                      Hide Wall from Participants
                    </>
                  ) : (
                    <>
                      <Eye className="w-4 h-4" />
                      Show Wall to Participants
                    </>
                  )}
                </Button>

                <Button
                  type="button"
                  tint="sky"
                  onClick={() => setShowNextQuestionForm((v) => !v)}
                  className="w-full justify-center"
                >
                  <Plus className="w-4 h-4" />
                  {showNextQuestionForm ? 'Cancel Next Question' : 'Launch Next Question'}
                </Button>

                {liveState.status === 'active' && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={updatingHost}
                    onClick={() => void handleToggleHostSetting({ status: 'ended' })}
                    className="w-full justify-center text-[#B91C1C] dark:text-[#FCA5A5]"
                  >
                    <StopCircle className="w-4 h-4" />
                    End Session
                  </Button>
                )}
              </Card>

              {/* Inline Next Question Launcher (keeps same join code!) */}
              {showNextQuestionForm && (
                <Card className="space-y-3">
                  <h3 className="text-sm font-bold font-display text-[#171226] dark:text-white">
                    Next Question on Code {formatCodeDisplay(liveState.code)}
                  </h3>
                  <form onSubmit={handleLaunchNextQuestion} className="space-y-3">
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F3EFFB] dark:bg-[#211A36]">
                      <button
                        type="button"
                        onClick={() => setNextType('open')}
                        className={`min-h-[36px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          nextType === 'open'
                            ? 'bg-white dark:bg-[#130F21] text-[#171226] dark:text-white shadow-xs'
                            : 'text-[#5C5375] dark:text-[#A99FC4]'
                        }`}
                      >
                        Open Response
                      </button>
                      <button
                        type="button"
                        onClick={() => setNextType('choice')}
                        className={`min-h-[36px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          nextType === 'choice'
                            ? 'bg-white dark:bg-[#130F21] text-[#171226] dark:text-white shadow-xs'
                            : 'text-[#5C5375] dark:text-[#A99FC4]'
                        }`}
                      >
                        Anonymous Poll
                      </button>
                    </div>

                    <textarea
                      rows={3}
                      maxLength={400}
                      value={nextPrompt}
                      onChange={(e) => setNextPrompt(e.target.value)}
                      placeholder="Write the next question..."
                      className="w-full p-3 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
                    />

                    {nextType === 'choice' && (
                      <div className="space-y-2">
                        {nextOptions.map((opt, idx) => (
                          <div key={idx} className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={opt}
                              onChange={(e) =>
                                setNextOptions((prev) =>
                                  prev.map((v, i) => (i === idx ? e.target.value : v))
                                )
                              }
                              placeholder={`Option ${idx + 1}`}
                              className="flex-1 min-h-[38px] px-3 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-xs"
                            />
                            {nextOptions.length > 2 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setNextOptions((prev) => prev.filter((_, i) => i !== idx))
                                }
                                aria-label="Remove option"
                                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-[#DC2626] cursor-pointer"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        ))}
                        {nextOptions.length < 6 && (
                          <button
                            type="button"
                            onClick={() => setNextOptions((prev) => [...prev, ''])}
                            className="text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD] cursor-pointer"
                          >
                            + Add choice
                          </button>
                        )}
                      </div>
                    )}

                    <Button type="submit" size="sm" tint="mint" disabled={updatingHost} className="w-full">
                      Launch Question {liveState.questionIndex + 1}
                    </Button>
                  </form>
                </Card>
              )}

              {/* Quick QR Code Card */}
              <Card className="text-center space-y-3">
                <p className="text-xs font-semibold text-[#463D5E] dark:text-[#CFC7E6]">
                  Scan to Answer Anonymously
                </p>
                {hostedBundle.qrDataUrl && (
                  <img
                    src={hostedBundle.qrDataUrl}
                    alt={`QR code to join anonymous question ${liveState.code}`}
                    className="w-44 h-44 mx-auto rounded-2xl border border-[#E5DDF5] dark:border-[#2E254B] bg-white p-2"
                  />
                )}
                <p className="text-xs text-[#6B6285] dark:text-[#988EB5]">
                  Or enter <span className="font-mono font-bold text-[#171226] dark:text-white">{formatCodeDisplay(liveState.code)}</span> at EduQuiz
                </p>
              </Card>
            </div>
          )}
        </div>

        {/* Enlarged QR Modal for Projector */}
        {showQrModal && (
          <div
            className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setShowQrModal(false)}
          >
            <div
              className="max-w-sm w-full rounded-3xl bg-white dark:bg-[#19122E] border border-[#DDD4F2] dark:border-[#342B54] p-6 text-center space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold font-display text-[#171226] dark:text-white">
                  Join Anonymously
                </h3>
                <button
                  type="button"
                  onClick={() => setShowQrModal(false)}
                  aria-label="Close QR dialog"
                  className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-xl hover:bg-[#F3EFFB] dark:hover:bg-[#282042] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {hostedBundle.qrDataUrl && (
                <img
                  src={hostedBundle.qrDataUrl}
                  alt={`QR code ${liveState.code}`}
                  className="w-60 h-60 mx-auto rounded-2xl border border-[#E5DDF5] bg-white p-2"
                />
              )}
              <p className="font-mono font-extrabold text-3xl tracking-[0.18em] text-[#171226] dark:text-white">
                {formatCodeDisplay(liveState.code)}
              </p>
              <p className="text-xs text-[#5C5375] dark:text-[#A99FC4]">
                No sign-in and no name entry required.
              </p>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // VIEW 3: HUB (TEACHER COMPOSER + JOIN BY CODE + RECENT SESSIONS)
  // =========================================================================
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold font-display text-[#171226] dark:text-white">
          Anonymous Q&amp;A
        </h1>
        <p className="mt-1 text-sm text-[#5C5375] dark:text-[#A99FC4]">
          Host a live classroom question that collects honest responses anonymously. Participants join with the displayed 6-digit code—no names are entered or displayed.
        </p>
      </div>

      {error && <NoticeBanner tone="error" message={error} onDismiss={() => setError('')} />}
      {notice && <NoticeBanner tone="success" message={notice} onDismiss={() => setNotice('')} />}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Teacher / Admin: Host an Anonymous Question */}
        {canHost && (
          <Card className="lg:col-span-7 space-y-5">
            <div>
              <h2 className="text-lg font-bold font-display text-[#171226] dark:text-white">
                Host an Anonymous Question
              </h2>
              <p className="mt-0.5 text-xs text-[#6B6285] dark:text-[#988EB5]">
                Launch immediately to generate a 6-digit join code and live zero-name response wall.
              </p>
            </div>

            <form onSubmit={handleLaunchSession} className="space-y-4">
              {/* Response Type Segmented Control */}
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6]">
                  Response Format
                </span>
                <div className="inline-grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F3EFFB] dark:bg-[#211A36] w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => setQuestionType('open')}
                    className={`min-h-[40px] px-4 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      questionType === 'open'
                        ? 'bg-white dark:bg-[#130F21] text-[#171226] dark:text-white shadow-xs'
                        : 'text-[#5C5375] dark:text-[#A99FC4]'
                    }`}
                  >
                    Open Response
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuestionType('choice')}
                    className={`min-h-[40px] px-4 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      questionType === 'choice'
                        ? 'bg-white dark:bg-[#130F21] text-[#171226] dark:text-white shadow-xs'
                        : 'text-[#5C5375] dark:text-[#A99FC4]'
                    }`}
                  >
                    Anonymous Poll
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="host-anon-prompt"
                  className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1"
                >
                  Question Prompt
                </label>
                <textarea
                  id="host-anon-prompt"
                  rows={3}
                  maxLength={400}
                  value={questionPrompt}
                  onChange={(e) => setQuestionPrompt(e.target.value)}
                  placeholder="e.g. Which step in today's lesson still feels unclear, or what question are you hesitant to ask aloud?"
                  className="w-full p-3.5 rounded-2xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm text-[#171226] dark:text-white"
                />
              </div>

              {questionType === 'choice' && (
                <div className="space-y-2">
                  <span className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6]">
                    Poll Answer Choices (2–6)
                  </span>
                  {choiceOptions.map((opt, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={opt}
                        maxLength={140}
                        onChange={(e) =>
                          setChoiceOptions((prev) =>
                            prev.map((v, i) => (i === idx ? e.target.value : v))
                          )
                        }
                        placeholder={`Choice ${idx + 1}`}
                        className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
                      />
                      {choiceOptions.length > 2 && (
                        <button
                          type="button"
                          onClick={() =>
                            setChoiceOptions((prev) => prev.filter((_, i) => i !== idx))
                          }
                          aria-label={`Remove choice ${idx + 1}`}
                          className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-[#DC2626] hover:bg-[#FEF2F2] dark:hover:bg-[#450A0A]/40 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                  {choiceOptions.length < 6 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setChoiceOptions((prev) => [...prev, ''])}
                    >
                      <Plus className="w-4 h-4" />
                      Add Choice
                    </Button>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">
                    CBC Grade (Optional)
                  </label>
                  <select
                    value={grade}
                    onChange={(e) => setGrade(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
                  >
                    <option value="">Any Grade</option>
                    {KENYAN_CBC_GRADES.map((g) => (
                      <option key={g.grade} value={g.grade}>
                        {g.grade}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">
                    Learning Area (Optional)
                  </label>
                  <select
                    value={learningArea}
                    onChange={(e) => setLearningArea(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
                  >
                    <option value="">General / Any Subject</option>
                    {KENYAN_LEARNING_AREAS.map((area) => (
                      <option key={area} value={area}>
                        {area}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                <label className="flex items-center gap-2.5 text-sm text-[#3C3357] dark:text-[#CFC7E6] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowMultipleResponses}
                    onChange={(e) => setAllowMultipleResponses(e.target.checked)}
                    className="w-4 h-4 accent-[#6D28D9]"
                  />
                  Allow participants to submit more than one response
                </label>
                <label className="flex items-center gap-2.5 text-sm text-[#3C3357] dark:text-[#CFC7E6] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shareResponsesWithParticipants}
                    onChange={(e) => setShareResponsesWithParticipants(e.target.checked)}
                    className="w-4 h-4 accent-[#6D28D9]"
                  />
                  Also display live anonymous responses on participant screens
                </label>
              </div>

              <div className="pt-2">
                <Button type="submit" size="lg" tint="lavender" disabled={launching} className="w-full sm:w-auto">
                  <Play className="w-4 h-4" />
                  {launching ? 'Launching Question...' : 'Launch Anonymous Question'}
                </Button>
              </div>
            </form>
          </Card>
        )}

        {/* Right Side (or Full Width for Students): Join with Displayed Code */}
        <div className={`${canHost ? 'lg:col-span-5' : 'lg:col-span-12 max-w-xl'} space-y-6`}>
          <Card className="space-y-4">
            <div>
              <h2 className="text-lg font-bold font-display text-[#171226] dark:text-white">
                Join with Question Code
              </h2>
              <p className="mt-0.5 text-xs text-[#6B6285] dark:text-[#988EB5]">
                Enter the 6-digit code displayed by your teacher. You will not be asked for your name.
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleJoinByCode(joinCodeInput);
              }}
              className="space-y-3"
            >
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Enter 6-digit code (e.g. 482913)"
                aria-label="Anonymous Question Join Code"
                className="w-full min-h-[48px] px-4 rounded-2xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-lg font-mono font-bold tracking-[0.2em] tabular-nums text-[#171226] dark:text-white placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:tracking-normal"
              />
              <Button type="submit" tint="mint" disabled={joining || joinCodeInput.length < 4} className="w-full">
                <Send className="w-4 h-4" />
                {joining ? 'Joining...' : 'Join & Respond Anonymously'}
              </Button>
            </form>
          </Card>

          {/* Recent Hosted Anonymous Sessions */}
          {canHost && (
            <Card className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold font-display text-[#171226] dark:text-white">
                  Recent Hosted Questions
                </h2>
                <span className="text-xs font-mono tabular-nums text-[#6B6285] dark:text-[#988EB5]">
                  {recentSessions.length}
                </span>
              </div>

              {loadingRecent ? (
                <p className="text-xs text-[#6B6285] dark:text-[#988EB5]">Loading recent sessions...</p>
              ) : recentSessions.length === 0 ? (
                <p className="text-xs text-[#6B6285] dark:text-[#988EB5]">
                  Questions you launch will appear here so you can reopen responses or continue with the same code.
                </p>
              ) : (
                <div className="divide-y divide-[#EFEAF8] dark:divide-[#2A2340]">
                  {recentSessions.slice(0, 8).map((sess) => (
                    <div
                      key={sess.id}
                      className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#171226] dark:text-white line-clamp-2">
                          {sess.questionPrompt}
                        </p>
                        <p className="mt-1 text-xs text-[#6B6285] dark:text-[#988EB5]">
                          Code <span className="font-mono font-semibold tabular-nums">{sess.code}</span>
                          {' · '}
                          <span className="font-mono tabular-nums">{sess.responseCount} responses</span>
                          {' · '}
                          {sess.status === 'active' ? 'Active' : 'Ended'}
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void handleResumeHosted(sess.id)}
                        className="shrink-0"
                      >
                        Open
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
