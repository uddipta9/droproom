import React, { useState } from 'react';
import {
  Copy,
  Check,
  Download,
  FileText,
  FileCode,
  Link as LinkIcon,
  FileArchive,
  FileImage,
  File,
  Eye,
  Trash2
} from 'lucide-react';
import { formatFileSize, formatTimeAgo } from '../utils/helpers';

export default function SharedItemCard({ item, currentClientId, onDelete }) {
  const [copied, setCopied] = useState(false);
  const isSelf = item.senderId === currentClientId;

  const handleCopy = async () => {
    try {
      const textToCopy = item.type === 'file' ? item.fileUrl : item.content;
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy', err);
    }
  };

  const getFileIcon = (mimeType, fileName) => {
    if (mimeType?.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg)$/i.test(fileName)) {
      return <FileImage className="w-5 h-5 text-indigo-500" />;
    }
    if (mimeType?.includes('zip') || mimeType?.includes('tar') || /\.(zip|rar|7z|tar\.gz)$/i.test(fileName)) {
      return <FileArchive className="w-5 h-5 text-amber-500" />;
    }
    if (mimeType?.includes('pdf') || /\.(pdf|docx?|xlsx?)$/i.test(fileName)) {
      return <FileText className="w-5 h-5 text-rose-500" />;
    }
    return <File className="w-5 h-5 text-blue-500" />;
  };

  return (
    <div className="group relative bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-600 rounded-2xl p-4 shadow-sm hover:shadow-md transition-all duration-200 flex flex-col justify-between">
      {/* Header Info */}
      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2.5 pb-2 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <span
            className={`w-2 h-2 rounded-full ${
              isSelf ? 'bg-blue-500' : 'bg-emerald-500'
            }`}
          />
          <span className="font-semibold text-slate-700 dark:text-slate-200 truncate max-w-[140px]">
            {item.senderName} {isSelf && '(You)'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span>{formatTimeAgo(item.createdAt)}</span>
          {onDelete && (
            <button
              onClick={() => onDelete(item.id, item.storagePath)}
              title="Delete item"
              className="text-slate-400 hover:text-rose-500 p-1 rounded transition opacity-0 group-hover:opacity-100 focus:opacity-100"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Main Content Render */}
      <div className="my-1">
        {/* TEXT SNIPPET */}
        {item.type === 'text' && (
          <p className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words font-normal leading-relaxed">
            {item.content}
          </p>
        )}

        {/* LINK SNIPPET */}
        {item.type === 'link' && (
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400">
              <LinkIcon className="w-4 h-4 shrink-0" />
              <a
                href={item.content}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-medium underline underline-offset-2 break-all hover:text-blue-700 dark:hover:text-blue-300"
              >
                {item.content}
              </a>
            </div>
            {item.previewTitle && (
              <p className="text-xs text-slate-500 dark:text-slate-400">{item.previewTitle}</p>
            )}
          </div>
        )}

        {/* CODE BLOCK */}
        {item.type === 'code' && (
          <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900 text-slate-100 text-xs font-mono">
            <div className="flex items-center justify-between px-3 py-1.5 bg-slate-950/70 border-b border-slate-800 text-slate-400 text-[11px]">
              <div className="flex items-center gap-1.5">
                <FileCode className="w-3.5 h-3.5 text-blue-400" />
                <span>Snippet</span>
              </div>
              <span>{item.content.split('\n').length} lines</span>
            </div>
            <pre className="p-3 overflow-x-auto max-h-56 leading-relaxed select-text">
              <code>{item.content}</code>
            </pre>
          </div>
        )}

        {/* FILE OR IMAGE */}
        {item.type === 'file' && (
          <div className="space-y-3">
            {/* Image Preview if image */}
            {item.mimeType?.startsWith('image/') && item.fileUrl && (
              <div className="relative rounded-xl overflow-hidden max-h-64 bg-slate-100 dark:bg-slate-950 flex items-center justify-center border border-slate-200 dark:border-slate-800">
                <img
                  src={item.fileUrl}
                  alt={item.fileName || 'Shared file'}
                  className="w-full h-auto max-h-64 object-contain rounded-xl"
                  loading="lazy"
                />
              </div>
            )}

            {/* File info banner */}
            <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60">
              <div className="flex items-center gap-3 overflow-hidden">
                <div className="p-2 rounded-lg bg-white dark:bg-slate-700 shadow-xs shrink-0">
                  {getFileIcon(item.mimeType, item.fileName)}
                </div>
                <div className="overflow-hidden">
                  <div className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                    {item.fileName}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                    {formatFileSize(item.fileSize)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Action Footer */}
      <div className="mt-4 pt-3 flex items-center justify-end gap-2 border-t border-slate-100 dark:border-slate-800/80">
        {/* Copy Button */}
        <button
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition"
          title="Copy content / URL"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>

        {/* Download or Open Link */}
        {item.type === 'file' && item.fileUrl && (
          <a
            href={item.fileUrl}
            target="_blank"
            rel="noopener noreferrer"
            download={item.fileName || true}
            className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download</span>
          </a>
        )}

        {item.type === 'link' && (
          <a
            href={item.content}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Open</span>
          </a>
        )}
      </div>
    </div>
  );
}
