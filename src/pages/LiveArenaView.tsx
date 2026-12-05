import React, { useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  CheckCircle2,
  Pause,
  Play,
  QrCode,
  SkipForward,
  Square,
  Trophy,
  UserCheck,
  UserX,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type {
  LiveLeaderboardEntry,
  LiveTeamStanding,
  Quiz,
  StudentQuestion,
  UserProfile,
} from '../types/eduquizz.ts';
import { SAMPLE_SHARED_QUIZZES } from '../data/sampleData.ts';
import { getAuthHeaders, saveLiveSessionRecord } from '../lib/firestoreService.ts';
import { getSoundMuted, setSoundMuted, soundEngine } from '../lib/soundEngine.ts';
import { Button, Card, NoticeBanner, ProgressBar, SegmentedControl } from '../components/ui/DesignSystem.tsx';
import { QuestionAnswerInput } from '../components/QuestionAnswerInput.tsx';

interface LiveRoomState {
  sessionId: string;
  pin: string;
  quizTitle: string;
  mode: 'individual' | 'team';
  phase: 'lobby' | 'question' | 'paused' | 'reveal' | 'ended';
  approved?: boolean;
  currentQuestionIndex: number;
  totalQuestions: number;
  question: StudentQuestion | null;
  questionDeadlineAt: number | null;
  remainingMs: number | null;
  responseCount?: number;
  participantCount: number;
  participants?: LiveLeaderboardEntry[];
  leaderboard: LiveLeaderboardEntry[];
  teams: LiveTeamStanding[];
  hasAnsweredCurrent?: boolean;
  self?: {
    participantId: string;
    displayName: string;
    teamName?: string;
    score: number;
    streak: number;
    rank: number | null;
    lastAnswerCorrect?: boolean;
    lastPointsDelta?: number;
  };
}

interface RevealPayload {
  questionIndex: number;
  correctAnswers: string[];
  explanation: string;
  podium: LiveLeaderboardEntry[];
}

export function LiveArenaView({
  user,
  quizzes,
  initialPin,
  initialHostQuiz,
  reducedMotion,
  onLeaveGuestArena,
}: {
  user: UserProfile | null;
  quizzes: Quiz[];
  initialPin?: string;
  initialHostQuiz?: Quiz | null;
  reducedMotion: boolean;
  onLeaveGuestArena?: () => void;
}) {
  const canHost = Boolean(user && (user.role === 'teacher' || user.role === 'admin'));
  const [arenaRole, setArenaRole] = useState<'host' | 'player'>(
    initialPin ? 'player' : initialHostQuiz && canHost ? 'host' : canHost ? 'host' : 'player'
  );

  // Host setup state
  const hostQuizOptions = useMemo(
    () => (quizzes.length > 0 ? quizzes : SAMPLE_SHARED_QUIZZES),
    [quizzes]
  );
  const [selectedQuizId, setSelectedQuizId] = useState(
    initialHostQuiz?.id || hostQuizOptions[0]?.id || ''
  );
  const [liveMode, setLiveMode] = useState<'individual' | 'team'>('individual');
  const [requireApproval, setRequireApproval] = useState(false);
  const [speedBonus, setSpeedBonus] = useState(true);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [joinUrl, setJoinUrl] = useState('');
  const [hostCredentials, setHostCredentials] = useState<{ sessionId: string; hostToken: string; quiz: Quiz } | null>(null);

  // Player join state
  const [pinInput, setPinInput] = useState(initialPin || '');
  const [displayName, setDisplayName] = useState(user?.publicAlias || user?.displayName || '');
  const [reconnectToken, setReconnectToken] = useState('');
  const [joinedPin, setJoinedPin] = useState('');
  const [draftAnswer, setDraftAnswer] = useState<string[]>([]);
  const [lockedIn, setLockedIn] = useState(false);

  // Shared real-time WebSocket state
  const wsRef = useRef<WebSocket | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [roomState, setRoomState] = useState<LiveRoomState | null>(null);
  const [revealData, setRevealData] = useState<RevealPayload | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [muted, setMuted] = useState(getSoundMuted());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const savedRecordRef = useRef(false);

  // Synchronized local visual countdown ticking strictly against server deadline
  useEffect(() => {
    if (!roomState || roomState.phase !== 'question' || !roomState.questionDeadlineAt) {
      if (roomState?.phase === 'paused' && roomState.remainingMs) {
        setSecondsLeft(Math.ceil(roomState.remainingMs / 1000));
      } else {
        setSecondsLeft(0);
      }
      return;
    }

    const tick = () => {
      const diff = Math.max(0, roomState.questionDeadlineAt! - Date.now());
      const sec = Math.ceil(diff / 1000);
      setSecondsLeft((prev) => {
        if (sec > 0 && sec <= 5 && sec !== prev) {
          soundEngine.tick();
        }
        return sec;
      });
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [roomState?.phase, roomState?.questionDeadlineAt, roomState?.remainingMs]);

  // Reset answer draft when moving to a new question
  useEffect(() => {
    if (roomState?.phase === 'question') {
      setRevealData(null);
      setLockedIn(Boolean(roomState.hasAnsweredCurrent));
      if (roomState.question?.type === 'ordering' && roomState.question.orderingItemsShuffled) {
        setDraftAnswer(roomState.question.orderingItemsShuffled);
      } else {
        setDraftAnswer([]);
      }
    }
  }, [roomState?.currentQuestionIndex, roomState?.phase]);

  // Cleanup socket on unmount
  useEffect(() => {
    return () => {
      wsRef.current?.close();
    };
  }, []);

  const connectSocket = (onOpenSend: (ws: WebSocket) => void) => {
    wsRef.current?.close();
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws/live`);
    wsRef.current = ws;

    ws.onopen = () => {
      setWsConnected(true);
      setError('');
      onOpenSend(ws);
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'error') {
          setError(msg.message || 'Live session error.');
          return;
        }
        if (msg.type === 'player:joined') {
          setReconnectToken(msg.reconnectToken || '');
          soundEngine.join();
          if (msg.reconnected) {
            setNotice('Reconnected to live session with your score intact.');
          }
          return;
        }
        if (msg.type === 'player:removed') {
          setError(msg.message || 'You were removed by the host.');
          setRoomState(null);
          return;
        }
        if (msg.type === 'answer:accepted') {
          setLockedIn(true);
          soundEngine.click();
          return;
        }
        if (msg.type === 'host:response_count') {
          setRoomState((prev) =>
            prev ? { ...prev, responseCount: msg.responseCount, participantCount: msg.participantCount } : prev
          );
          return;
        }
        if (msg.type === 'question:reveal') {
          setRevealData(msg as RevealPayload);
          return;
        }
        if (msg.type === 'session:state') {
          const next = msg as LiveRoomState;
          setRoomState((prev) => {
            if (prev?.phase !== 'reveal' && next.phase === 'reveal' && next.self) {
              if (next.self.lastAnswerCorrect) soundEngine.correct();
              else soundEngine.wrong();
            }
            return next;
          });
          return;
        }
        if (msg.type === 'session:ended') {
          soundEngine.podium();
          if (!reducedMotion) {
            void confetti({ particleCount: 90, spread: 70, origin: { y: 0.6 } });
          }
          setRoomState((prev) =>
            prev
              ? {
                  ...prev,
                  phase: 'ended',
                  leaderboard: msg.leaderboard || prev.leaderboard,
                  teams: msg.teams || prev.teams,
                  participantCount: msg.participantCount ?? prev.participantCount,
                }
              : prev
          );

          // Persist completed session summary to Firestore when hosted by authenticated user
          if (user && hostCredentials && !savedRecordRef.current) {
            savedRecordRef.current = true;
            void saveLiveSessionRecord({
              id: msg.sessionId,
              hostId: user.uid,
              hostName: user.displayName,
              quizId: hostCredentials.quiz.id,
              quizTitle: hostCredentials.quiz.title,
              grade: hostCredentials.quiz.grade,
              learningArea: hostCredentials.quiz.learningArea,
              pin: msg.pin,
              mode: msg.mode || liveMode,
              participantCount: msg.participantCount || 0,
              averageAccuracy: msg.averageAccuracy || 0,
              topPlayers: (msg.podium || []).map((p: LiveLeaderboardEntry) => ({
                displayName: p.displayName,
                score: p.score,
                ...(p.teamName ? { teamName: p.teamName } : {}),
              })),
            });
          }
        }
      } catch {
        // Ignore malformed messages
      }
    };

    ws.onclose = () => {
      setWsConnected(false);
    };
  };

  // Host: Create & attach authoritative live session
  const handleHostStartSession = async () => {
    const quiz = hostQuizOptions.find((q) => q.id === selectedQuizId);
    if (!quiz) {
      setError('Select a quiz to host.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    savedRecordRef.current = false;
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/live/sessions', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          quizId: quiz.id,
          quizTitle: quiz.title,
          grade: quiz.grade,
          learningArea: quiz.learningArea,
          hostName: user?.displayName || 'EduQuiz Teacher',
          mode: liveMode,
          requireApproval,
          speedBonusEnabled: speedBonus,
          questions: quiz.questions,
        }),
      });
      const created = await res.json();
      if (!res.ok) throw new Error(created.error || 'Could not start live session.');

      setQrDataUrl(created.qrDataUrl);
      setJoinUrl(created.joinUrl);
      setHostCredentials({ sessionId: created.sessionId, hostToken: created.hostToken, quiz });

      connectSocket((ws) => {
        ws.send(
          JSON.stringify({
            type: 'host:attach',
            sessionId: created.sessionId,
            hostToken: created.hostToken,
          })
        );
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to host session.');
    } finally {
      setBusy(false);
    }
  };

  // Player / Guest: Join by PIN or Reconnect
  const handlePlayerJoin = async (e?: React.FormEvent, useReconnect = false) => {
    e?.preventDefault();
    const cleanPin = (useReconnect ? joinedPin : pinInput).replace(/\D/g, '');
    if (cleanPin.length !== 6) {
      setError('Enter a valid 6-digit Live Session PIN.');
      return;
    }
    if (!useReconnect && displayName.trim().length < 2) {
      setError('Enter a display name (at least 2 characters).');
      return;
    }
    setError('');
    setNotice('');
    setJoinedPin(cleanPin);

    connectSocket((ws) => {
      ws.send(
        JSON.stringify({
          type: 'player:join',
          pin: cleanPin,
          displayName: displayName.trim(),
          userId: user?.uid,
          ...(useReconnect && reconnectToken ? { reconnectToken } : {}),
        })
      );
    });
  };

  const sendHostCommand = (type: string, extra?: Record<string, unknown>) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type, ...extra }));
    }
  };

  const handleSubmitPlayerAnswer = (answersOverride?: string[]) => {
    if (lockedIn || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    const answersToSend = answersOverride ?? draftAnswer;
    if (answersToSend.length === 0 || !answersToSend.some((a) => a.trim().length > 0)) {
      setError('Select or type an answer before locking in.');
      return;
    }
    setError('');
    wsRef.current.send(
      JSON.stringify({
        type: 'player:answer',
        answers: answersToSend,
      })
    );
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setSoundMuted(next);
  };

  const exitSession = () => {
    wsRef.current?.close();
    setRoomState(null);
    setHostCredentials(null);
    setRevealData(null);
    setLockedIn(false);
  };

  return (
    <div className="space-y-6">
      {/* Arena Header with Sound & Connection Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold font-display">EduQuiz Live Multiplayer Arena</h1>
          <p className="text-sm text-[#5C5375] dark:text-[#A99FC4]">
            Real-time WebSocket quiz engine · Server-authoritative timers & scores · Up to 200 live participants
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canHost && !roomState && (
            <SegmentedControl
              value={arenaRole}
              onChange={setArenaRole}
              options={[
                { value: 'host', label: 'Host a Session' },
                { value: 'player', label: 'Join with PIN' },
              ]}
            />
          )}
          <Button variant="outline" size="sm" onClick={toggleMute}>
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            {muted ? 'Sound Off' : 'Sound On'}
          </Button>
          {onLeaveGuestArena && !user && (
            <Button variant="ghost" size="sm" onClick={onLeaveGuestArena}>
              Back to Home
            </Button>
          )}
        </div>
      </div>

      {error && <NoticeBanner tone="error" message={error} onDismiss={() => setError('')} />}
      {notice && <NoticeBanner tone="success" message={notice} onDismiss={() => setNotice('')} />}

      {/* Disconnected Reconnect Banner for Players */}
      {!wsConnected && roomState && roomState.phase !== 'ended' && arenaRole === 'player' && reconnectToken && (
        <Card className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm">
            <WifiOff className="w-4 h-4 text-[#D97706]" />
            <span>Connection interrupted. Reconnect to restore your live score and streak.</span>
          </div>
          <Button size="sm" onClick={() => handlePlayerJoin(undefined, true)}>
            <Wifi className="w-4 h-4" />
            Reconnect Now
          </Button>
        </Card>
      )}

      {/* SETUP SCREEN (Not yet in an active room) */}
      {!roomState && arenaRole === 'host' && canHost && (
        <Card className="max-w-2xl space-y-5">
          <h2 className="text-lg font-bold font-display">Configure Live Quiz Session</h2>
          <div>
            <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">Select Quiz</label>
            <select
              value={selectedQuizId}
              onChange={(e) => setSelectedQuizId(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-sm"
            >
              {hostQuizOptions.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.title} ({q.grade} · {q.questions.length} Qs)
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1.5">Competition Format</label>
              <SegmentedControl
                value={liveMode}
                onChange={setLiveMode}
                options={[
                  { value: 'individual', label: 'Individual' },
                  { value: 'team', label: 'Team Battle' },
                ]}
              />
            </div>
            <div className="space-y-2.5 pt-1">
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={requireApproval}
                  onChange={(e) => setRequireApproval(e.target.checked)}
                  className="w-4 h-4 accent-[#6D28D9]"
                />
                <span>Require host approval before players join</span>
              </label>
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={speedBonus}
                  onChange={(e) => setSpeedBonus(e.target.checked)}
                  className="w-4 h-4 accent-[#6D28D9]"
                />
                <span>Include balanced speed + streak bonus</span>
              </label>
            </div>
          </div>

          <Button size="lg" disabled={busy} onClick={handleHostStartSession} className="w-full sm:w-auto">
            <Play className="w-4 h-4" />
            {busy ? 'Creating Live Room...' : 'Launch Live Arena & Generate PIN'}
          </Button>
        </Card>
      )}

      {!roomState && arenaRole === 'player' && (
        <Card className="max-w-lg mx-auto space-y-5">
          <div>
            <h2 className="text-xl font-bold font-display">Join a Live Quiz</h2>
            <p className="mt-1 text-sm text-[#5C5375] dark:text-[#A99FC4]">
              Enter the 6-digit PIN shown on your teacher&apos;s screen or scan the classroom QR code.
            </p>
          </div>
          <form onSubmit={(e) => handlePlayerJoin(e, false)} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">6-Digit Session PIN</label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                className="w-full min-h-[52px] px-4 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-2xl font-mono font-bold tracking-[0.25em] text-center tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#463D5E] dark:text-[#CFC7E6] mb-1">
                Display Name {user ? '(Registered Account)' : '(Guest Name)'}
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={32}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Wanjiru_7E"
                className="w-full min-h-[46px] px-4 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#DED7EC] dark:border-[#342B4F] text-base"
              />
            </div>
            <Button type="submit" size="lg" className="w-full">
              <Play className="w-4 h-4" />
              Enter Live Arena
            </Button>
          </form>
        </Card>
      )}

      {/* ACTIVE HOST CONSOLE */}
      {roomState && arenaRole === 'host' && (
        <div className="space-y-6">
          {/* Lobby Screen with PIN, QR Code & Participant Approval */}
          {roomState.phase === 'lobby' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <Card className="lg:col-span-5 text-center space-y-4">
                <p className="text-xs font-semibold text-[#6D28D9] dark:text-[#C084FC]">
                  Session PIN · {roomState.mode === 'team' ? 'Team Mode' : 'Individual Mode'}
                </p>
                <p className="text-5xl font-extrabold font-mono tracking-[0.2em] tabular-nums text-[#171226] dark:text-white">
                  {roomState.pin}
                </p>
                {qrDataUrl && (
                  <div className="inline-block p-3 rounded-2xl bg-white border border-[#E9E4F2]">
                    <img src={qrDataUrl} alt={`QR Code to join session ${roomState.pin}`} className="w-48 h-48 mx-auto" />
                  </div>
                )}
                <p className="text-xs text-[#6B6285] dark:text-[#988EB5] break-all">
                  <QrCode className="w-3.5 h-3.5 inline mr-1" />
                  {joinUrl}
                </p>
                <div className="pt-2 flex flex-wrap justify-center gap-2.5">
                  <Button
                    size="lg"
                    disabled={roomState.participantCount === 0}
                    onClick={() => sendHostCommand('host:start')}
                  >
                    <Play className="w-4 h-4" />
                    Start Live Quiz ({roomState.participantCount}/200)
                  </Button>
                  <Button variant="outline" onClick={exitSession}>Cancel</Button>
                </div>
              </Card>

              <Card className="lg:col-span-7 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-bold font-display flex items-center gap-2">
                    <Users className="w-5 h-5 text-[#6D28D9]" />
                    Connected Learners ({(roomState.participants || []).length} / 200)
                  </h2>
                  <span className="text-xs text-[#6B6285] dark:text-[#988EB5]">
                    {roomState.quizTitle}
                  </span>
                </div>
                {(roomState.participants || []).length === 0 ? (
                  <p className="text-sm text-[#5C5375] dark:text-[#A99FC4] py-10 text-center">
                    Waiting for learners to enter PIN <strong className="font-mono">{roomState.pin}</strong> or scan the QR code...
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[360px] overflow-y-auto">
                    {(roomState.participants || []).map((p) => (
                      <div
                        key={p.participantId}
                        className="p-3 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#E9E4F2] dark:border-[#2A2340] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">{p.displayName}</p>
                          <p className="text-xs text-[#6B6285] dark:text-[#988EB5]">
                            {p.teamName ? `${p.teamName} · ` : ''}
                            {p.approved ? 'Ready' : 'Awaiting Approval'}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {!p.approved && (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => sendHostCommand('host:approve', { participantId: p.participantId })}
                              aria-label={`Approve ${p.displayName}`}
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => sendHostCommand('host:remove', { participantId: p.participantId })}
                            aria-label={`Remove ${p.displayName}`}
                          >
                            <UserX className="w-3.5 h-3.5 text-[#DC2626]" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          )}

          {/* Active Question / Paused / Reveal Host View */}
          {(roomState.phase === 'question' || roomState.phase === 'paused' || roomState.phase === 'reveal') && roomState.question && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <Card className="lg:col-span-8 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs font-mono font-semibold text-[#6D28D9] dark:text-[#C084FC]">
                    Question {roomState.currentQuestionIndex + 1} of {roomState.totalQuestions} · PIN {roomState.pin} · {roomState.responseCount ?? 0}/{roomState.participantCount} answered
                  </p>
                  <p className="text-2xl font-extrabold font-mono tabular-nums text-[#DB2777] dark:text-[#F472B6]">
                    {roomState.phase === 'paused' ? `PAUSED (${secondsLeft}s)` : `${secondsLeft}s`}
                  </p>
                </div>

                <ProgressBar
                  value={secondsLeft}
                  max={roomState.question.timerSec || 20}
                />

                <h2 className="text-xl sm:text-2xl font-bold font-display leading-snug">
                  {roomState.question.prompt}
                </h2>

                {roomState.question.options.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {roomState.question.options.map((opt, idx) => {
                      const isRevealedCorrect =
                        roomState.phase === 'reveal' && revealData?.correctAnswers.includes(opt);
                      return (
                        <div
                          key={idx}
                          className={`p-4 rounded-xl border text-sm font-medium flex items-center justify-between gap-2 ${
                            isRevealedCorrect
                              ? 'border-[#059669] bg-[#ECFDF5] dark:bg-[#052E16]/50 text-[#065F46] dark:text-[#A7F3D0]'
                              : 'border-[#E9E4F2] dark:border-[#2A2340] bg-[#FAF9FC] dark:bg-[#0D0B14]'
                          }`}
                        >
                          <span>{String.fromCharCode(65 + idx)}. {opt}</span>
                          {isRevealedCorrect && <CheckCircle2 className="w-5 h-5 text-[#059669] shrink-0" />}
                        </div>
                      );
                    })}
                  </div>
                )}

                {roomState.phase === 'reveal' && revealData && (
                  <div className="p-4 rounded-xl bg-[#F5F3FF] dark:bg-[#241D3A] border border-[#DDD6FE] dark:border-[#3B2E63] space-y-1">
                    <p className="text-xs font-semibold text-[#6D28D9] dark:text-[#C084FC]">
                      Correct Answer: {revealData.correctAnswers.join(' · ')}
                    </p>
                    <p className="text-sm text-[#463D5E] dark:text-[#DDD6FE]">{revealData.explanation}</p>
                  </div>
                )}

                {/* Host Control Bar */}
                <div className="pt-4 border-t border-[#EFEAF8] dark:border-[#241D3A] flex flex-wrap items-center gap-2.5">
                  {roomState.phase === 'question' && (
                    <>
                      <Button variant="outline" onClick={() => sendHostCommand('host:pause')}>
                        <Pause className="w-4 h-4" />
                        Pause
                      </Button>
                      <Button variant="secondary" onClick={() => sendHostCommand('host:reveal')}>
                        Reveal Answer
                      </Button>
                    </>
                  )}
                  {roomState.phase === 'paused' && (
                    <Button onClick={() => sendHostCommand('host:resume')}>
                      <Play className="w-4 h-4" />
                      Resume Timer
                    </Button>
                  )}
                  {roomState.phase === 'reveal' && (
                    <Button onClick={() => sendHostCommand('host:next')}>
                      <SkipForward className="w-4 h-4" />
                      {roomState.currentQuestionIndex + 1 >= roomState.totalQuestions
                        ? 'Show Final Podium'
                        : 'Next Question'}
                    </Button>
                  )}
                  <Button variant="danger" onClick={() => sendHostCommand('host:end')}>
                    <Square className="w-4 h-4" />
                    End Session
                  </Button>
                </div>
              </Card>

              {/* Live Leaderboard Sidebar */}
              <Card className="lg:col-span-4 space-y-4">
                <h3 className="text-base font-bold font-display flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-[#D97706]" />
                  Live Standings
                </h3>
                {roomState.mode === 'team' && roomState.teams.length > 0 && (
                  <div className="space-y-2 pb-3 border-b border-[#EFEAF8] dark:border-[#241D3A]">
                    {roomState.teams.map((t, i) => (
                      <div key={t.teamName} className="flex items-center justify-between text-sm">
                        <span className="font-semibold">{i + 1}. {t.teamName} ({t.memberCount})</span>
                        <span className="font-mono tabular-nums font-bold text-[#DB2777]">{t.score}</span>
                      </div>
                    ))}
                  </div>
                )}
                <div className="space-y-2">
                  {roomState.leaderboard.slice(0, 10).map((entry, idx) => (
                    <div
                      key={entry.participantId}
                      className="flex items-center justify-between gap-2 text-sm py-1.5"
                    >
                      <span className="truncate">
                        <span className="font-mono text-xs text-[#6B6285] mr-2">{idx + 1}.</span>
                        <span className="font-medium">{entry.displayName}</span>
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-[#6D28D9] dark:text-[#C084FC]">
                        {entry.score}
                      </span>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          )}
        </div>
      )}

      {/* ACTIVE PLAYER VIEW (Mobile-First, Distraction-Free) */}
      {roomState && arenaRole === 'player' && roomState.phase !== 'ended' && (
        <Card className="max-w-2xl mx-auto space-y-5">
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#EFEAF8] dark:border-[#241D3A]">
            <div>
              <p className="text-xs font-medium text-[#6D28D9] dark:text-[#C084FC]">
                {roomState.quizTitle} {roomState.self?.teamName ? `· ${roomState.self.teamName}` : ''}
              </p>
              <p className="text-sm font-semibold">{roomState.self?.displayName}</p>
            </div>
            <div className="text-right font-mono tabular-nums">
              <p className="text-lg font-bold text-[#6D28D9] dark:text-[#C084FC]">
                {roomState.self?.score ?? 0} pts
              </p>
              <p className="text-xs text-[#6B6285] dark:text-[#988EB5]">
                {roomState.self?.rank ? `Rank #${roomState.self.rank}` : 'Ready'}
                {roomState.self?.streak ? ` · ${roomState.self.streak} streak` : ''}
              </p>
            </div>
          </div>

          {!roomState.approved ? (
            <div className="py-10 text-center space-y-2">
              <h3 className="text-lg font-bold font-display">Waiting for Teacher Approval</h3>
              <p className="text-sm text-[#5C5375] dark:text-[#A99FC4]">
                Your teacher will approve your entry shortly. Keep this screen open.
              </p>
            </div>
          ) : roomState.phase === 'lobby' ? (
            <div className="py-10 text-center space-y-2">
              <h3 className="text-xl font-bold font-display">You&apos;re in the Arena!</h3>
              <p className="text-sm text-[#5C5375] dark:text-[#A99FC4]">
                {roomState.participantCount} learner{roomState.participantCount === 1 ? '' : 's'} connected. Waiting for the host to start Question 1...
              </p>
            </div>
          ) : roomState.phase === 'question' && roomState.question ? (
            <div className="space-y-5">
              <div className="flex items-center justify-between text-xs font-mono">
                <span>Q{roomState.currentQuestionIndex + 1} / {roomState.totalQuestions}</span>
                <span className="text-base font-bold text-[#DB2777] tabular-nums">{secondsLeft}s</span>
              </div>
              <ProgressBar value={secondsLeft} max={roomState.question.timerSec || 20} />

              <h2 className="text-lg sm:text-xl font-bold font-display leading-snug">
                {roomState.question.prompt}
              </h2>

              {lockedIn ? (
                <div className="py-8 text-center rounded-xl bg-[#F5F3FF] dark:bg-[#241D3A] border border-[#DDD6FE] dark:border-[#3B2E63]">
                  <CheckCircle2 className="w-8 h-8 text-[#6D28D9] dark:text-[#C084FC] mx-auto mb-2" />
                  <p className="text-base font-bold font-display">Answer Locked In</p>
                  <p className="text-xs text-[#5C5375] dark:text-[#A99FC4] mt-1">
                    Correct answer and updated scores reveal once the timer closes.
                  </p>
                </div>
              ) : (
                <>
                  <QuestionAnswerInput
                    question={roomState.question}
                    value={draftAnswer}
                    onChange={setDraftAnswer}
                    onInstantSubmit={
                      roomState.question.type === 'multiple_choice' ||
                      roomState.question.type === 'true_false' ||
                      roomState.question.type === 'image_based' ||
                      roomState.question.type === 'diagram_based'
                        ? (ans) => handleSubmitPlayerAnswer(ans)
                        : undefined
                    }
                  />
                  {!(
                    roomState.question.type === 'multiple_choice' ||
                    roomState.question.type === 'true_false' ||
                    roomState.question.type === 'image_based' ||
                    roomState.question.type === 'diagram_based'
                  ) && (
                    <Button size="lg" className="w-full" onClick={() => handleSubmitPlayerAnswer()}>
                      Lock In Answer
                    </Button>
                  )}
                </>
              )}
            </div>
          ) : roomState.phase === 'paused' ? (
            <div className="py-10 text-center space-y-2">
              <h3 className="text-lg font-bold font-display">Game Paused by Teacher</h3>
              <p className="text-sm text-[#5C5375] dark:text-[#A99FC4]">
                Timer paused at {secondsLeft}s. Stand by for resume.
              </p>
            </div>
          ) : roomState.phase === 'reveal' ? (
            <div className="space-y-4 text-center py-4">
              <h3 className="text-xl font-bold font-display">
                {roomState.self?.lastAnswerCorrect
                  ? `Correct! +${roomState.self.lastPointsDelta ?? 0} pts`
                  : roomState.self?.lastPointsDelta
                    ? `Partial Credit: +${roomState.self.lastPointsDelta} pts`
                    : 'Not quite this time'}
              </h3>
              {revealData && (
                <div className="p-4 rounded-xl bg-[#FAF9FC] dark:bg-[#0D0B14] border border-[#E9E4F2] dark:border-[#2A2340] text-left space-y-1">
                  <p className="text-xs font-semibold text-[#059669]">
                    Correct Answer: {revealData.correctAnswers.join(' · ')}
                  </p>
                  <p className="text-sm text-[#52496B] dark:text-[#B4ABC9]">{revealData.explanation}</p>
                </div>
              )}
              <p className="text-xs text-[#6B6285] dark:text-[#988EB5]">
                Waiting for host to advance to the next question...
              </p>
            </div>
          ) : null}
        </Card>
      )}

      {/* TOP-THREE PODIUM & FINAL RESULTS */}
      {roomState && roomState.phase === 'ended' && (
        <Card className="max-w-3xl mx-auto text-center space-y-6">
          <div>
            <Trophy className="w-10 h-10 text-[#D97706] mx-auto mb-2" />
            <p className="text-xs font-semibold text-[#6D28D9] dark:text-[#C084FC]">
              Session Complete · {roomState.quizTitle}
            </p>
            <h2 className="mt-1 text-2xl sm:text-3xl font-extrabold font-display">Top-Three Podium</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            {[1, 0, 2].map((rankIdx) => {
              const player = roomState.leaderboard[rankIdx];
              if (!player) return <div key={rankIdx} className="hidden sm:block" />;
              const isFirst = rankIdx === 0;
              return (
                <div
                  key={player.participantId}
                  className={`rounded-2xl p-5 border ${
                    isFirst
                      ? 'bg-gradient-to-b from-[#6D28D9] to-[#DB2777] text-white border-transparent sm:py-8'
                      : 'bg-[#FAF9FC] dark:bg-[#0D0B14] border-[#E9E4F2] dark:border-[#2A2340]'
                  }`}
                >
                  <p className={`text-xs font-mono font-bold ${isFirst ? 'text-white/85' : 'text-[#6D28D9] dark:text-[#C084FC]'}`}>
                    #{rankIdx + 1} Place
                  </p>
                  <p className="mt-1 text-lg font-bold font-display truncate">{player.displayName}</p>
                  <p className={`mt-2 text-2xl font-extrabold font-mono tabular-nums ${isFirst ? 'text-white' : 'text-[#171226] dark:text-white'}`}>
                    {player.score}
                  </p>
                  <p className={`text-xs mt-0.5 ${isFirst ? 'text-white/80' : 'text-[#6B6285] dark:text-[#988EB5]'}`}>
                    {player.correctCount} correct
                  </p>
                </div>
              );
            })}
          </div>

          <div className="pt-2 flex justify-center">
            <Button onClick={exitSession}>Back to Live Arena</Button>
          </div>
        </Card>
      )}
    </div>
  );
}
