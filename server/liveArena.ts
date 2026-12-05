import crypto from 'node:crypto';
import type { Server as HttpServer } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import QRCode from 'qrcode';
import { evaluateSingleQuestion, sanitizeQuestionsForStudent } from './grading.ts';
import type {
  LiveLeaderboardEntry,
  LiveTeamStanding,
  QuizQuestion,
  StudentQuestion,
} from '../src/types/eduquizz.ts';

export const MAX_LIVE_PARTICIPANTS = 200;
const SESSION_IDLE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const TEAM_NAMES = ['Team Mara', 'Team Rift', 'Team Amboseli', 'Team Serengeti'];

type SessionPhase = 'lobby' | 'question' | 'paused' | 'reveal' | 'ended';

interface LiveParticipant {
  participantId: string;
  reconnectToken: string;
  userId?: string;
  isGuest: boolean;
  displayName: string;
  teamName?: string;
  score: number;
  streak: number;
  correctCount: number;
  totalAnswered: number;
  approved: boolean;
  connected: boolean;
  ws: WebSocket | null;
  submittedQuestions: Set<number>;
  lastAnswerCorrect?: boolean;
  lastPointsDelta?: number;
}

interface LiveSession {
  sessionId: string;
  pin: string;
  hostId: string;
  hostName: string;
  hostToken: string;
  hostWs: WebSocket | null;
  quizId: string;
  quizTitle: string;
  grade: string;
  learningArea: string;
  mode: 'individual' | 'team';
  requireApproval: boolean;
  speedBonusEnabled: boolean;
  questions: QuizQuestion[];
  sanitizedQuestions: StudentQuestion[];
  phase: SessionPhase;
  currentQuestionIndex: number;
  questionStartedAt: number | null;
  questionDeadlineAt: number | null;
  remainingMsWhenPaused: number | null;
  timerHandle: ReturnType<typeof setTimeout> | null;
  participants: Map<string, LiveParticipant>;
  questionResponseCounts: Map<number, number>;
  createdAt: number;
  lastActivityAt: number;
}

const sessionsById = new Map<string, LiveSession>();
const sessionsByPin = new Map<string, LiveSession>();

function generateUniquePin(): string {
  for (let attempt = 0; attempt < 50; attempt++) {
    const pin = String(crypto.randomInt(100000, 999999));
    if (!sessionsByPin.has(pin)) {
      return pin;
    }
  }
  return String(crypto.randomInt(100000, 999999));
}

function sendJson(ws: WebSocket | null, payload: Record<string, unknown>): void {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function getLeaderboard(session: LiveSession): LiveLeaderboardEntry[] {
  return [...session.participants.values()]
    .filter((p) => p.approved)
    .sort((a, b) => b.score - a.score || b.correctCount - a.correctCount || a.displayName.localeCompare(b.displayName))
    .map((p) => ({
      participantId: p.participantId,
      displayName: p.displayName,
      teamName: p.teamName,
      score: p.score,
      streak: p.streak,
      correctCount: p.correctCount,
      connected: p.connected,
      approved: p.approved,
    }));
}

function getAllParticipantsForHost(session: LiveSession): LiveLeaderboardEntry[] {
  return [...session.participants.values()]
    .sort((a, b) => b.score - a.score || a.displayName.localeCompare(b.displayName))
    .map((p) => ({
      participantId: p.participantId,
      displayName: p.displayName,
      teamName: p.teamName,
      score: p.score,
      streak: p.streak,
      correctCount: p.correctCount,
      connected: p.connected,
      approved: p.approved,
    }));
}

function getTeamStandings(session: LiveSession): LiveTeamStanding[] {
  if (session.mode !== 'team') return [];
  const totals = new Map<string, { score: number; memberCount: number }>();
  for (const p of session.participants.values()) {
    if (!p.approved) continue;
    const team = p.teamName || TEAM_NAMES[0];
    const current = totals.get(team) || { score: 0, memberCount: 0 };
    current.score += p.score;
    current.memberCount += 1;
    totals.set(team, current);
  }
  return [...totals.entries()]
    .map(([teamName, data]) => ({ teamName, score: data.score, memberCount: data.memberCount }))
    .sort((a, b) => b.score - a.score);
}

function broadcastToParticipants(session: LiveSession, payload: Record<string, unknown>): void {
  for (const participant of session.participants.values()) {
    if (participant.approved) {
      sendJson(participant.ws, payload);
    }
  }
}

function broadcastRoomState(session: LiveSession): void {
  const leaderboard = getLeaderboard(session);
  const teams = getTeamStandings(session);
  const responseCount = session.questionResponseCounts.get(session.currentQuestionIndex) || 0;

  sendJson(session.hostWs, {
    type: 'session:state',
    sessionId: session.sessionId,
    pin: session.pin,
    quizTitle: session.quizTitle,
    mode: session.mode,
    phase: session.phase,
    currentQuestionIndex: session.currentQuestionIndex,
    totalQuestions: session.questions.length,
    question:
      session.currentQuestionIndex >= 0 && session.currentQuestionIndex < session.sanitizedQuestions.length
        ? session.sanitizedQuestions[session.currentQuestionIndex]
        : null,
    questionDeadlineAt: session.questionDeadlineAt,
    remainingMs: session.questionDeadlineAt ? Math.max(0, session.questionDeadlineAt - Date.now()) : session.remainingMsWhenPaused,
    serverNow: Date.now(),
    responseCount,
    participantCount: leaderboard.length,
    participants: getAllParticipantsForHost(session),
    leaderboard: leaderboard.slice(0, 15),
    teams,
    maxParticipants: MAX_LIVE_PARTICIPANTS,
  });

  for (const participant of session.participants.values()) {
    if (!participant.ws || participant.ws.readyState !== WebSocket.OPEN) continue;
    const rankIndex = leaderboard.findIndex((entry) => entry.participantId === participant.participantId);
    sendJson(participant.ws, {
      type: 'session:state',
      sessionId: session.sessionId,
      pin: session.pin,
      quizTitle: session.quizTitle,
      mode: session.mode,
      phase: session.phase,
      approved: participant.approved,
      currentQuestionIndex: session.currentQuestionIndex,
      totalQuestions: session.questions.length,
      question:
        participant.approved &&
        (session.phase === 'question' || session.phase === 'paused' || session.phase === 'reveal') &&
        session.currentQuestionIndex >= 0 &&
        session.currentQuestionIndex < session.sanitizedQuestions.length
          ? session.sanitizedQuestions[session.currentQuestionIndex]
          : null,
      questionDeadlineAt: session.questionDeadlineAt,
      remainingMs: session.questionDeadlineAt ? Math.max(0, session.questionDeadlineAt - Date.now()) : session.remainingMsWhenPaused,
      serverNow: Date.now(),
      hasAnsweredCurrent: participant.submittedQuestions.has(session.currentQuestionIndex),
      self: {
        participantId: participant.participantId,
        displayName: participant.displayName,
        teamName: participant.teamName,
        score: participant.score,
        streak: participant.streak,
        rank: rankIndex >= 0 ? rankIndex + 1 : null,
        lastAnswerCorrect: participant.lastAnswerCorrect,
        lastPointsDelta: participant.lastPointsDelta,
      },
      leaderboard: leaderboard.slice(0, 10),
      teams,
      participantCount: leaderboard.length,
    });
  }
}

function clearSessionTimer(session: LiveSession): void {
  if (session.timerHandle) {
    clearTimeout(session.timerHandle);
    session.timerHandle = null;
  }
}

function revealCurrentQuestion(session: LiveSession): void {
  clearSessionTimer(session);
  session.phase = 'reveal';
  session.questionDeadlineAt = null;
  session.remainingMsWhenPaused = 0;
  session.lastActivityAt = Date.now();

  const currentQ = session.questions[session.currentQuestionIndex];
  const leaderboard = getLeaderboard(session);
  const teams = getTeamStandings(session);
  const revealPayload = {
    type: 'question:reveal',
    questionIndex: session.currentQuestionIndex,
    correctAnswers:
      currentQ.type === 'matching' && currentQ.matchingPairs
        ? currentQ.matchingPairs.map((p) => `${p.left} => ${p.right}`)
        : currentQ.correctAnswers,
    explanation: currentQ.explanation,
    leaderboard: leaderboard.slice(0, 15),
    teams,
    podium: leaderboard.slice(0, 3),
  };

  sendJson(session.hostWs, revealPayload);
  broadcastToParticipants(session, revealPayload);
  broadcastRoomState(session);
}

function launchQuestionAtIndex(session: LiveSession, index: number): void {
  clearSessionTimer(session);
  if (index >= session.questions.length) {
    endLiveSession(session);
    return;
  }

  session.currentQuestionIndex = index;
  session.phase = 'question';
  const q = session.questions[index];
  const durationMs = Math.max(5, Math.min(180, Number(q.timerSec) || 20)) * 1000;
  session.questionStartedAt = Date.now();
  session.questionDeadlineAt = session.questionStartedAt + durationMs;
  session.remainingMsWhenPaused = null;
  session.questionResponseCounts.set(index, 0);
  session.lastActivityAt = Date.now();

  for (const p of session.participants.values()) {
    p.lastAnswerCorrect = undefined;
    p.lastPointsDelta = 0;
  }

  session.timerHandle = setTimeout(() => {
    if (session.phase === 'question' && session.currentQuestionIndex === index) {
      revealCurrentQuestion(session);
    }
  }, durationMs);

  broadcastRoomState(session);
}

function endLiveSession(session: LiveSession): void {
  clearSessionTimer(session);
  session.phase = 'ended';
  session.questionDeadlineAt = null;
  session.remainingMsWhenPaused = null;
  session.lastActivityAt = Date.now();

  const leaderboard = getLeaderboard(session);
  const teams = getTeamStandings(session);

  let totalCorrect = 0;
  let totalAnswered = 0;
  for (const p of session.participants.values()) {
    totalCorrect += p.correctCount;
    totalAnswered += p.totalAnswered;
  }
  const averageAccuracy = totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0;

  const endPayload = {
    type: 'session:ended',
    sessionId: session.sessionId,
    pin: session.pin,
    quizId: session.quizId,
    quizTitle: session.quizTitle,
    mode: session.mode,
    participantCount: leaderboard.length,
    averageAccuracy,
    podium: leaderboard.slice(0, 3),
    leaderboard,
    teams,
  };

  sendJson(session.hostWs, endPayload);
  broadcastToParticipants(session, endPayload);
}

/**
 * Creates a new authoritative live multiplayer quiz session with unique 6-digit PIN and QR code.
 */
export async function createLiveSession(params: {
  hostId: string;
  hostName: string;
  quizId: string;
  quizTitle: string;
  grade: string;
  learningArea: string;
  mode: 'individual' | 'team';
  requireApproval?: boolean;
  speedBonusEnabled?: boolean;
  questions: QuizQuestion[];
  appOrigin: string;
}) {
  if (!Array.isArray(params.questions) || params.questions.length === 0) {
    throw new Error('Cannot host a live session with zero questions.');
  }

  const sessionId = `live_${crypto.randomBytes(6).toString('hex')}`;
  const pin = generateUniquePin();
  const hostToken = crypto.randomBytes(24).toString('hex');
  const sanitizedQuestions = sanitizeQuestionsForStudent(params.questions, {
    randomizeQuestions: false,
    randomizeAnswers: false,
  });

  const session: LiveSession = {
    sessionId,
    pin,
    hostId: params.hostId,
    hostName: params.hostName,
    hostToken,
    hostWs: null,
    quizId: params.quizId,
    quizTitle: params.quizTitle,
    grade: params.grade,
    learningArea: params.learningArea,
    mode: params.mode === 'team' ? 'team' : 'individual',
    requireApproval: Boolean(params.requireApproval),
    speedBonusEnabled: params.speedBonusEnabled !== false,
    questions: params.questions.slice(0, 50),
    sanitizedQuestions,
    phase: 'lobby',
    currentQuestionIndex: -1,
    questionStartedAt: null,
    questionDeadlineAt: null,
    remainingMsWhenPaused: null,
    timerHandle: null,
    participants: new Map(),
    questionResponseCounts: new Map(),
    createdAt: Date.now(),
    lastActivityAt: Date.now(),
  };

  sessionsById.set(sessionId, session);
  sessionsByPin.set(pin, session);

  const joinUrl = `${params.appOrigin.replace(/\/$/, '')}/?pin=${pin}`;
  const qrDataUrl = await QRCode.toDataURL(joinUrl, {
    width: 240,
    margin: 2,
    color: { dark: '#171226', light: '#FFFFFF' },
  });

  return {
    sessionId,
    pin,
    hostToken,
    joinUrl,
    qrDataUrl,
    mode: session.mode,
    questionCount: session.questions.length,
    maxParticipants: MAX_LIVE_PARTICIPANTS,
  };
}

export function getPublicSessionCheck(pin: string) {
  const session = sessionsByPin.get(pin.trim());
  if (!session || session.phase === 'ended') {
    return null;
  }
  return {
    sessionId: session.sessionId,
    pin: session.pin,
    quizTitle: session.quizTitle,
    hostName: session.hostName,
    grade: session.grade,
    learningArea: session.learningArea,
    mode: session.mode,
    phase: session.phase,
    participantCount: session.participants.size,
    maxParticipants: MAX_LIVE_PARTICIPANTS,
    requireApproval: session.requireApproval,
  };
}

export function listActiveSessionsForAdmin() {
  return [...sessionsById.values()]
    .filter((s) => s.phase !== 'ended')
    .map((s) => ({
      sessionId: s.sessionId,
      pin: s.pin,
      quizTitle: s.quizTitle,
      hostName: s.hostName,
      grade: s.grade,
      learningArea: s.learningArea,
      mode: s.mode,
      phase: s.phase,
      participantCount: s.participants.size,
      maxParticipants: MAX_LIVE_PARTICIPANTS,
      currentQuestionIndex: s.currentQuestionIndex,
      totalQuestions: s.questions.length,
      createdAt: s.createdAt,
    }));
}

/**
 * Attaches the real WebSocket server to the HTTP server on port 3000 at path `/ws/live`.
 */
export function attachLiveArenaWebSocket(httpServer: HttpServer): WebSocketServer {
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (request, socket, head) => {
    const pathname = new URL(request.url || '/', 'http://localhost').pathname;
    if (pathname === '/ws/live') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
  });

  // Clean up expired / idle sessions every 60 seconds
  setInterval(() => {
    const now = Date.now();
    for (const [id, session] of sessionsById.entries()) {
      const ttl = session.phase === 'ended' ? 5 * 60 * 1000 : SESSION_IDLE_TTL_MS;
      if (now - session.lastActivityAt > ttl) {
        clearSessionTimer(session);
        sessionsById.delete(id);
        sessionsByPin.delete(session.pin);
      }
    }
  }, 60_000).unref();

  wss.on('connection', (ws: WebSocket) => {
    let boundSession: LiveSession | null = null;
    let boundRole: 'host' | 'participant' | null = null;
    let boundParticipantId: string | null = null;

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        sendJson(ws, { type: 'error', code: 'INVALID_JSON', message: 'Malformed message.' });
        return;
      }

      const eventType = String(msg.type || '');

      // 1. Host attaches to session
      if (eventType === 'host:attach') {
        const session = sessionsById.get(String(msg.sessionId || ''));
        if (!session || session.hostToken !== String(msg.hostToken || '')) {
          sendJson(ws, { type: 'error', code: 'UNAUTHORIZED_HOST', message: 'Invalid host credentials.' });
          return;
        }
        boundSession = session;
        boundRole = 'host';
        session.hostWs = ws;
        session.lastActivityAt = Date.now();
        broadcastRoomState(session);
        return;
      }

      // 2. Student or Guest joins by PIN (or reconnects via reconnectToken)
      if (eventType === 'player:join') {
        const pin = String(msg.pin || '').trim();
        const session = sessionsByPin.get(pin);
        if (!session) {
          sendJson(ws, { type: 'error', code: 'SESSION_NOT_FOUND', message: 'No active live session found for that PIN.' });
          return;
        }
        if (session.phase === 'ended') {
          sendJson(ws, { type: 'error', code: 'SESSION_ENDED', message: 'This live session has already ended.' });
          return;
        }

        // Reconnection path
        const incomingToken = String(msg.reconnectToken || '');
        if (incomingToken) {
          for (const existing of session.participants.values()) {
            if (existing.reconnectToken === incomingToken) {
              existing.ws = ws;
              existing.connected = true;
              boundSession = session;
              boundRole = 'participant';
              boundParticipantId = existing.participantId;
              session.lastActivityAt = Date.now();
              sendJson(ws, {
                type: 'player:joined',
                reconnected: true,
                participantId: existing.participantId,
                reconnectToken: existing.reconnectToken,
                displayName: existing.displayName,
                teamName: existing.teamName,
                approved: existing.approved,
              });
              broadcastRoomState(session);
              return;
            }
          }
        }

        // Enforce strict 50-participant server limit
        if (session.participants.size >= MAX_LIVE_PARTICIPANTS) {
          sendJson(ws, {
            type: 'error',
            code: 'MAX_PARTICIPANTS_REACHED',
            message: `This live session has reached the maximum of ${MAX_LIVE_PARTICIPANTS} participants.`,
          });
          return;
        }

        const rawName = String(msg.displayName || '').trim().slice(0, 32);
        if (rawName.length < 2) {
          sendJson(ws, { type: 'error', code: 'INVALID_NAME', message: 'Please enter a display name (2–32 characters).' });
          return;
        }

        const participantId = `p_${crypto.randomBytes(6).toString('hex')}`;
        const reconnectToken = crypto.randomBytes(16).toString('hex');
        const teamName =
          session.mode === 'team'
            ? TEAM_NAMES[session.participants.size % TEAM_NAMES.length]
            : undefined;

        const participant: LiveParticipant = {
          participantId,
          reconnectToken,
          userId: msg.userId ? String(msg.userId) : undefined,
          isGuest: !msg.userId,
          displayName: rawName,
          teamName,
          score: 0,
          streak: 0,
          correctCount: 0,
          totalAnswered: 0,
          approved: !session.requireApproval,
          connected: true,
          ws,
          submittedQuestions: new Set(),
        };

        session.participants.set(participantId, participant);
        session.lastActivityAt = Date.now();
        boundSession = session;
        boundRole = 'participant';
        boundParticipantId = participantId;

        sendJson(ws, {
          type: 'player:joined',
          reconnected: false,
          participantId,
          reconnectToken,
          displayName: participant.displayName,
          teamName: participant.teamName,
          approved: participant.approved,
        });
        broadcastRoomState(session);
        return;
      }

      // 3. Host Controls (Strictly authenticated via boundRole === 'host')
      if (boundRole === 'host' && boundSession) {
        boundSession.lastActivityAt = Date.now();

        if (eventType === 'host:approve') {
          const target = boundSession.participants.get(String(msg.participantId || ''));
          if (target) {
            target.approved = true;
            sendJson(target.ws, { type: 'player:approved', approved: true });
            broadcastRoomState(boundSession);
          }
          return;
        }

        if (eventType === 'host:remove') {
          const targetId = String(msg.participantId || '');
          const target = boundSession.participants.get(targetId);
          if (target) {
            sendJson(target.ws, { type: 'player:removed', message: 'Removed from session by host.' });
            target.ws?.close();
            boundSession.participants.delete(targetId);
            broadcastRoomState(boundSession);
          }
          return;
        }

        if (eventType === 'host:start') {
          if (boundSession.phase === 'lobby') {
            launchQuestionAtIndex(boundSession, 0);
          }
          return;
        }

        if (eventType === 'host:pause') {
          if (boundSession.phase === 'question' && boundSession.questionDeadlineAt) {
            clearSessionTimer(boundSession);
            boundSession.remainingMsWhenPaused = Math.max(1000, boundSession.questionDeadlineAt - Date.now());
            boundSession.questionDeadlineAt = null;
            boundSession.phase = 'paused';
            broadcastRoomState(boundSession);
          }
          return;
        }

        if (eventType === 'host:resume') {
          if (boundSession.phase === 'paused' && boundSession.remainingMsWhenPaused) {
            const remaining = boundSession.remainingMsWhenPaused;
            const qIndex = boundSession.currentQuestionIndex;
            boundSession.phase = 'question';
            boundSession.questionDeadlineAt = Date.now() + remaining;
            boundSession.remainingMsWhenPaused = null;
            boundSession.timerHandle = setTimeout(() => {
              if (boundSession && boundSession.phase === 'question' && boundSession.currentQuestionIndex === qIndex) {
                revealCurrentQuestion(boundSession);
              }
            }, remaining);
            broadcastRoomState(boundSession);
          }
          return;
        }

        if (eventType === 'host:reveal') {
          if (boundSession.phase === 'question' || boundSession.phase === 'paused') {
            revealCurrentQuestion(boundSession);
          }
          return;
        }

        if (eventType === 'host:next') {
          if (boundSession.phase === 'reveal' || boundSession.phase === 'question' || boundSession.phase === 'paused') {
            launchQuestionAtIndex(boundSession, boundSession.currentQuestionIndex + 1);
          }
          return;
        }

        if (eventType === 'host:end') {
          endLiveSession(boundSession);
          return;
        }
      }

      // 4. Player Answer Submission (Server-authoritative validation, timing & scoring)
      if (eventType === 'player:answer' && boundRole === 'participant' && boundSession && boundParticipantId) {
        const participant = boundSession.participants.get(boundParticipantId);
        if (!participant || !participant.approved) {
          sendJson(ws, { type: 'error', code: 'NOT_APPROVED', message: 'Waiting for host approval.' });
          return;
        }

        const qIdx = boundSession.currentQuestionIndex;
        if (boundSession.phase !== 'question' || qIdx < 0) {
          sendJson(ws, { type: 'error', code: 'QUESTION_CLOSED', message: 'Question is not accepting answers.' });
          return;
        }

        const now = Date.now();
        if (boundSession.questionDeadlineAt && now > boundSession.questionDeadlineAt + 250) {
          sendJson(ws, { type: 'error', code: 'QUESTION_CLOSED', message: 'Time has expired for this question.' });
          return;
        }

        // Prevent duplicate submissions per question
        if (participant.submittedQuestions.has(qIdx)) {
          sendJson(ws, { type: 'error', code: 'DUPLICATE_SUBMISSION', message: 'Answer already submitted for this question.' });
          return;
        }

        const question = boundSession.questions[qIdx];
        const submittedAnswers = Array.isArray(msg.answers) ? msg.answers.map(String) : [String(msg.answer || '')];

        participant.submittedQuestions.add(qIdx);
        participant.totalAnswered += 1;
        boundSession.lastActivityAt = now;

        const evaluation = evaluateSingleQuestion(question, submittedAnswers, false);
        let earned = 0;

        if (evaluation.isCorrect) {
          participant.correctCount += 1;
          participant.streak += 1;

          // Balanced scoring: 70% accuracy base + up to 30% speed bonus + streak bonus
          const basePoints = Math.max(100, Number(question.points) || 100);
          let speedBonus = 0;
          if (boundSession.speedBonusEnabled && boundSession.questionStartedAt && boundSession.questionDeadlineAt) {
            const totalDuration = Math.max(1000, boundSession.questionDeadlineAt - boundSession.questionStartedAt);
            const remaining = Math.max(0, boundSession.questionDeadlineAt - now);
            const ratio = Math.min(1, remaining / totalDuration);
            speedBonus = Math.round(basePoints * 0.3 * ratio);
          }
          const streakBonus = Math.min((participant.streak - 1) * 25, 100);
          earned = basePoints + speedBonus + streakBonus;
          participant.score += earned;
          participant.lastAnswerCorrect = true;
          participant.lastPointsDelta = earned;
        } else if (evaluation.pointsEarned > 0) {
          // Partial credit on matching / multi-select
          earned = evaluation.pointsEarned;
          participant.score += earned;
          participant.streak = 0;
          participant.lastAnswerCorrect = false;
          participant.lastPointsDelta = earned;
        } else {
          participant.streak = 0;
          participant.lastAnswerCorrect = false;
          participant.lastPointsDelta = 0;
        }

        const newCount = (boundSession.questionResponseCounts.get(qIdx) || 0) + 1;
        boundSession.questionResponseCounts.set(qIdx, newCount);

        // Acknowledge receipt WITHOUT revealing the correct answer before question closes
        sendJson(ws, {
          type: 'answer:accepted',
          questionIndex: qIdx,
          lockedIn: true,
        });

        // Update host counter immediately
        sendJson(boundSession.hostWs, {
          type: 'host:response_count',
          questionIndex: qIdx,
          responseCount: newCount,
          participantCount: [...boundSession.participants.values()].filter((p) => p.approved).length,
        });

        // Auto-reveal if every connected approved participant has answered
        const activeApproved = [...boundSession.participants.values()].filter((p) => p.approved && p.connected);
        if (activeApproved.length > 0 && activeApproved.every((p) => p.submittedQuestions.has(qIdx))) {
          revealCurrentQuestion(boundSession);
        }
      }
    });

    ws.on('close', () => {
      if (!boundSession) return;
      if (boundRole === 'host' && boundSession.hostWs === ws) {
        boundSession.hostWs = null;
      } else if (boundRole === 'participant' && boundParticipantId) {
        const participant = boundSession.participants.get(boundParticipantId);
        if (participant && participant.ws === ws) {
          participant.connected = false;
          participant.ws = null;
          broadcastRoomState(boundSession);
        }
      }
    });
  });

  return wss;
}
