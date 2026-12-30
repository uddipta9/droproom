import React, { useState, useRef, useEffect } from 'react';
import {
  Upload,
  Send,
  FileCode,
  Link as LinkIcon,
  Type,
  Paperclip,
  Loader2,
  X
} from 'lucide-react';
import { detectSnippetType } from '../utils/helpers';

export default function SharingInput({ onSendText, onUploadFiles, uploading, uploadProgress }) {
  const [text, setText] = useState('');
  const [mode, setMode] = useState('auto'); // 'auto' | 'code'
  const fileInputRef = useRef(null);
  const textareaRef = useRef(null);

  // Auto-grow textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 180) + 'px';
    }
  }, [text]);

  const handleSend = () => {
    if (!text.trim()) return;
    let type = mode === 'code' ? 'code' : detectSnippetType(text);
    onSendText(text.trim(), type);
    setText('');
    setMode('auto');
  };

  const handleKeyDown = (e) => {
    // Send on Enter (unless Shift+Enter is pressed)
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleFileChange = (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) {
      onUploadFiles(files);
      e.target.value = '';
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-lg p-3 sm:p-4">
      {/* Uploading progress indicator */}
      {uploading && (
        <div className="mb-3 px-3 py-2 bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-900 rounded-xl flex items-center justify-between text-xs text-blue-600 dark:text-blue-400">
          <div className="flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
            <span className="font-medium">Uploading file to room...</span>
          </div>
          <span className="font-mono font-bold">{Math.round(uploadProgress)}%</span>
        </div>
      )}

      {/* Input area */}
      <div className="relative">
        <textarea
          ref={textareaRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Paste or type text, link, code snippet, or drop files here... (Enter to send, Shift+Enter for newline)"
          rows={2}
          className={`w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 transition resize-none ${
            mode === 'code' ? 'font-mono text-xs' : ''
          }`}
        />
      </div>

      {/* Action Toolbar */}
      <div className="mt-2.5 flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-1 sm:gap-2">
          {/* File Picker Button */}
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            multiple
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 transition"
            title="Upload Files (PDF, Image, ZIP, Video)"
          >
            <Paperclip className="w-3.5 h-3.5 text-blue-500" />
            <span className="hidden sm:inline">Attach File</span>
          </button>

          {/* Mode switch: Auto vs Force Code */}
          <button
            type="button"
            onClick={() => setMode((prev) => (prev === 'code' ? 'auto' : 'code'))}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition ${
              mode === 'code'
                ? 'bg-blue-50 dark:bg-blue-950/80 border-blue-400 text-blue-600 dark:text-blue-400'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            title="Toggle Code block mode"
          >
            <FileCode className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Code Mode</span>
          </button>
        </div>

        {/* Send Button */}
        <button
          type="button"
          onClick={handleSend}
          disabled={!text.trim() || uploading}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:pointer-events-none text-white shadow-sm transition"
        >
          <span>Share</span>
          <Send className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
