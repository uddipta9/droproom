import React, { useState, useEffect, useRef } from 'react';
import {
  ref,
  set,
  push,
  onValue,
  onDisconnect,
  remove,
  get,
  serverTimestamp
} from 'firebase/database';
import {
  ref as sRef,
  uploadBytesResumable,
  getDownloadURL,
  deleteObject,
  listAll
} from 'firebase/storage';
import {
  Sun,
  Moon,
  Share2,
  Trash2,
  LogOut,
  QrCode,
  Radio,
  Clock,
  ArrowRight,
  PlusCircle,
  KeyRound,
  ShieldAlert,
  Sparkles,
  AlertCircle
} from 'lucide-react';

import { rtdb, storage, ensureAuth, isFirebaseConfigured } from './firebase';
import { getDeviceDetails, generateRoomCode, detectSnippetType } from './utils/helpers';
import PresenceBar from './components/PresenceBar';
import SharingInput from './components/SharingInput';
import SharedItemCard from './components/SharedItemCard';
import RoomModal from './components/RoomModal';

export default function App() {
  // Theme state (Dark / Light)
  const [darkMode, setDarkMode] = useState(() => {
    return (
      localStorage.getItem('droproom_theme') === 'dark' ||
      (!('droproom_theme' in localStorage) &&
        window.matchMedia('(prefers-color-scheme: dark)').matches)
    );
  });

  // Client & Room State
  const [clientInfo] = useState(() => getDeviceDetails());
  const [roomId, setRoomId] = useState('');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [roomActive, setRoomActive] = useState(false);
  const [roomMeta, setRoomMeta] = useState(null);
  const [users, setUsers] = useState({});
  const [items, setItems] = useState([]);
  const [timeLeft, setTimeLeft] = useState('');
  const [showShareModal, setShowShareModal] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState(null);

  const dragCounter = useRef(0);

  // Sync dark class on root document
  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('droproom_theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('droproom_theme', 'light');
    }
  }, [darkMode]);

  // Read room code from URL query parameter ?room=XXXXXX
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlRoom = params.get('room');
    if (urlRoom && /^[0-9]{6}$/.test(urlRoom)) {
      setJoinCodeInput(urlRoom);
      joinRoom(urlRoom);
    }
  }, []);

  // Set message helper
  const notify = (text, type = 'info') => {
    setStatusMessage({ text, type });
    setTimeout(() => setStatusMessage(null), 4000);
  };

  // 1-Hour Expiration countdown
  useEffect(() => {
    if (!roomMeta?.expiresAt) return;
    const interval = setInterval(() => {
      const remaining = roomMeta.expiresAt - Date.now();
      if (remaining <= 0) {
        setTimeLeft('Expired');
        notify('Room timer expired. Auto-cleaning room...', 'info');
        destroyRoom(true);
      } else {
        const mins = Math.floor(remaining / 60000);
        const secs = Math.floor((remaining % 60000) / 1000);
        setTimeLeft(`${mins}m ${secs < 10 ? '0' : ''}${secs}s`);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [roomMeta]);

  // Firebase Presence & Realtime Room Listeners
  useEffect(() => {
    if (!roomId || !roomActive || !rtdb) return;

    let presenceRef = null;

    const setupListeners = async () => {
      await ensureAuth();

      // 1. Presence registration
      presenceRef = ref(rtdb, `rooms/${roomId}/presence/${clientInfo.clientId}`);
      await set(presenceRef, {
        name: clientInfo.deviceName,
        device: clientInfo.os,
        deviceType: clientInfo.deviceType,
        joinedAt: Date.now(),
      });
      // Set disconnect hook to automatically remove user on tab close/disconnect
      onDisconnect(presenceRef).remove();

      // 2. Listen to presence changes
      const allPresenceRef = ref(rtdb, `rooms/${roomId}/presence`);
      const unsubPresence = onValue(allPresenceRef, (snapshot) => {
        const val = snapshot.val() || {};
        setUsers(val);
      });

      // 3. Listen to metadata
      const metaRef = ref(rtdb, `rooms/${roomId}/meta`);
      const unsubMeta = onValue(metaRef, (snapshot) => {
        const data = snapshot.val();
        if (!data) {
          // Room was destroyed
          notify('The room was closed or destroyed.', 'info');
          exitRoomLocal();
        } else {
          setRoomMeta(data);
        }
      });

      // 4. Listen to items shared
      const itemsRef = ref(rtdb, `rooms/${roomId}/items`);
      const unsubItems = onValue(itemsRef, (snapshot) => {
        const data = snapshot.val() || {};
        const parsed = Object.entries(data)
          .map(([id, item]) => ({ id, ...item }))
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        setItems(parsed);
      });

      return () => {
        unsubPresence();
        unsubMeta();
        unsubItems();
        if (presenceRef) remove(presenceRef);
      };
    };

    const cleanupPromise = setupListeners();

    return () => {
      cleanupPromise.then((cleanup) => cleanup && cleanup());
    };
  }, [roomId, roomActive]);

  // Global Clipboard (Ctrl+V) handler for room
  useEffect(() => {
    if (!roomActive) return;

    const handlePaste = async (e) => {
      const clipboardData = e.clipboardData;
      if (!clipboardData) return;

      // Handle pasted files or images
      const files = Array.from(clipboardData.files || []);
      if (files.length > 0) {
        e.preventDefault();
        uploadFiles(files);
        return;
      }

      // Handle pasted text if outside input
      const activeTagName = document.activeElement?.tagName?.toLowerCase();
      if (activeTagName !== 'input' && activeTagName !== 'textarea') {
        const pastedText = clipboardData.getData('text');
        if (pastedText && pastedText.trim()) {
          e.preventDefault();
          handleSendText(pastedText.trim(), detectSnippetType(pastedText));
        }
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [roomActive, roomId, clientInfo]);

  // Drag and Drop Handling
  const handleDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current += 1;
    if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
      setDragActive(true);
    }
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current -= 1;
    if (dragCounter.current === 0) {
      setDragActive(false);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    dragCounter.current = 0;

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      uploadFiles(Array.from(e.dataTransfer.files));
    }
  };

  // Actions: Create Room
  const createRoom = async () => {
    if (!isFirebaseConfigured) {
      notify('Firebase is not configured yet. Add your .env credentials.', 'error');
      return;
    }
    try {
      await ensureAuth();
      const newCode = generateRoomCode();
      const metaRef = ref(rtdb, `rooms/${newCode}/meta`);
      const now = Date.now();
      const oneHour = 60 * 60 * 1000;

      await set(metaRef, {
        createdBy: clientInfo.clientId,
        createdAt: now,
        expiresAt: now + oneHour,
      });

      setRoomId(newCode);
      setRoomActive(true);
      window.history.pushState({}, '', `?room=${newCode}`);
      setShowShareModal(true);
      notify(`Room #${newCode} created successfully!`, 'success');
    } catch (err) {
      console.error(err);
      notify('Could not create room: ' + err.message, 'error');
    }
  };

  // Actions: Join Room
  const joinRoom = async (codeToJoin) => {
    const target = (codeToJoin || joinCodeInput || '').trim();
    if (!/^[0-9]{6}$/.test(target)) {
      notify('Please enter a valid 6-digit room code.', 'error');
      return;
    }
    if (!isFirebaseConfigured) {
      notify('Firebase is not configured yet. Add your .env credentials.', 'error');
      return;
    }
    try {
      await ensureAuth();
      const snapshot = await get(ref(rtdb, `rooms/${target}/meta`));
      if (!snapshot.exists()) {
        notify('Room does not exist or has expired.', 'error');
        return;
      }
      setRoomId(target);
      setRoomActive(true);
      window.history.pushState({}, '', `?room=${target}`);
      notify(`Joined room #${target}`, 'success');
    } catch (err) {
      console.error(err);
      notify('Failed to join room: ' + err.message, 'error');
    }
  };

  // Actions: Exit Room (leave presence without wiping others)
  const exitRoomLocal = () => {
    if (rtdb && roomId) {
      const presenceRef = ref(rtdb, `rooms/${roomId}/presence/${clientInfo.clientId}`);
      remove(presenceRef).catch(() => {});
    }
    setRoomActive(false);
    setRoomId('');
    setRoomMeta(null);
    setUsers({});
    setItems([]);
    window.history.pushState({}, '', window.location.pathname);
  };

  // Actions: Destroy Room (Wipe all data & storage files)
  const destroyRoom = async (silent = false) => {
    if (!roomId) return;
    if (!silent && !window.confirm('Are you sure you want to destroy this room? All shared files, messages and presence data will be permanently wiped for everyone.')) {
      return;
    }

    try {
      await ensureAuth();

      // Delete storage files under rooms/{roomId}/
      if (storage) {
        try {
          const roomStorageFolder = sRef(storage, `rooms/${roomId}`);
          const listRes = await listAll(roomStorageFolder);
          await Promise.all(listRes.items.map((item) => deleteObject(item)));
        } catch (storageErr) {
          console.warn('Storage wipe notice:', storageErr);
        }
      }

      // Delete Database room tree
      if (rtdb) {
        await remove(ref(rtdb, `rooms/${roomId}`));
      }

      if (!silent) notify('Room completely wiped.', 'info');
      exitRoomLocal();
    } catch (err) {
      console.error(err);
      notify('Failed to wipe room: ' + err.message, 'error');
    }
  };

  // Send Text / Snippet / Code / Link
  const handleSendText = async (content, type = 'text') => {
    if (!roomId || !roomActive) return;
    try {
      await ensureAuth();
      const itemsRef = ref(rtdb, `rooms/${roomId}/items`);
      const newItemRef = push(itemsRef);
      await set(newItemRef, {
        type,
        content,
        senderId: clientInfo.clientId,
        senderName: clientInfo.deviceName,
        createdAt: Date.now(),
      });
    } catch (err) {
      console.error(err);
      notify('Failed to share snippet: ' + err.message, 'error');
    }
  };

  // Upload Files to Firebase Storage
  const uploadFiles = async (filesList) => {
    if (!roomId || !roomActive || !filesList || filesList.length === 0) return;
    if (!storage) {
      notify('Firebase Storage is not enabled or configured.', 'error');
      return;
    }

    try {
      await ensureAuth();
      setUploading(true);

      for (const file of filesList) {
        // Enforce 50MB limit per file
        if (file.size > 50 * 1024 * 1024) {
          notify(`File ${file.name} exceeds 50MB limit.`, 'error');
          continue;
        }

        const safeFileName = `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
        const filePath = `rooms/${roomId}/${safeFileName}`;
        const fileStorageRef = sRef(storage, filePath);

        const uploadTask = uploadBytesResumable(fileStorageRef, file, {
          contentType: file.type || 'application/octet-stream',
        });

        await new Promise((resolve, reject) => {
          uploadTask.on(
            'state_changed',
            (snapshot) => {
              const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
              setUploadProgress(progress);
            },
            (error) => reject(error),
            async () => {
              const downloadUrl = await getDownloadURL(uploadTask.snapshot.ref);
              const itemsRef = ref(rtdb, `rooms/${roomId}/items`);
              const newItemRef = push(itemsRef);
              await set(newItemRef, {
                type: 'file',
                fileName: file.name,
                fileSize: file.size,
                mimeType: file.type || 'application/octet-stream',
                fileUrl: downloadUrl,
                storagePath: filePath,
                senderId: clientInfo.clientId,
                senderName: clientInfo.deviceName,
                createdAt: Date.now(),
              });
              resolve();
            }
          );
        });
      }

      notify('File(s) shared successfully!', 'success');
    } catch (err) {
      console.error(err);
      notify('Upload failed: ' + err.message, 'error');
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  // Delete Individual Item
  const handleDeleteItem = async (itemId, storagePath) => {
    try {
      await ensureAuth();
      if (storagePath && storage) {
        try {
          await deleteObject(sRef(storage, storagePath));
        } catch (e) {
          console.warn('Storage item already removed:', e);
        }
      }
      if (rtdb && roomId) {
        await remove(ref(rtdb, `rooms/${roomId}/items/${itemId}`));
      }
    } catch (err) {
      console.error(err);
      notify('Failed to delete item: ' + err.message, 'error');
    }
  };

  const shareableUrl = `${window.location.origin}${window.location.pathname}?room=${roomId}`;

  return (
    <div
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="min-h-screen flex flex-col justify-between selection:bg-blue-500 selection:text-white"
    >
      {/* Drag & Drop Overlay */}
      {dragActive && (
        <div className="fixed inset-0 z-50 bg-blue-600/90 backdrop-blur-sm flex flex-col items-center justify-center text-white pointer-events-none p-6 text-center animate-fade-up">
          <div className="p-6 rounded-3xl bg-white/10 border-2 border-dashed border-white/50 mb-4 animate-bounce">
            <Radio className="w-16 h-16" />
          </div>
          <h2 className="text-3xl font-extrabold tracking-tight">Drop files to share instantly</h2>
          <p className="text-blue-100 mt-2 text-sm max-w-md">
            Any image, document, ZIP, or code file will be sent directly to everyone in room #{roomId}.
          </p>
        </div>
      )}

      {/* Floating Status Notification */}
      {statusMessage && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 animate-fade-up">
          <div
            className={`px-4 py-2.5 rounded-full shadow-lg text-xs sm:text-sm font-medium flex items-center gap-2 border ${
              statusMessage.type === 'error'
                ? 'bg-rose-50 dark:bg-rose-950 text-rose-600 dark:text-rose-300 border-rose-200 dark:border-rose-900'
                : statusMessage.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900'
                : 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 border-slate-700'
            }`}
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{statusMessage.text}</span>
          </div>
        </div>
      )}

      {/* Top Navbar */}
      <header className="sticky top-0 z-40 bg-white/80 dark:bg-slate-950/80 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between">
          {/* Brand */}
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-md shadow-blue-500/20">
              <Radio className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <span className="font-extrabold tracking-tight text-lg text-slate-900 dark:text-white">
                Drop<span className="text-blue-600 dark:text-blue-400">Room</span>
              </span>
              <span className="hidden sm:inline-block ml-2 text-[11px] font-semibold uppercase px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800">
                Peer Ephemeral
              </span>
            </div>
          </div>

          {/* Top Actions */}
          <div className="flex items-center gap-2">
            {/* Theme toggle */}
            <button
              onClick={() => setDarkMode(!darkMode)}
              className="p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
              title="Toggle Dark / Light theme"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Room active actions */}
            {roomActive && (
              <>
                <button
                  onClick={() => setShowShareModal(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 transition"
                >
                  <QrCode className="w-4 h-4" />
                  <span className="hidden sm:inline">Room QR</span>
                </button>

                <button
                  onClick={() => destroyRoom(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-rose-50 dark:bg-rose-950 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900 hover:bg-rose-100 transition"
                  title="Destroy room and wipe all files"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Destroy</span>
                </button>

                <button
                  onClick={exitRoomLocal}
                  className="p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 transition"
                  title="Leave Room"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Body */}
      <main className="max-w-5xl mx-auto px-4 py-6 w-full flex-1">
        {/* Firebase unconfigured warning banner */}
        {!isFirebaseConfigured && (
          <div className="mb-6 p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs sm:text-sm flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 shrink-0 text-amber-500 mt-0.5" />
            <div>
              <p className="font-semibold">Firebase Credentials Required</p>
              <p className="mt-0.5 opacity-90">
                Please create your Firebase project, copy credentials into <code className="font-mono font-bold">.env</code> (or set Environment Variables in Vercel), and reload the page.
              </p>
            </div>
          </div>
        )}

        {!roomActive ? (
          /* LOBBY / HERO SECTION */
          <div className="py-8 sm:py-16 max-w-2xl mx-auto text-center space-y-8 animate-fade-up">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-medium bg-blue-50 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400 border border-blue-200/80 dark:border-blue-800">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Zero-login &bull; End-to-end Ephemeral &bull; 6-Digit Rooms</span>
            </div>

            <div>
              <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-slate-900 dark:text-white">
                Fast Real-Time Sharing across any device.
              </h1>
              <p className="mt-3 text-slate-600 dark:text-slate-400 text-base sm:text-lg">
                Snapdrop convenience combined with persistent 6-digit room codes. Share links, code, clips, and high-res files instantly without downloading an app.
              </p>
            </div>

            {/* Room Creation & Join Box */}
            <div className="bg-white dark:bg-slate-900 p-6 sm:p-8 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xl space-y-6">
              {/* Instant Room Creation */}
              <div>
                <button
                  onClick={createRoom}
                  className="w-full py-4 px-6 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-base shadow-lg shadow-blue-500/25 flex items-center justify-center gap-2 transition hover:-translate-y-0.5 active:translate-y-0"
                >
                  <PlusCircle className="w-5 h-5" />
                  <span>Create Instant Room</span>
                </button>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
                  Auto-generates a 6-digit code & QR link. Valid for 1 hour or until destroyed.
                </p>
              </div>

              {/* Divider */}
              <div className="relative flex items-center justify-center">
                <div className="border-t border-slate-200 dark:border-slate-800 w-full" />
                <span className="bg-white dark:bg-slate-900 px-3 text-xs uppercase tracking-wider text-slate-400 font-semibold absolute">
                  Or Join Existing
                </span>
              </div>

              {/* Join with Code */}
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <KeyRound className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    maxLength={6}
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value.replace(/[^0-9]/g, ''))}
                    onKeyDown={(e) => e.key === 'Enter' && joinRoom()}
                    placeholder="Enter 6-Digit Room Code"
                    className="w-full pl-10 pr-4 py-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono tracking-widest text-center text-lg font-bold text-slate-900 dark:text-white placeholder:text-slate-400 placeholder:text-sm placeholder:font-sans placeholder:tracking-normal focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
                  />
                </div>
                <button
                  onClick={() => joinRoom()}
                  disabled={joinCodeInput.trim().length !== 6}
                  className="py-3.5 px-6 rounded-2xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 font-bold text-sm disabled:opacity-40 disabled:pointer-events-none flex items-center justify-center gap-1.5 transition"
                >
                  <span>Join Room</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Quick Feature Badges */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-left pt-4">
              <div className="p-3.5 rounded-2xl bg-slate-100/70 dark:bg-slate-900/70 border border-slate-200/60 dark:border-slate-800/60">
                <span className="text-xl">⚡</span>
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 mt-1">Real-Time Sync</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Firebase Live RTDB</p>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-100/70 dark:bg-slate-900/70 border border-slate-200/60 dark:border-slate-800/60">
                <span className="text-xl">📋</span>
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 mt-1">Direct Paste</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Ctrl+V text or images</p>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-100/70 dark:bg-slate-900/70 border border-slate-200/60 dark:border-slate-800/60">
                <span className="text-xl">📁</span>
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 mt-1">Files & Media</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">PDF, ZIP, Video, Photos</p>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-100/70 dark:bg-slate-900/70 border border-slate-200/60 dark:border-slate-800/60">
                <span className="text-xl">⏱️</span>
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 mt-1">Auto-Erase</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">1-Hr TTL & Wipe button</p>
              </div>
            </div>
          </div>
        ) : (
          /* ACTIVE ROOM VIEW */
          <div className="space-y-6">
            {/* Room Header Strip */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="px-3.5 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400 font-mono font-black text-xl tracking-wider">
                  {roomId}
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <span>Live Room</span>
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                  </h2>
                  <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                    <Clock className="w-3 h-3 text-slate-400" />
                    <span>Auto-wipes in:</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-300 font-mono">
                      {timeLeft || '60m'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Connected Presence Bar */}
              <PresenceBar users={users} currentClientId={clientInfo.clientId} />
            </div>

            {/* Sharing Input Area */}
            <SharingInput
              onSendText={handleSendText}
              onUploadFiles={uploadFiles}
              uploading={uploading}
              uploadProgress={uploadProgress}
            />

            {/* Shared Stream Items */}
            <div className="space-y-4">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Shared Feed ({items.length})
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Drag & drop files or press Ctrl+V anywhere
                </span>
              </div>

              {items.length === 0 ? (
                <div className="border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-3xl p-12 text-center text-slate-400 dark:text-slate-500">
                  <Share2 className="w-10 h-10 mx-auto mb-2 opacity-50" />
                  <p className="text-sm font-medium">Nothing shared yet in this room.</p>
                  <p className="text-xs mt-1">
                    Send a text note, code snippet, link, or drop a file to share with connected devices.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {items.map((item) => (
                    <SharedItemCard
                      key={item.id}
                      item={item}
                      currentClientId={clientInfo.clientId}
                      onDelete={handleDeleteItem}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Share QR Modal */}
      {showShareModal && (
        <RoomModal
          roomCode={roomId}
          shareUrl={shareableUrl}
          onClose={() => setShowShareModal(false)}
        />
      )}

      {/* Footer */}
      <footer className="py-4 border-t border-slate-200 dark:border-slate-800/80 text-center text-xs text-slate-400 dark:text-slate-500">
        DropRoom &bull; Peer-to-Peer Ephemeral Sharing &bull; Zero Backend Server Cost
      </footer>
    </div>
  );
}
