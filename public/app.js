const socket = io();

// UI Elements
const dom = {
  loginScreen: document.getElementById('loginScreen'),
  gameScreen: document.getElementById('gameScreen'),
  usernameInput: document.getElementById('usernameInput'),
  roundDurationInput: document.getElementById('roundDurationInput'),
  breakDurationInput: document.getElementById('breakDurationInput'),
  tickerInput: document.getElementById('tickerInput'),
  startBtn: document.getElementById('startBtn'),
  errorPopup: document.getElementById('errorPopup'),
  errorMessage: document.getElementById('errorMessage'),
  errorCloseBtn: document.getElementById('errorCloseBtn'),
  
  questionText: document.getElementById('questionText'),
  countdown: document.getElementById('countdown'),
  answerCount: document.getElementById('answerCount'),
  categoryBadge: document.getElementById('categoryBadge'),
  roundTicker: document.getElementById('roundTicker'),
  timerCircle: document.getElementById('timerCircle'),
  optionsList: document.getElementById('optionsList'),
  
  settingsBtn: document.getElementById('settingsBtn'),
  settingsModal: document.getElementById('settingsModal'),
  settingsCloseBtn: document.getElementById('settingsCloseBtn'),
  applySettingsBtn: document.getElementById('applySettingsBtn'),
  
  winnerOverlay: document.getElementById('winnerOverlay'),
  winnerAvatar: document.getElementById('winnerAvatar'),
  winnerName: document.getElementById('winnerName'),
  winnerAnswerLabel: document.getElementById('winnerAnswerLabel'),
  winnerAnswerText: document.getElementById('winnerAnswerText'),
  winnerPopup: document.getElementById('winnerPopup'),
  
  correctAnswerBox: document.getElementById('correctAnswerBox'),
  correctAnswerDisplay: document.getElementById('correctAnswerDisplay'),
  
  notificationArea: document.getElementById('notificationArea'),
  tickerTrack: document.getElementById('tickerTrack')
};

let round = null;
let timerRef = null;

// Helpers
function setTicker(text) {
  dom.roundTicker.textContent = text;
}

function updateTickerTrack() {
  const text = dom.tickerInput.value.trim() || 'SORUYU İLK DOĞRU BİLEN KAZANIR!';
  const parts = text.split('•').map(p => p.trim());
  
  dom.tickerTrack.innerHTML = '';
  
  // Create 4 sets for smooth infinite loop
  for (let i = 0; i < 4; i++) {
    parts.forEach((p, idx) => {
      const span = document.createElement('span');
      span.className = `flex items-center gap-2 text-[10px] font-black uppercase tracking-widest ${idx % 2 === 0 ? 'text-brand/80' : 'text-white/60'}`;
      span.innerHTML = `
        <span class="w-1.5 h-1.5 rounded-full ${idx % 2 === 0 ? 'bg-brand animate-pulse' : 'bg-white/40'}"></span>
        ${p}
      `;
      dom.tickerTrack.appendChild(span);
    });
  }
}

updateTickerTrack();

function showFollowerNotification(data) {
  const popup = document.createElement('div');
  popup.className = 'follower-popup bg-[#1a162d]/90 backdrop-blur-xl border border-brand/30 rounded-full px-4 py-2 flex items-center gap-3 shadow-2xl relative z-[100]';
  
  popup.innerHTML = `
    <div class="w-8 h-8 rounded-full border border-brand/50 overflow-hidden bg-gray-800">
      <img src="${data.profilePictureUrl || 'https://www.tiktok.com/favicon.ico'}" class="w-full h-full object-cover" />
    </div>
    <div class="flex flex-col">
      <span class="text-[10px] font-black text-brand uppercase tracking-tighter">YENİ TAKİPÇİ!</span>
      <span class="text-xs font-bold truncate max-w-[120px]">@${data.nickname}</span>
    </div>
  `;
  
  dom.notificationArea.appendChild(popup);
  
  setTimeout(() => {
    popup.classList.add('hiding');
    setTimeout(() => popup.remove(), 500);
  }, 5000);
}

function showWinnerOverlay(data) {
  dom.winnerAvatar.src = data.profilePictureUrl || 'https://www.tiktok.com/favicon.ico';
  dom.winnerName.textContent = `@${data.nickname}`;
  dom.winnerAnswerLabel.textContent = `${data.label}:`;
  dom.winnerAnswerText.textContent = data.answer;
  
  dom.winnerPopup.classList.add('winner-popup-anim');
  dom.winnerPopup.classList.remove('hiding');
  
  setTimeout(() => {
    dom.winnerPopup.classList.add('hiding');
    setTimeout(() => {
       dom.winnerPopup.classList.remove('winner-popup-anim');
    }, 500);
  }, 4000);
}

function stopTimer() {
  if (timerRef) {
    clearInterval(timerRef);
    timerRef = null;
  }
}

function startTimer(endsAt, totalMs) {
  stopTimer();
  const circumference = 376.99; // 2 * PI * 60

  timerRef = setInterval(() => {
    const now = Date.now();
    const leftMs = Math.max(0, endsAt - now);
    const leftSec = Math.ceil(leftMs / 1000);

    dom.countdown.textContent = leftSec;

    if (dom.timerCircle && totalMs > 0) {
      const offset = circumference * (1 - leftMs / totalMs);
      dom.timerCircle.style.strokeDashoffset = offset;
    }

    if (leftMs <= 0) {
      stopTimer();
      if (dom.timerCircle) dom.timerCircle.style.strokeDashoffset = circumference;
    }
  }, 50);
}

// Socket Events
socket.on('bootstrap', (data) => {
  if (data.activeRound) {
    dom.loginScreen.classList.add('hidden');
    dom.gameScreen.classList.remove('hidden');
    round = data.activeRound;
    dom.questionText.textContent = round.question.question;
    dom.categoryBadge.textContent = round.question.category;
    startTimer(round.endsAt, round.endsAt - round.startedAt);
  }
});

socket.on('roundStarted', (payload) => {
  console.log('[Socket] Tur basladi:', payload);
  round = payload.round;
  
  if (dom.winnerPopup) {
    dom.winnerPopup.classList.remove('active');
    dom.winnerPopup.classList.remove('winner-popup-anim');
    dom.winnerPopup.classList.remove('hiding');
  }

  if (dom.correctAnswerBox) {
    dom.correctAnswerBox.style.opacity = '0';
    dom.correctAnswerBox.style.transform = 'translate(-50%, -50%) scale(0.9)';
  }
  
  if (dom.questionText) dom.questionText.textContent = round.question.question;
  if (dom.categoryBadge) dom.categoryBadge.textContent = round.question.category;
  if (dom.answerCount) dom.answerCount.textContent = '0';
  
  // Render Options
  if (dom.optionsList) {
    dom.optionsList.innerHTML = '';
    round.question.options.forEach((opt, idx) => {
      const labels = ['A', 'B', 'C', 'D'];
      const btn = document.createElement('div');
      btn.className = 'bg-[#1a162d]/40 backdrop-blur-md border border-white/5 rounded-2xl p-4 flex items-center gap-4 transition-all';
      btn.innerHTML = `
        <div class="w-8 h-8 rounded-lg bg-brand/20 border border-brand/30 flex items-center justify-center text-brand font-black text-sm">${labels[idx]}</div>
        <div class="flex-1 text-sm font-bold text-gray-200">${opt}</div>
      `;
      dom.optionsList.appendChild(btn);
    });
  }

  setTicker('Cevabı sohbete yazın');
  startTimer(round.endsAt, round.endsAt - round.startedAt);
});

socket.on('roundEnded', (payload) => {
  console.log('[Socket] Tur bitti:', payload);
  stopTimer();
  
  // Show correct answer announcement
  if (dom.correctAnswerDisplay && dom.correctAnswerBox) {
    dom.correctAnswerDisplay.textContent = `${payload.correctLabel}: ${payload.correctAnswer}`;
    dom.correctAnswerBox.style.opacity = '1';
    dom.correctAnswerBox.style.transform = 'translate(-50%, -50%) scale(1)';
  }
  
  if (!payload.firstCorrectWinner && dom.questionText) {
    dom.questionText.textContent = "Süre doldu, kimse bilemedi.";
  }
});

socket.on('firstCorrect', (data) => {
  console.log('[Socket] Kazanan var:', data);
  showWinnerOverlay(data);
});

socket.on('follower', (data) => {
  console.log('[Socket] Yeni takipci bildirimi:', data);
  showFollowerNotification(data);
});

socket.on('liveStats', (data) => {
  if (data.answerCount !== undefined) {
    dom.answerCount.textContent = data.answerCount;
  }
});

socket.on('error', (msg) => {
  dom.errorMessage.textContent = msg;
  dom.errorPopup.classList.remove('hidden');
});

// UI Actions
// Persistence: Load saved settings
function loadSettings() {
  const saved = localStorage.getItem('tiktokMilyonerSettings');
  if (saved) {
    try {
      const settings = JSON.parse(saved);
      if (settings.username) dom.usernameInput.value = settings.username;
      if (settings.roundDuration) dom.roundDurationInput.value = settings.roundDuration;
      if (settings.breakDuration) dom.breakDurationInput.value = settings.breakDuration;
      if (settings.tickerText) {
        dom.tickerInput.value = settings.tickerText;
        updateTickerTrack();
      }
    } catch (e) { console.error('Settings load error', e); }
  }
}

function saveSettings() {
  const settings = {
    username: dom.usernameInput.value.trim(),
    roundDuration: dom.roundDurationInput.value,
    breakDuration: dom.breakDurationInput.value,
    tickerText: dom.tickerInput.value.trim()
  };
  localStorage.setItem('tiktokMilyonerSettings', JSON.stringify(settings));
}

loadSettings();

dom.startBtn.onclick = () => {
  const username = dom.usernameInput.value.trim();
  if (!username) return alert('Lütfen kullanıcı adı girin');

  saveSettings();

  socket.emit('startGame', {
    username,
    roundDuration: dom.roundDurationInput.value,
    breakDuration: dom.breakDurationInput.value
  }, (res) => {
    if (res.ok) {
      dom.loginScreen.classList.add('hidden');
      dom.gameScreen.classList.remove('hidden');
    } else {
      dom.errorMessage.textContent = res.message;
      dom.errorPopup.classList.remove('hidden');
    }
  });
};

dom.settingsBtn.onclick = () => dom.settingsModal.classList.remove('hidden');
dom.settingsCloseBtn.onclick = () => dom.settingsModal.classList.add('hidden');
dom.applySettingsBtn.onclick = () => {
  saveSettings();
  updateTickerTrack();
  dom.settingsModal.classList.add('hidden');
};

dom.errorCloseBtn.onclick = () => dom.errorPopup.classList.add('hidden');
