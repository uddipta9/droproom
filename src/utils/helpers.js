// Utility helpers for device detection, IDs, formatting, and file helpers

export function getDeviceDetails() {
  const userAgent = navigator.userAgent || '';
  let os = 'Unknown OS';
  let type = 'Desktop';

  if (/android/i.test(userAgent)) {
    os = 'Android';
    type = 'Mobile';
  } else if (/iPad|iPhone|iPod/.test(userAgent) && !window.MSStream) {
    os = /iPad/.test(userAgent) ? 'iPad' : 'iPhone';
    type = 'Mobile';
  } else if (/Macintosh|Mac OS X/.test(userAgent)) {
    os = 'macOS';
  } else if (/Windows/.test(userAgent)) {
    os = 'Windows';
  } else if (/Linux/.test(userAgent)) {
    os = 'Linux';
  }

  const animals = [
    'Falcon', 'Otter', 'Panda', 'Cheetah', 'Eagle', 'Fox',
    'Dolphin', 'Tiger', 'Wolf', 'Hawk', 'Koala', 'Lynx', 'Badger', 'Swan'
  ];
  const adjectives = [
    'Swift', 'Silent', 'Cosmic', 'Bright', 'Clever', 'Agile',
    'Brave', 'Gentle', 'Golden', 'Shadow', 'Mystic', 'Rapid'
  ];

  const randomName = `${adjectives[Math.floor(Math.random() * adjectives.length)]} ${animals[Math.floor(Math.random() * animals.length)]}`;

  let clientId = localStorage.getItem('droproom_client_id');
  if (!clientId) {
    clientId = 'user_' + Math.random().toString(36).substring(2, 10);
    localStorage.setItem('droproom_client_id', clientId);
  }

  let storedName = localStorage.getItem('droproom_client_name');
  if (!storedName) {
    storedName = randomName;
    localStorage.setItem('droproom_client_name', storedName);
  }

  return {
    clientId,
    deviceName: storedName,
    os,
    deviceType: type,
  };
}

export function generateRoomCode() {
  // 6-digit room code (100000 - 999999)
  return Math.floor(100000 + Math.random() * 900000).toString();
}

export function formatFileSize(bytes) {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

export function formatTimeAgo(timestamp) {
  if (!timestamp) return '';
  const seconds = Math.floor((Date.now() - timestamp) / 1000);
  if (seconds < 60) return 'Just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ago`;
}

export function detectSnippetType(text) {
  if (!text) return 'text';
  const trimmed = text.trim();
  // Check if link
  if (/^https?:\/\/[^\s]+$/i.test(trimmed)) {
    return 'link';
  }
  // Check if multiline code-like snippet
  const codePatterns = [
    /^(import|export|const|let|var|function|class|def|public|private)\b/,
    /[{};=><][\r\n]/,
    /<\/?[\w\s="'-]+>/,
    /^\s*[{\[]/
  ];
  if (trimmed.includes('\n') && codePatterns.some((p) => p.test(trimmed))) {
    return 'code';
  }
  return 'text';
}
