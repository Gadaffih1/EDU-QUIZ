import WebSocket from 'ws';
import {
  gradeAssignmentSubmission,
  sanitizeQuestionsForStudent,
  sealAnswerKey,
} from '../server/grading.ts';
import type { QuizQuestion } from '../src/types/eduquizz.ts';

const BASE_HTTP = 'http://127.0.0.1:3000';
const BASE_WS = 'ws://127.0.0.1:3000/ws/live';

const ALL_EIGHT_QUESTION_TYPES: QuizQuestion[] = [
  {
    id: 'q1_mc',
    type: 'multiple_choice',
    prompt: 'Which gas do green plants absorb during photosynthesis?',
    options: ['Oxygen', 'Carbon dioxide', 'Nitrogen', 'Argon'],
    correctAnswers: ['1'],
    explanation: 'Plants use carbon dioxide and water in the presence of sunlight.',
    points: 100,
    timerSec: 25,
  },
  {
    id: 'q2_ms',
    type: 'multiple_select',
    prompt: 'Select all prime numbers.',
    options: ['2', '4', '7', '9'],
    correctAnswers: ['0', '2'],
    explanation: '2 and 7 have exactly two factors.',
    points: 100,
    timerSec: 25,
  },
  {
    id: 'q3_tf',
    type: 'true_false',
    prompt: 'The Kenyan Rift Valley is part of the East African Rift System.',
    options: ['True', 'False'],
    correctAnswers: ['0'],
    explanation: 'It runs north-south through Kenya.',
    points: 100,
    timerSec: 20,
  },
  {
    id: 'q4_match',
    type: 'matching',
    prompt: 'Match each organ with its main function.',
    options: [],
    correctAnswers: ['Heart::Pumps blood', 'Lungs::Gas exchange'],
    matchingPairs: [
      { left: 'Heart', right: 'Pumps blood' },
      { left: 'Lungs', right: 'Gas exchange' },
    ],
    explanation: 'Heart pumps blood; lungs carry out gas exchange.',
    points: 100,
    timerSec: 30,
  },
  {
    id: 'q5_order',
    type: 'ordering',
    prompt: 'Order the water cycle stages starting from evaporation.',
    options: ['Evaporation', 'Condensation', 'Precipitation'],
    correctAnswers: ['Evaporation', 'Condensation', 'Precipitation'],
    explanation: 'Water evaporates, condenses into clouds, then falls as precipitation.',
    points: 100,
    timerSec: 30,
  },
  {
    id: 'q6_short',
    type: 'short_answer',
    prompt: 'Name the capital city of Kenya.',
    options: [],
    correctAnswers: ['Nairobi'],
    explanation: 'Nairobi is the capital city of Kenya.',
    points: 100,
    timerSec: 25,
  },
  {
    id: 'q7_img',
    type: 'image_based',
    prompt: 'Which laboratory apparatus measures exact liquid volumes?',
    options: ['Measuring cylinder', 'Tripod stand', 'Wire gauze', 'Bunsen burner'],
    correctAnswers: ['0'],
    mediaUrl: 'https://edusmart.co.ke/sample-lab.jpg',
    explanation: 'A measuring cylinder is graduated for volume readings.',
    points: 100,
    timerSec: 25,
  },
  {
    id: 'q8_diag',
    type: 'diagram_based',
    prompt: 'Which labeled part of a flower receives pollen grains?',
    options: ['Stigma', 'Sepal', 'Filament', 'Petiole'],
    correctAnswers: ['0'],
    diagramLabels: ['A: Stigma', 'B: Anther', 'C: Sepal'],
    explanation: 'The stigma is the sticky top of the pistil that catches pollen.',
    points: 100,
    timerSec: 25,
  },
];

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }
}

function connectWs(): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(BASE_WS);
    ws.once('open', () => resolve(ws));
    ws.once('error', reject);
  });
}

function waitForMessage(
  ws: WebSocket,
  predicate: (msg: Record<string, unknown>) => boolean,
  timeoutMs = 8000
): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.off('message', onMsg);
      reject(new Error(`Timed out waiting for WebSocket message after ${timeoutMs}ms`));
    }, timeoutMs);

    const onMsg = (raw: WebSocket.RawData) => {
      try {
        const parsed = JSON.parse(raw.toString()) as Record<string, unknown>;
        if (predicate(parsed)) {
          clearTimeout(timer);
          ws.off('message', onMsg);
          resolve(parsed);
        }
      } catch {
        // Ignore malformed frames
      }
    };
    ws.on('message', onMsg);
  });
}

async function testGradingAndSealedKey() {
  const sanitized = sanitizeQuestionsForStudent(ALL_EIGHT_QUESTION_TYPES, {
    randomizeQuestions: false,
    randomizeAnswers: false,
  });

  // Verify answer-key confidentiality
  for (const sq of sanitized) {
    assert(!('correctAnswers' in sq), 'StudentQuestion leaked correctAnswers!');
    assert(!('explanation' in sq), 'StudentQuestion leaked explanation!');
  }

  const sealed = sealAnswerKey({
    quizId: 'test_quiz_8types',
    quizVersion: 1,
    allowReview: true,
    questions: ALL_EIGHT_QUESTION_TYPES,
  });

  assert(typeof sealed === 'string' && sealed.length > 40, 'Sealed AES-256-GCM key is invalid');
  assert(!sealed.includes('Carbon dioxide'), 'Plaintext answer leaked in sealed key!');

  const responses: Record<string, string[]> = {
    q1_mc: ['1'],
    q2_ms: ['0', '2'],
    q3_tf: ['0'],
    q4_match: ['Heart=>Pumps blood', 'Lungs=>Gas exchange'],
    q5_order: ['Evaporation', 'Condensation', 'Precipitation'],
    q6_short: ['  nairobi  '],
    q7_img: ['0'],
    q8_diag: ['0'],
  };

  const graded = gradeAssignmentSubmission(sealed, responses, {
    previousPercentage: 60,
    streakDays: 3,
  });

  assert(graded.correctCount === 8, `Expected 8/8 correct, got ${graded.correctCount}`);
  assert(graded.percentage === 100, `Expected 100%, got ${graded.percentage}%`);
  assert(graded.xpAwarded > 0, 'Expected server-calculated XP > 0');
  assert(graded.unlockedBadges.length >= 2, 'Expected mastery and improvement badges unlocked');

  console.log(
    `[PASS] All 8 question types graded (8/8 = ${graded.percentage}%, +${graded.xpAwarded} XP, ${graded.unlockedBadges.length} badges) & AES-256-GCM confidentiality verified.`
  );
}

async function createTestSession(title: string, mode: 'individual' | 'team') {
  const res = await fetch(`${BASE_HTTP}/api/internal/test-live-session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      quizTitle: title,
      mode,
      questions: ALL_EIGHT_QUESTION_TYPES.slice(0, 2),
    }),
  });
  const data = await res.json();
  assert(res.ok && data.pin && data.hostToken, `Failed to create test session: ${JSON.stringify(data)}`);
  return data as { sessionId: string; pin: string; hostToken: string; qrDataUrl: string };
}

async function testLiveArenaConcurrency() {
  const startedAt = Date.now();

  // 1. Start two simultaneous sessions to verify isolation
  const [sessionA, sessionB] = await Promise.all([
    createTestSession('50-Player Stress Session A', 'individual'),
    createTestSession('Concurrent Team Session B', 'team'),
  ]);
  assert(sessionA.pin !== sessionB.pin, 'Concurrent sessions must receive distinct PINs');
  assert(sessionA.qrDataUrl.startsWith('data:image/png;base64,'), 'QR code Data URL missing');

  const hostA = await connectWs();
  const hostB = await connectWs();

  const hostAReady = waitForMessage(hostA, (m) => m.type === 'session:state' && m.phase === 'lobby');
  const hostBReady = waitForMessage(hostB, (m) => m.type === 'session:state' && m.phase === 'lobby');

  hostA.send(JSON.stringify({ type: 'host:attach', sessionId: sessionA.sessionId, hostToken: sessionA.hostToken }));
  hostB.send(JSON.stringify({ type: 'host:attach', sessionId: sessionB.sessionId, hostToken: sessionB.hostToken }));
  await Promise.all([hostAReady, hostBReady]);

  // 2. Join 50 simultaneous participants into Session A + 4 into Session B
  const playersA: Array<{ ws: WebSocket; participantId: string; reconnectToken: string }> = [];
  const joinPromisesA = Array.from({ length: 50 }, async (_, idx) => {
    const ws = await connectWs();
    const joinedPromise = waitForMessage(ws, (m) => m.type === 'player:joined');
    ws.send(JSON.stringify({ type: 'player:join', pin: sessionA.pin, displayName: `Learner_${idx + 1}` }));
    const joined = await joinedPromise;
    return {
      ws,
      participantId: String(joined.participantId),
      reconnectToken: String(joined.reconnectToken),
    };
  });

  const joinPromisesB = Array.from({ length: 4 }, async (_, idx) => {
    const ws = await connectWs();
    const joinedPromise = waitForMessage(ws, (m) => m.type === 'player:joined');
    ws.send(JSON.stringify({ type: 'player:join', pin: sessionB.pin, displayName: `TeamPlayer_${idx + 1}` }));
    const joined = await joinedPromise;
    assert(Boolean(joined.teamName), 'Team mode player must be assigned a team');
    return ws;
  });

  const [resolvedA, resolvedB] = await Promise.all([
    Promise.all(joinPromisesA),
    Promise.all(joinPromisesB),
  ]);
  playersA.push(...resolvedA);
  assert(playersA.length === 50, `Expected 50 joined players in Session A, got ${playersA.length}`);

  // 3. Verify 51st participant is rejected with MAX_PARTICIPANTS_REACHED
  const ws51 = await connectWs();
  const rejectPromise = waitForMessage(ws51, (m) => m.type === 'error' && m.code === 'MAX_PARTICIPANTS_REACHED');
  ws51.send(JSON.stringify({ type: 'player:join', pin: sessionA.pin, displayName: 'Overflow_51' }));
  await rejectPromise;
  ws51.close();
  console.log('[PASS] 50 simultaneous participants joined Session A; 51st rejected (MAX_PARTICIPANTS_REACHED); Session B isolated with 4 team players.');

  // 4. Host starts Question 1 -> first 49 players submit concurrently & receive answer:accepted (no premature leak)
  const qStartPromises = playersA.map((p) =>
    waitForMessage(p.ws, (m) => m.type === 'session:state' && m.phase === 'question')
  );
  hostA.send(JSON.stringify({ type: 'host:start' }));
  await Promise.all(qStartPromises);

  const first49Promises = playersA.slice(0, 49).map((p, idx) => {
    const receiptPromise = waitForMessage(p.ws, (m) => m.type === 'answer:accepted');
    const chosen = idx % 2 === 0 ? ['1'] : ['0']; // 25 correct among indices 0..48 (0,2,4...48 = 25)
    p.ws.send(JSON.stringify({ type: 'player:answer', answers: chosen }));
    return receiptPromise;
  });
  const first49Receipts = await Promise.all(first49Promises);
  assert(first49Receipts.length === 49, 'Expected 49 answer:accepted acknowledgements');
  assert(!('isCorrect' in first49Receipts[0]), 'Server must NOT leak correctness before question reveal!');

  // 5. Duplicate submission check while question is still open
  const dupPromise = waitForMessage(playersA[0].ws, (m) => m.type === 'error' && m.code === 'DUPLICATE_SUBMISSION');
  playersA[0].ws.send(JSON.stringify({ type: 'player:answer', answers: ['1'] }));
  await dupPromise;
  console.log('[PASS] Duplicate submission rejected (DUPLICATE_SUBMISSION) & zero answer leakage before reveal.');

  // 6. 50th participant submits -> triggers immediate server auto-reveal across all 50 players
  const hostRevealPromise = waitForMessage(hostA, (m) => m.type === 'question:reveal');
  const p50AcceptPromise = waitForMessage(playersA[49].ws, (m) => m.type === 'answer:accepted');
  playersA[49].ws.send(JSON.stringify({ type: 'player:answer', answers: ['0'] }));
  await Promise.all([p50AcceptPromise, hostRevealPromise]);
  console.log('[PASS] All 50 concurrent answer submissions processed accurately and triggered synchronized reveal.');

  // 7. Disconnect & Reconnect preservation check (Player 0 scored points on Q1)
  const targetReconnectToken = playersA[0].reconnectToken;
  playersA[0].ws.close();
  await new Promise((r) => setTimeout(r, 120));

  const reconnectedWs = await connectWs();
  const reJoinedPromise = waitForMessage(
    reconnectedWs,
    (m) => m.type === 'player:joined' && m.reconnected === true
  );
  const stateAfterReconnectPromise = waitForMessage(
    reconnectedWs,
    (m) => m.type === 'session:state' && typeof m.self === 'object' && m.self !== null
  );
  reconnectedWs.send(
    JSON.stringify({ type: 'player:join', pin: sessionA.pin, reconnectToken: targetReconnectToken })
  );
  await reJoinedPromise;
  const reState = await stateAfterReconnectPromise;
  const selfObj = reState.self as { score: number };
  assert(selfObj.score >= 100, `Reconnected player lost score! Got ${selfObj.score}`);
  playersA[0].ws = reconnectedWs;
  console.log(`[PASS] Disconnected participant reconnected seamlessly with preserved score (${selfObj.score} pts).`);

  // 8. Late answer after question reveal rejected (QUESTION_CLOSED)
  const latePromise = waitForMessage(reconnectedWs, (m) => m.type === 'error' && m.code === 'QUESTION_CLOSED');
  reconnectedWs.send(JSON.stringify({ type: 'player:answer', answers: ['1'] }));
  await latePromise;
  console.log('[PASS] Late answer after question reveal rejected (QUESTION_CLOSED).');

  // 9. End both sessions and clean up sockets
  const endA = waitForMessage(hostA, (m) => m.type === 'session:ended');
  const endB = waitForMessage(hostB, (m) => m.type === 'session:ended');
  hostA.send(JSON.stringify({ type: 'host:end' }));
  hostB.send(JSON.stringify({ type: 'host:end' }));
  await Promise.all([endA, endB]);

  hostA.close();
  hostB.close();
  for (const p of playersA) p.ws.close();
  for (const ws of resolvedB) ws.close();

  const elapsedMs = Date.now() - startedAt;
  console.log(`[PASS] Full 50-participant concurrency, isolation, reconnection, and anti-cheat audit completed in ${elapsedMs}ms.`);
}

async function main() {
  const healthRes = await fetch(`${BASE_HTTP}/api/health`);
  const health = await healthRes.json();
  assert(healthRes.ok && health.status === 'ok', 'Server /api/health check failed');
  console.log(`[PASS] Server healthy at ${BASE_HTTP}/api/health (maxLiveParticipants=${health.maxLiveParticipants}).`);

  await testGradingAndSealedKey();
  await testLiveArenaConcurrency();
  process.exit(0);
}

main().catch((err) => {
  console.error('[FAIL] System Audit Test Failed:', err);
  process.exit(1);
});
