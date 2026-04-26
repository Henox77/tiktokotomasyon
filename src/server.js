require('dotenv').config();

const path = require('path');
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const { QuestionManager } = require('./lib/questionManager');
const { GameEngine } = require('./lib/gameEngine');
const { TikTokService } = require('./lib/tiktokService');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = Number(process.env.PORT || 3000);
const DEFAULT_USERNAME = String(process.env.TIKTOK_USERNAME || '').trim().replace(/^@/, '');
const DEFAULT_SESSION_ID = String(process.env.TIKTOK_SESSION_ID || '').trim() || null;
const AUTO_START_ON_BOOT = String(process.env.AUTO_START_ON_BOOT || 'true').toLowerCase() !== 'false';

const questionManager = new QuestionManager({
  baseFilePath: path.join(__dirname, 'data', 'baseQuestions.json'),
  askedFilePath: path.join(__dirname, 'data', 'askedQuestions.json'),
  minDynamicBuffer: 25
});

const gameEngine = new GameEngine({
  io,
  questionManager,
  roundDurationMs: 20000,
  breakDurationMs: 7000
});

const followers = [];
const MAX_FOLLOWERS = 30;

function pushFollower(follower) {
  const newFollower = {
    nickname: follower.nickname,
    profilePictureUrl: follower.profilePictureUrl,
    followedAt: Date.now()
  };

  followers.unshift(newFollower);

  if (followers.length > MAX_FOLLOWERS) {
    followers.length = MAX_FOLLOWERS;
  }

  io.emit('followersUpdated', followers);
  io.emit('follower', newFollower);
}

let isGameRunning = false;

const tiktokService = new TikTokService({
  username: DEFAULT_USERNAME || null,
  sessionId: DEFAULT_SESSION_ID,
  onChat: (payload) => gameEngine.submitAnswer(payload),
  onFollow: (payload) => pushFollower(payload)
});

async function startGameSession(payload = {}) {
  const username = String(payload.username || '').trim().replace(/^@/, '');
  if (!username) {
    return { ok: false, message: 'Kullanici adi gerekli' };
  }

  const liveInfo = await tiktokService.isLive(username);
  if (!liveInfo) {
    return { ok: false, message: 'Bu kullanici su anda yayinda degil veya bilgiler alinamadi.' };
  }

  const roundDuration = parseInt(payload.roundDuration, 10) || 20;
  const breakDuration = parseInt(payload.breakDuration, 10) || 7;
  const minDynamicBuffer = parseInt(payload.minDynamicBuffer, 10) || 25;

  gameEngine.roundDurationMs = roundDuration * 1000;
  gameEngine.breakDurationMs = breakDuration * 1000;
  questionManager.minDynamicBuffer = minDynamicBuffer;

  tiktokService.username = username;
  if (payload.sessionId) {
    tiktokService.sessionId = payload.sessionId;
  }

  const connected = await tiktokService.connect(liveInfo.roomId);
  if (!connected) {
    return {
      ok: false,
      message: DEFAULT_SESSION_ID
        ? 'TikTok baglantisi kurulamadı. Loglari kontrol edin.'
        : 'Request polling icin TIKTOK_SESSION_ID gerekli. .env dosyasina TikTok session cookie degerini ekleyin.'
    };
  }

  if (!isGameRunning) {
    gameEngine.start().catch((err) => console.error('[GameEngine] Baslatma hatasi:', err));
    isGameRunning = true;
  }

  return { ok: true };
}

app.use(express.static(path.join(__dirname, '..', 'public')));

// API: Yayın durumunu kontrol et
app.get('/api/tiktok/status', async (req, res) => {
  const username = req.query.username;
  if (!username) {
    res.status(400).json({ error: 'Kullanıcı adı gerekli.' });
    return;
  }

  try {
    const isLive = await tiktokService.isLive(username);
    res.json({ isLive, username });
  } catch (error) {
    console.error(`[API] TikTok yayın durumu kontrol hatası: ${error.message}`);
    res.status(500).json({ error: 'Yayın durumu kontrol edilemedi.' });
  }
});

io.on('connection', (socket) => {
  socket.emit('bootstrap', {
    followers,
    state: gameEngine.getPublicState(),
    gameRunning: isGameRunning
  });

  if (isGameRunning) {
    socket.emit('gameStarted');
  }

  socket.on('startGame', async (payload, callback) => {
    try {
      const result = await startGameSession(payload);
      if (typeof callback === 'function') {
        callback(result);
      }
      
      if (result.ok) {
        socket.emit('gameStarted');
      }
    } catch (error) {
      if (typeof callback === 'function') {
        callback({ ok: false, message: error.message });
      }
    }
  });

  socket.on('simulateAnswer', ({ nickname, comment }) => {
    gameEngine.submitAnswer({ nickname: nickname || 'TestUser', comment });
  });

  socket.on('simulateFollow', ({ nickname }) => {
    pushFollower({ nickname: nickname || `Takipci-${Math.floor(Math.random() * 9999)}` });
  });
});

server.listen(PORT, async () => {
  console.log(`[Server] http://localhost:${PORT} adresinde calisiyor.`);
  try {
    await questionManager.init();
    console.log('[Server] Veriler hazirlandi. Baglanti bekleniyor.');

    /* Auto-start disabled as per user request
    if (AUTO_START_ON_BOOT && DEFAULT_USERNAME) {
      ...
    }
    */
  } catch (error) {
    console.error(`[Server] Baslatma hatasi (Veriler): ${error.message}`);
    process.exit(1);
  }
});
