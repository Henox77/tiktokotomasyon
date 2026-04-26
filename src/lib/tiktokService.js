const { WebcastPushConnection } = require('tiktok-live-connector');

function normalizeUsername(username) {
  return String(username || '').trim().replace(/^@/, '');
}

class TikTokService {
  constructor({ username, sessionId, onChat, onFollow }) {
    this.username = normalizeUsername(username);
    this.sessionId = sessionId || process.env.TIKTOK_SESSION_ID || null;
    this.onChat = onChat;
    this.onFollow = onFollow;
    this.connection = null;
  }

  async isLive(usernameOverride) {
    const targetUsername = normalizeUsername(usernameOverride || this.username);
    if (!targetUsername) {
      return false;
    }

    try {
      const testConnection = new WebcastPushConnection(targetUsername, {
        fetchRoomInfoOnConnect: false,
        enableWebsocketUpgrade: false,
        enableRequestPolling: false,
        signProviderOptions: {
          host: 'https://sign.tiktok.live/'
        },
        requestOptions: {
          timeout: 60000
        },
        requestHeaders: {
          'User-Agent': 'com.zhiliaoapp.musically/2021808000 (Linux; U; Android 10; tr_TR; Pixel 4; Build/QQ3A.200805.001; Cronet/TTNet.8.0.50.3-HL)'
        }
      });

      const roomInfo = await testConnection.getRoomInfo();
      const isLive = Number(roomInfo?.status) === 2;
      return isLive ? roomInfo : null;
    } catch (error) {
      console.warn(`[TikTok] Canli durum okunamadi: ${error.message}`);
      return null;
    }
  }

  createConnection(username) {
    return new WebcastPushConnection(username, {
      enableRequestPolling: true, // Allow polling if WS upgrade is refused
      requestPollingIntervalMs: 2000,
      fetchRoomInfoOnConnect: false, // Disable to avoid 'status' of undefined error
      processInitialData: true,
      sessionId: this.sessionId || undefined,
      clientParams: {
        'app_name': 'tiktok_web',
        'version_code': '180800',
        'webcast_sdk_version': '1.3.0',
        'device_platform': 'web',
        'cookie_enabled': true,
        'screen_width': 1920,
        'screen_height': 1080,
        'browser_language': 'tr-TR',
        'browser_platform': 'Win32',
        'browser_name': 'mozilla',
        'browser_version': '5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      },
      requestHeaders: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Referer': 'https://www.tiktok.com/',
        'Origin': 'https://www.tiktok.com'
      },
      signProviderOptions: {
        host: 'https://sign.tiktok.live/'
      },
      requestOptions: {
        timeout: 60000 // Increase timeout to 60 seconds
      }
    });
  }

  async connect(roomId = null) {
    this.username = normalizeUsername(this.username);
    console.log(`[TikTok] Baglanti baslatiliyor: ${this.username} (RoomID: ${roomId || 'otomatik'})`);

    if (!this.username) {
      console.warn('[TikTok] Kullanıcı adı ayarlanmadı. Bağlantı yapılmayacak.');
      return false;
    }

    try {
      if (this.connection) {
        try { this.connection.disconnect(); } catch(e) {}
      }
      
      this.connection = this.createConnection(this.username);

      // Listeners must be attached to the active connection
      this.connection.on('chat', (data) => {
        console.log(`[TikTok] Mesaj geldi: @${data.nickname} -> ${data.comment}`);
        if (this.onChat) {
          this.onChat({
            userId: data.userId,
            nickname: data.nickname,
            comment: data.comment,
            profilePictureUrl: data.profilePictureUrl
          });
        }
      });

      this.connection.on('follow', (data) => {
        console.log(`[TikTok] Yeni takipci: @${data.nickname}`);
        if (this.onFollow) {
          this.onFollow({
            userId: data.userId,
            nickname: data.nickname,
            profilePictureUrl: data.profilePictureUrl
          });
        }
      });

      const state = await this.connection.connect(roomId);
      console.log(`[TikTok] Bağlandı. Oda ID: ${state.roomId}`);
      return true;
    } catch (error) {
      console.error(`[TikTok] Bağlantı hatası: ${error.message}`);
      if (String(error.message || '').includes('sessionId')) {
        console.error('[TikTok] Request polling icin gecerli bir TIKTOK_SESSION_ID gerekli.');
      }
      console.error(error);
      return false;
    }
  }
}

module.exports = {
  TikTokService
};
