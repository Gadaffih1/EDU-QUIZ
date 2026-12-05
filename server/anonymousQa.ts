import crypto from 'node:crypto';
import type { Express } from 'express';
import type { Server as HttpServer } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import QRCode from 'qrcode';
import {
  createRateLimiter,
  requireAuth,
  type AuthenticatedRequest,
} from './authMiddleware.ts';
import {
  dbAddAnonymousResponse,
  dbCreateAnonymousSession,
  dbDeleteAnonymousResponse,
  dbFindAnonymousSessionByCode,
  dbGetAnonymousSessionById,
  dbListAnonymousResponses,
  dbListAnonymousSessionsByHost,
  dbUpdateAnonymousSession,
  dbFindAssignmentBySharePin,
} from './talksasaDb.ts';
import { getPublicSessionCheck } from './liveArena.ts';
import type {
  AnonymousQaPublicState,
  AnonymousQaSession,
  AnonymousQuestionType,
  AnonymousResponseItem,
} from '../src/types/eduquizz.ts';

interface AnonRoomRuntime {
  sessionId: string;
  code: string;
  hostTokens: Set<string>;
  hostSockets: Set<WebSocket>;
  participantSockets: Set<WebSocket>;
  /** Ephemeral in-memory hashes of per-device nonces per questionIndex (never persisted, zero PII) */
  submittedNonces: Map<number, Set<string>>;
}

const roomsBySessionId = new Map<string, AnonRoomRuntime>();
const roomsByCode = new Map<string, AnonRoomRuntime>();

function getOrCreateRoom(session: AnonymousQaSession): AnonRoomRuntime {
  let room = roomsBySessionId.get(session.id);
  if (!room) {
    room = {
      sessionId: session.id,
      code: session.code,
      hostTokens: new Set<string>(),
      hostSockets: new Set<WebSocket>(),
      participantSockets: new Set<WebSocket>(),
      submittedNonces: new Map<number, Set<string>>(),
    };
    roomsBySessionId.set(session.id, room);
    roomsByCode.set(session.code, room);
  }
  return room;
}

function issueHostToken(room: AnonRoomRuntime): string {
  const token = crypto.randomBytes(24).toString('hex');
  room.hostTokens.add(token);
  if (room.hostTokens.size > 12) {
    const oldest = room.hostTokens.values().next().value;
    if (oldest) room.hostTokens.delete(oldest);
  }
  return token;
}

function verifyHostToken(room: AnonRoomRuntime, candidate: string): boolean {
  if (!candidate || candidate.length < 16) return false;
  const candidateBuf = Buffer.from(candidate);
  for (const valid of room.hostTokens) {
    const validBuf = Buffer.from(valid);
    if (validBuf.length === candidateBuf.length && crypto.timingSafeEqual(validBuf, candidateBuf)) {
      return true;
    }
  }
  return false;
}

function sendJson(ws: WebSocket, payload: Record<string, unknown>): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function sanitizeCode(raw: unknown): string {
  return String(raw || '').replace(/\D/g, '').slice(0, 6);
}

async function generateUniqueAnonCode(): Promise<string> {
  for (let attempt = 0; attempt < 60; attempt++) {
    const code = String(crypto.randomInt(100000, 999999));
    if (roomsByCode.has(code)) continue;
    if (getPublicSessionCheck(code)) continue;
    const [existingAnon, existingAssign] = await Promise.all([
      dbFindAnonymousSessionByCode(code),
      dbFindAssignmentBySharePin(code),
    ]);
    if (!existingAnon && !existingAssign) {
      return code;
    }
  }
  return String(crypto.randomInt(100000, 999999));
}

function buildPublicState(
  session: AnonymousQaSession,
  responses: AnonymousResponseItem[],
  connectedCount: number,
  isHostView: boolean
): AnonymousQaPublicState {
  return {
    sessionId: session.id,
    code: session.code,
    questionPrompt: session.questionPrompt,
    questionType: session.questionType,
    options: session.options,
    questionIndex: session.questionIndex,
    grade: session.grade || '',
    learningArea: session.learningArea || '',
    acceptingResponses: session.acceptingResponses,
    allowMultipleResponses: session.allowMultipleResponses,
    shareResponsesWithParticipants: session.shareResponsesWithParticipants,
    status: session.status,
    responseCount: responses.length,
    connectedCount,
    responses: isHostView || session.shareResponsesWithParticipants ? responses : [],
  };
}

function broadcastPresence(room: AnonRoomRuntime): void {
  const connectedCount = room.participantSockets.size;
  const payload = {
    type: 'anon:presence',
    sessionId: room.sessionId,
    connectedCount,
  };
  for (const ws of room.hostSockets) sendJson(ws, payload);
  for (const ws of room.participantSockets) sendJson(ws, payload);
}

async function broadcastQuestionUpdated(session: AnonymousQaSession): Promise<void> {
  const room = getOrCreateRoom(session);
  const responses = await dbListAnonymousResponses(session.id, session.questionIndex);
  const connectedCount = room.participantSockets.size;

  const hostPayload = {
    type: 'anon:question_updated',
    state: buildPublicState(session, responses, connectedCount, true),
  };
  const participantPayload = {
    type: 'anon:question_updated',
    state: buildPublicState(session, responses, connectedCount, false),
  };

  for (const ws of room.hostSockets) sendJson(ws, hostPayload);
  for (const ws of room.participantSockets) sendJson(ws, participantPayload);
}

function broadcastResponseCreated(
  session: AnonymousQaSession,
  response: AnonymousResponseItem,
  totalCount: number
): void {
  const room = getOrCreateRoom(session);
  const fullPayload = {
    type: 'anon:response_created',
    sessionId: session.id,
    questionIndex: session.questionIndex,
    response,
    responseCount: totalCount,
  };
  const countOnlyPayload = {
    type: 'anon:response_count',
    sessionId: session.id,
    questionIndex: session.questionIndex,
    responseCount: totalCount,
  };

  for (const ws of room.hostSockets) sendJson(ws, fullPayload);
  for (const ws of room.participantSockets) {
    sendJson(ws, session.shareResponsesWithParticipants ? fullPayload : countOnlyPayload);
  }
}

function broadcastResponseRemoved(
  session: AnonymousQaSession,
  responseId: string,
  totalCount: number
): void {
  const room = getOrCreateRoom(session);
  const payload = {
    type: 'anon:response_removed',
    sessionId: session.id,
    responseId,
    responseCount: totalCount,
  };
  for (const ws of room.hostSockets) sendJson(ws, payload);
  for (const ws of room.participantSockets) sendJson(ws, payload);
}

function canHostAnonymousQa(req: AuthenticatedRequest): boolean {
  const role = req.user?.role;
  return role === 'teacher' || role === 'admin' || role === 'reviewer';
}

function validateQuestionInput(body: Record<string, unknown>): {
  questionPrompt: string;
  questionType: AnonymousQuestionType;
  options: string[];
} | { error: string } {
  const questionPrompt = String(body.questionPrompt || '').trim();
  if (questionPrompt.length < 3 || questionPrompt.length > 400) {
    return { error: 'Enter a question between 3 and 400 characters.' };
  }
  const questionType: AnonymousQuestionType = body.questionType === 'choice' ? 'choice' : 'open';
  let options: string[] = [];
  if (questionType === 'choice') {
    const rawOptions = Array.isArray(body.options) ? body.options : [];
    options = rawOptions
      .map((item) => String(item || '').trim().slice(0, 140))
      .filter((item) => item.length > 0);
    // Deduplicate options preserving order
    options = Array.from(new Set(options)).slice(0, 6);
    if (options.length < 2) {
      return { error: 'Add at least 2 distinct answer choices for an anonymous poll.' };
    }
  }
  return { questionPrompt, questionType, options };
}

/**
 * Attaches the real WebSocket server for Anonymous Q&A rooms on `/ws/anon`.
 */
export function attachAnonymousQaWebSocket(httpServer: HttpServer): WebSocketServer {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 8 * 1024 });

  httpServer.on('upgrade', (request, socket, head) => {
    const pathname = new URL(request.url || '/', 'http://localhost').pathname;
    if (pathname === '/ws/anon') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
  });

  wss.on('connection', (ws: WebSocket) => {
    let boundRoom: AnonRoomRuntime | null = null;
    let boundRole: 'host' | 'participant' | null = null;

    ws.on('message', async (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        sendJson(ws, { type: 'error', message: 'Malformed real-time message.' });
        return;
      }

      const eventType = String(msg.type || '');

      if (eventType === 'anon:host_attach') {
        const sessionId = String(msg.sessionId || '').trim();
        const hostToken = String(msg.hostToken || '').trim();
        const session = await dbGetAnonymousSessionById(sessionId);
        if (!session) {
          sendJson(ws, { type: 'error', message: 'Anonymous Q&A session not found.' });
          return;
        }
        const room = getOrCreateRoom(session);
        if (!verifyHostToken(room, hostToken)) {
          sendJson(ws, { type: 'error', message: 'Unauthorized host connection.' });
          return;
        }
        if (boundRoom && boundRole === 'host') boundRoom.hostSockets.delete(ws);
        if (boundRoom && boundRole === 'participant') boundRoom.participantSockets.delete(ws);
        boundRoom = room;
        boundRole = 'host';
        room.hostSockets.add(ws);

        const responses = await dbListAnonymousResponses(session.id, session.questionIndex);
        sendJson(ws, {
          type: 'anon:state',
          state: buildPublicState(session, responses, room.participantSockets.size, true),
        });
        return;
      }

      if (eventType === 'anon:join') {
        const code = sanitizeCode(msg.code);
        if (code.length < 4) {
          sendJson(ws, { type: 'error', message: 'Enter a valid 6-digit question code.' });
          return;
        }
        const session = await dbFindAnonymousSessionByCode(code);
        if (!session) {
          sendJson(ws, { type: 'error', message: 'No anonymous question found for that code.' });
          return;
        }
        const room = getOrCreateRoom(session);
        if (boundRoom && boundRole === 'participant') {
          boundRoom.participantSockets.delete(ws);
          broadcastPresence(boundRoom);
        }
        boundRoom = room;
        boundRole = 'participant';
        room.participantSockets.add(ws);

        const responses = await dbListAnonymousResponses(session.id, session.questionIndex);
        sendJson(ws, {
          type: 'anon:state',
          state: buildPublicState(session, responses, room.participantSockets.size, false),
        });
        broadcastPresence(room);
      }
    });

    ws.on('close', () => {
      if (!boundRoom) return;
      if (boundRole === 'host') {
        boundRoom.hostSockets.delete(ws);
      } else if (boundRole === 'participant') {
        boundRoom.participantSockets.delete(ws);
        broadcastPresence(boundRoom);
      }
    });
  });

  return wss;
}

/**
 * Mounts HTTP API endpoints for hosting and anonymously responding to questions.
 */
export function attachAnonymousQaRoutes(app: Express): void {
  const publicLookupLimiter = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 60,
    keyPrefix: 'anon_lookup',
  });
  const publicRespondLimiter = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 25,
    keyPrefix: 'anon_respond',
  });

  // 1. Teacher/Admin creates and launches a new anonymous question session
  app.post('/api/anon/sessions', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      if (!canHostAnonymousQa(req)) {
        res.status(403).json({ error: 'Teacher or administrator access is required to host anonymous questions.' });
        return;
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const validated = validateQuestionInput(body);
      if ('error' in validated) {
        res.status(400).json({ error: validated.error });
        return;
      }

      const code = await generateUniqueAnonCode();
      const id = `anon_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
      const created = await dbCreateAnonymousSession({
        id,
        code,
        hostId: req.user!.uid,
        hostName: req.user!.displayName || req.user!.email || 'EduQuiz Teacher',
        questionPrompt: validated.questionPrompt,
        questionType: validated.questionType,
        options: validated.options,
        questionIndex: 1,
        grade: String(body.grade || '').trim().slice(0, 40),
        learningArea: String(body.learningArea || '').trim().slice(0, 100),
        acceptingResponses: true,
        allowMultipleResponses: Boolean(body.allowMultipleResponses),
        shareResponsesWithParticipants: Boolean(body.shareResponsesWithParticipants),
        status: 'active',
      });

      const room = getOrCreateRoom(created);
      const hostToken = issueHostToken(room);
      const appOrigin = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
      const joinUrl = `${appOrigin.replace(/\/$/, '')}/?anonCode=${created.code}`;
      const qrDataUrl = await QRCode.toDataURL(joinUrl, {
        width: 240,
        margin: 1,
        color: { dark: '#171226', light: '#FFFFFF' },
      });

      res.status(201).json({
        session: created,
        hostToken,
        joinUrl,
        qrDataUrl,
        state: buildPublicState(created, [], room.participantSockets.size, true),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to launch anonymous question.' });
    }
  });

  // 2. Teacher/Admin lists their hosted anonymous Q&A sessions
  app.get('/api/anon/sessions', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      if (!canHostAnonymousQa(req)) {
        res.status(403).json({ error: 'Teacher or administrator access is required.' });
        return;
      }
      const sessions = await dbListAnonymousSessionsByHost(req.user!.uid, req.user!.role === 'admin');
      const withCounts = await Promise.all(
        sessions.map(async (s) => {
          const allResponses = await dbListAnonymousResponses(s.id);
          const room = roomsBySessionId.get(s.id);
          return {
            ...s,
            responseCount: allResponses.length,
            connectedCount: room ? room.participantSockets.size : 0,
          };
        })
      );
      res.json({ sessions: withCounts });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load anonymous sessions.' });
    }
  });

  // 3. Teacher/Admin opens or resumes a hosted session (returns fresh hostToken + QR + responses)
  app.get('/api/anon/sessions/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const session = await dbGetAnonymousSessionById(String(req.params.id || ''));
      if (!session) {
        res.status(404).json({ error: 'Anonymous Q&A session not found.' });
        return;
      }
      if (session.hostId !== req.user!.uid && req.user!.role !== 'admin') {
        res.status(403).json({ error: 'Only the host teacher or an admin can manage this anonymous session.' });
        return;
      }

      const room = getOrCreateRoom(session);
      const hostToken = issueHostToken(room);
      const responses = await dbListAnonymousResponses(session.id, session.questionIndex);
      const appOrigin = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
      const joinUrl = `${appOrigin.replace(/\/$/, '')}/?anonCode=${session.code}`;
      const qrDataUrl = await QRCode.toDataURL(joinUrl, {
        width: 240,
        margin: 1,
        color: { dark: '#171226', light: '#FFFFFF' },
      });

      res.json({
        session,
        hostToken,
        joinUrl,
        qrDataUrl,
        state: buildPublicState(session, responses, room.participantSockets.size, true),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load session details.' });
    }
  });

  // 4. Teacher/Admin updates live session controls or launches a fresh question on the same code
  app.patch('/api/anon/sessions/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const session = await dbGetAnonymousSessionById(String(req.params.id || ''));
      if (!session) {
        res.status(404).json({ error: 'Anonymous Q&A session not found.' });
        return;
      }
      if (session.hostId !== req.user!.uid && req.user!.role !== 'admin') {
        res.status(403).json({ error: 'Only the host teacher or an admin can update this anonymous session.' });
        return;
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const patch: Parameters<typeof dbUpdateAnonymousSession>[1] = {};

      if (body.nextQuestion === true) {
        const validated = validateQuestionInput(body);
        if ('error' in validated) {
          res.status(400).json({ error: validated.error });
          return;
        }
        patch.questionPrompt = validated.questionPrompt;
        patch.questionType = validated.questionType;
        patch.options = validated.options;
        patch.questionIndex = session.questionIndex + 1;
        patch.acceptingResponses = true;
        patch.status = 'active';
      }

      if (typeof body.acceptingResponses === 'boolean') {
        patch.acceptingResponses = body.acceptingResponses;
      }
      if (typeof body.allowMultipleResponses === 'boolean') {
        patch.allowMultipleResponses = body.allowMultipleResponses;
      }
      if (typeof body.shareResponsesWithParticipants === 'boolean') {
        patch.shareResponsesWithParticipants = body.shareResponsesWithParticipants;
      }
      if (body.status === 'ended' || body.status === 'active') {
        patch.status = body.status;
        if (body.status === 'ended') {
          patch.acceptingResponses = false;
        }
      }

      const updated = await dbUpdateAnonymousSession(session.id, patch);
      if (!updated) {
        res.status(404).json({ error: 'Session no longer exists.' });
        return;
      }

      await broadcastQuestionUpdated(updated);
      const room = getOrCreateRoom(updated);
      const responses = await dbListAnonymousResponses(updated.id, updated.questionIndex);
      res.json({
        session: updated,
        state: buildPublicState(updated, responses, room.participantSockets.size, true),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to update session.' });
    }
  });

  // 5. Teacher/Admin moderates & removes an individual anonymous response
  app.delete('/api/anon/sessions/:id/responses/:responseId', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const session = await dbGetAnonymousSessionById(String(req.params.id || ''));
      if (!session) {
        res.status(404).json({ error: 'Anonymous Q&A session not found.' });
        return;
      }
      if (session.hostId !== req.user!.uid && req.user!.role !== 'admin') {
        res.status(403).json({ error: 'Only the host teacher or an admin can remove responses.' });
        return;
      }
      const responseId = String(req.params.responseId || '');
      const deleted = await dbDeleteAnonymousResponse(session.id, responseId);
      if (!deleted) {
        res.status(404).json({ error: 'Response not found.' });
        return;
      }
      const remaining = await dbListAnonymousResponses(session.id, session.questionIndex);
      broadcastResponseRemoved(session, responseId, remaining.length);
      res.json({ ok: true, responseCount: remaining.length });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to remove response.' });
    }
  });

  // 6. Public: Participant joins by displayed 6-digit code (NO login, NO name required)
  app.get('/api/anon/join/:code', publicLookupLimiter, async (req, res) => {
    try {
      const code = sanitizeCode(req.params.code);
      if (code.length < 4) {
        res.status(400).json({ error: 'Enter a valid 6-digit code.' });
        return;
      }
      const session = await dbFindAnonymousSessionByCode(code);
      if (!session) {
        res.status(404).json({ error: 'No anonymous question found for that code.' });
        return;
      }
      const room = getOrCreateRoom(session);
      const responses = await dbListAnonymousResponses(session.id, session.questionIndex);
      res.json({
        state: buildPublicState(session, responses, room.participantSockets.size, false),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load anonymous question.' });
    }
  });

  // 7. Public: Participant submits an anonymous response (strictly NO name, NO account ID stored)
  app.post('/api/anon/join/:code/respond', publicRespondLimiter, async (req, res) => {
    try {
      const code = sanitizeCode(req.params.code);
      if (code.length < 4) {
        res.status(400).json({ error: 'Enter a valid 6-digit code.' });
        return;
      }
      const session = await dbFindAnonymousSessionByCode(code);
      if (!session) {
        res.status(404).json({ error: 'No anonymous question found for that code.' });
        return;
      }
      if (session.status !== 'active' || !session.acceptingResponses) {
        res.status(403).json({ error: 'This question is currently paused or closed for new responses.' });
        return;
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const rawContent = String(body.content || '').trim();
      if (!rawContent || rawContent.length > 500) {
        res.status(400).json({ error: 'Enter a response between 1 and 500 characters.' });
        return;
      }

      let acceptedContent = rawContent;
      if (session.questionType === 'choice') {
        const match = session.options.find((opt) => opt === rawContent);
        if (!match) {
          res.status(400).json({ error: 'Please select one of the available answer choices.' });
          return;
        }
        acceptedContent = match;
      }

      const room = getOrCreateRoom(session);
      if (!session.allowMultipleResponses) {
        const rawNonce = String(body.clientNonce || '').trim().slice(0, 80);
        if (rawNonce.length >= 8) {
          const hashedNonce = crypto
            .createHash('sha256')
            .update(`${session.id}:${session.questionIndex}:${rawNonce}`)
            .digest('hex');
          let setForQuestion = room.submittedNonces.get(session.questionIndex);
          if (!setForQuestion) {
            setForQuestion = new Set<string>();
            room.submittedNonces.set(session.questionIndex, setForQuestion);
          }
          if (setForQuestion.has(hashedNonce)) {
            res.status(409).json({
              error: 'Your anonymous response for this question has already been recorded.',
            });
            return;
          }
          setForQuestion.add(hashedNonce);
        }
      }

      const responseId = `aresp_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
      const saved = await dbAddAnonymousResponse({
        id: responseId,
        sessionId: session.id,
        questionIndex: session.questionIndex,
        content: acceptedContent,
      });

      const currentResponses = await dbListAnonymousResponses(session.id, session.questionIndex);
      broadcastResponseCreated(session, saved, currentResponses.length);

      res.status(201).json({
        accepted: true,
        responseId: saved.id,
        questionIndex: session.questionIndex,
        responseCount: currentResponses.length,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to submit anonymous response.' });
    }
  });
}
