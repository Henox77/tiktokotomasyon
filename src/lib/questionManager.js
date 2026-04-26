const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');

function shuffle(items) {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function toQuestionId(rawQuestion, options, correctOption) {
  const hash = crypto
    .createHash('sha1')
    .update(`${rawQuestion}|${options.join('|')}|${correctOption}`)
    .digest('hex')
    .slice(0, 14);

  return `dyn-${hash}`;
}

const TURKISH_STATIC_QUESTIONS = [
  { question: 'Türkiye\'nin başkenti hangisidir?', options: ['İstanbul', 'Ankara', 'İzmir', 'Bursa'], correctIndex: 1, category: 'Coğrafya' },
  { question: 'Dünyanın en büyük okyanusu hangisidir?', options: ['Atlas Okyanusu', 'Hint Okyanusu', 'Pasifik Okyanusu', 'Arktik Okyanusu'], correctIndex: 2, category: 'Coğrafya' },
  { question: 'Su H2O formülü ile bilinen madde hangisidir?', options: ['Tuz', 'Su', 'Oksijen', 'Karbondioksit'], correctIndex: 1, category: 'Bilim' },
  { question: 'Bir yılda kaç ay vardır?', options: ['10', '11', '12', '13'], correctIndex: 2, category: 'Genel Kültür' },
  { question: 'Pi sayısının yaklaşık değeri hangisidir?', options: ['2.14', '3.14', '4.13', '1.34'], correctIndex: 1, category: 'Bilim' },
  { question: 'İstiklal Marşı\'nın yazarı kimdir?', options: ['Nazım Hikmet', 'Orhan Veli', 'Mehmet Akif Ersoy', 'Yahya Kemal'], correctIndex: 2, category: 'Tarih' },
  { question: 'Atatürk\'ün doğum yılı hangisidir?', options: ['1878', '1881', '1890', '1905'], correctIndex: 1, category: 'Tarih' },
  { question: 'Güneş sistemindeki en büyük gezegen hangisidir?', options: ['Mars', 'Dünya', 'Jüpiter', 'Venüs'], correctIndex: 2, category: 'Bilim' },
  { question: 'Dünyanın uydusu hangisidir?', options: ['Güneş', 'Ay', 'Yıldız', 'Mars'], correctIndex: 1, category: 'Bilim' },
  { question: 'Fatih Sultan Mehmet İstanbul\'u kaç yılında fethetti?', options: ['1453', '1071', '1299', '1517'], correctIndex: 0, category: 'Tarih' },
  { question: 'Hangi gezegen "Kızıl Gezegen" olarak bilinir?', options: ['Venüs', 'Mars', 'Jüpiter', 'Satürn'], correctIndex: 1, category: 'Astronomi' },
  { question: 'Telefonun mucidi kimdir?', options: ['Graham Bell', 'Edison', 'Tesla', 'Newton'], correctIndex: 0, category: 'Bilim' },
  { question: 'Bir futbol maçı normal sürede kaç dakikadır?', options: ['45', '60', '90', '120'], correctIndex: 2, category: 'Spor' },
  { question: 'Türkiye\'nin en yüksek dağı hangisidir?', options: ['Erciyes', 'Ağrı', 'Uludağ', 'Süphan'], correctIndex: 1, category: 'Coğrafya' },
  { question: 'Hangi ilimiz "Ege\'nin İncisi" olarak bilinir?', options: ['Muğla', 'Aydın', 'İzmir', 'Manisa'], correctIndex: 2, category: 'Coğrafya' },
  { question: 'Kandaki oksijeni taşıyan hücre hangisidir?', options: ['Akyuvar', 'Alyuvar', 'Plazma', 'Trombosit'], correctIndex: 1, category: 'Biyoloji' },
  { question: 'İshak Paşa Sarayı hangi ilimizdedir?', options: ['Erzurum', 'Ağrı', 'Van', 'Kars'], correctIndex: 1, category: 'Genel Kültür' },
  { question: 'Atatürk\'ün naaşı Anıtkabir\'e kaç yılında nakledilmiştir?', options: ['1938', '1945', '1953', '1960'], correctIndex: 2, category: 'Tarih' },
  { question: 'Fenerbahçe hangi yılda kurulmuştur?', options: ['1903', '1905', '1907', '1910'], correctIndex: 2, category: 'Spor' },
  { question: 'Nobel ödülleri hangi ülkede verilir?', options: ['Almanya', 'İsveç', 'Fransa', 'İngiltere'], correctIndex: 1, category: 'Genel Kültür' }
];

class QuestionManager {
  constructor(config = {}) {
    this.baseFilePath = config.baseFilePath;
    this.askedFilePath = config.askedFilePath;
    this.minDynamicBuffer = config.minDynamicBuffer || 25;
    this.questionPool = [];
    this.askedSet = new Set();
  }

  async init() {
    const [baseRaw, askedRaw] = await Promise.all([
      fs.readFile(this.baseFilePath, 'utf-8').catch(() => '[]'),
      fs.readFile(this.askedFilePath, 'utf-8').catch(() => '[]')
    ]);

    this.questionPool = JSON.parse(baseRaw);
    const askedIds = JSON.parse(askedRaw);
    this.askedSet = new Set(Array.isArray(askedIds) ? askedIds : []);

    await this.ensureBuffer();
  }

  async ensureBuffer() {
    const availableCount = this.questionPool.filter((q) => !this.askedSet.has(q.id)).length;
    if (availableCount >= this.minDynamicBuffer) {
      return;
    }

    const missing = this.minDynamicBuffer - availableCount;
    await this.replenishDynamicQuestions(Math.max(missing, 10));
  }

  async replenishDynamicQuestions(amount = 20) {
    const generated = [];
    
    // We favor static questions 80% of the time, math 20%
    const generators = [
      () => this.generateTurkishStaticQuestion(),
      () => this.generateTurkishStaticQuestion(),
      () => this.generateTurkishStaticQuestion(),
      () => this.generateTurkishStaticQuestion(),
      () => this.generateFallbackQuestions(1)[0]
    ];

    let attempts = 0;
    while (generated.length < amount && attempts < amount * 20) {
      attempts += 1;
      const candidate = generators[Math.floor(Math.random() * generators.length)]();
      if (!candidate) continue;

      const alreadyKnown = this.questionPool.some((item) => item.id === candidate.id) || generated.some((item) => item.id === candidate.id);
      if (!alreadyKnown) {
        generated.push(candidate);
      }
    }

    this.questionPool.push(...generated);
  }

  generateFallbackQuestions(amount = 10) {
    const generated = [];

    for (let i = 0; i < amount; i += 1) {
      const left = Math.floor(Math.random() * 70) + 10;
      const right = Math.floor(Math.random() * 40) + 5;
      const correct = left + right;
      const options = shuffle([
        `${correct}`,
        `${correct + 2}`,
        `${correct - 3}`,
        `${correct + 7}`
      ]);

      const question = `${left} + ${right} isleminin sonucu kactir?`;
      const correctIndex = options.findIndex((item) => Number(item) === correct);
      const id = toQuestionId(question, options, String(correct));

      generated.push({
        id,
        question,
        options,
        correctIndex,
        category: 'Dinamik Matematik'
      });
    }

    return generated;
  }

  generateTurkishStaticQuestion() {
    const template = TURKISH_STATIC_QUESTIONS[Math.floor(Math.random() * TURKISH_STATIC_QUESTIONS.length)];
    const options = shuffle(template.options);
    const correctOption = template.options[template.correctIndex];
    const correctIndex = options.findIndex((item) => item === correctOption);
    const id = toQuestionId(template.question, options, correctOption);

    return {
      id,
      question: template.question,
      options,
      correctIndex,
      category: template.category
    };
  }

  async markAsked(questionId) {
    this.askedSet.add(questionId);
    const askedList = Array.from(this.askedSet);
    await fs.writeFile(this.askedFilePath, JSON.stringify(askedList, null, 2), 'utf-8');
  }

  async getNextQuestion() {
    await this.ensureBuffer();

    const available = this.questionPool.filter((q) => !this.askedSet.has(q.id));
    if (available.length === 0) {
      await this.replenishDynamicQuestions(25);
    }

    const refreshed = this.questionPool.filter((q) => !this.askedSet.has(q.id));
    if (refreshed.length === 0) {
      throw new Error('Soru uretilemedi.');
    }

    const selected = refreshed[Math.floor(Math.random() * refreshed.length)];
    await this.markAsked(selected.id);
    return selected;
  }
}

module.exports = {
  QuestionManager
};
