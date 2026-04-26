const OPTION_LABELS = ['A', 'B', 'C', 'D'];

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeText(input) {
    return String(input || '').toLowerCase()
      .replace(/ı/g, 'i')
      .replace(/ğ/g, 'g')
      .replace(/ü/g, 'u')
      .replace(/ş/g, 's')
      .replace(/ö/g, 'o')
      .replace(/ç/g, 'c')
      .replace(/[^a-z0-9]/g, '')
      .trim();
}

class GameEngine {
  constructor({ io, questionManager, roundDurationMs, breakDurationMs }) {
    this.io = io;
    this.questionManager = questionManager;
    this.roundDurationMs = roundDurationMs;
    this.breakDurationMs = breakDurationMs;

    this.currentRound = null;
    this.answerByUser = new Map();
    this.firstCorrectWinner = null;
    this.running = false;
  }

  getPublicState() {
    return {
      currentRound: this.currentRound,
      answerCount: this.answerByUser.size,
      isActive: Boolean(this.currentRound && this.currentRound.status === 'active')
    };
  }

  normalizeAnswer(comment, options = []) {
    if (!comment || typeof comment !== 'string') {
      return -1;
    }

    const text = normalizeText(comment);

    if (!text) {
      return -1;
    }

    const matchedIndex = OPTION_LABELS.findIndex((label, index) => {
      const normalizedLabel = normalizeText(label);
      const optionText = normalizeText(options[index]);

      if (text === normalizedLabel || text === String(index + 1)) {
        return true;
      }

      if (text === `option${normalizedLabel}` || text === `secenek${normalizedLabel}`) {
        return true;
      }

      if (text === `sik${normalizedLabel}` || text === `sikki${normalizedLabel}`) {
        return true;
      }

      if (optionText && (text === optionText || text.includes(optionText))) {
        return true;
      }

      return false;
    });

    return matchedIndex;
  }

  submitAnswer(payload) {
    const { nickname, comment } = payload;
    if (!this.currentRound) {
      return;
    }

    if (this.currentRound.status !== 'active') {
      console.log(`[GameEngine] Cevap yoksayildi (Tur aktif degil): @${nickname} -> ${comment}`);
      return;
    }

    const userName = String(nickname || 'Anon').trim() || 'Anon';

    if (this.answerByUser.has(userName)) {
      console.log(`[GameEngine] Cevap yoksayildi (Daha once cevap verdi): @${userName}`);
      return;
    }

    const answerIndex = this.normalizeAnswer(comment, this.currentRound.question.options);
    console.log(`[GameEngine] Cevap denemesi: @${userName} -> "${comment}" (Eslestirme: ${answerIndex >= 0 ? OPTION_LABELS[answerIndex] : 'Yok'})`);
    
    if (answerIndex < 0 || answerIndex > 3) {
      console.log(`[GameEngine] Cevap yoksayildi (Gecersiz secenek): @${userName} -> ${comment}`);
      return;
    }

    const submittedAt = Date.now();
    this.answerByUser.set(userName, {
      answerIndex,
      submittedAt,
      comment: String(comment || '')
    });

    this.io.emit('liveStats', {
      answerCount: this.answerByUser.size
    });

    if (answerIndex === this.currentRound.question.correctIndex && !this.firstCorrectWinner) {
      this.firstCorrectWinner = {
        nickname: userName,
        answerIndex,
        submittedAt,
        comment: String(comment || ''),
        answer: this.currentRound.question.options[answerIndex],
        label: OPTION_LABELS[answerIndex],
        profilePictureUrl: payload.profilePictureUrl
      };

      this.currentRound.firstCorrectWinner = this.firstCorrectWinner;

      this.io.emit('firstCorrect', {
        nickname: this.firstCorrectWinner.nickname,
        answerIndex: this.firstCorrectWinner.answerIndex,
        label: this.firstCorrectWinner.label,
        answer: this.firstCorrectWinner.answer,
        submittedAt: this.firstCorrectWinner.submittedAt,
        profilePictureUrl: this.firstCorrectWinner.profilePictureUrl
      });
    }
  }

  summarizeVotes() {
    const votes = [0, 0, 0, 0];
    const correctUsers = [];

    for (const [nickname, record] of this.answerByUser.entries()) {
      const answerIndex = record.answerIndex;
      votes[answerIndex] += 1;
      if (answerIndex === this.currentRound.question.correctIndex) {
        correctUsers.push(nickname);
      }
    }

    return {
      votes,
      isWinningCorrect: Boolean(this.firstCorrectWinner),
      correctUsers: correctUsers.slice(0, 50),
      firstCorrectWinner: this.firstCorrectWinner
    };
  }

  async start() {
    if (this.running) {
      return;
    }

    this.running = true;

    while (this.running) {
      const question = await this.questionManager.getNextQuestion();
      this.answerByUser.clear();
      this.firstCorrectWinner = null;

      const now = Date.now();
      this.currentRound = {
        id: question.id,
        status: 'active',
        startedAt: now,
        endsAt: now + this.roundDurationMs,
        question
      };

      this.io.emit('roundStarted', {
        round: this.currentRound,
        optionLabels: OPTION_LABELS
      });

      // Wait for round duration OR until someone wins
      const startTime = Date.now();
      while (Date.now() - startTime < this.roundDurationMs) {
        if (this.firstCorrectWinner) {
          // Wait 2 seconds after a win then break
          await sleep(2000);
          break;
        }
        await sleep(100);
      }

      const summary = this.summarizeVotes();
      this.currentRound.status = 'finished';

      this.io.emit('roundEnded', {
        roundId: this.currentRound.id,
        correctIndex: this.currentRound.question.correctIndex,
        correctLabel: OPTION_LABELS[this.currentRound.question.correctIndex],
        correctAnswer: this.currentRound.question.options[this.currentRound.question.correctIndex],
        votes: summary.votes,
        winningOptionIndex: this.currentRound.question.correctIndex,
        winningLabel: OPTION_LABELS[this.currentRound.question.correctIndex],
        isWinningCorrect: summary.isWinningCorrect,
        firstCorrectWinner: summary.firstCorrectWinner,
        correctUsers: summary.correctUsers,
        answerCount: this.answerByUser.size
      });

      this.currentRound = {
        ...this.currentRound,
        status: 'break',
        nextRoundAt: Date.now() + this.breakDurationMs
      };

      await sleep(this.breakDurationMs);
    }
  }
}

module.exports = {
  GameEngine,
  OPTION_LABELS
};
