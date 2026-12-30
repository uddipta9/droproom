import React from 'react';
import { Smartphone, Monitor, UserCheck } from 'lucide-react';

export default function PresenceBar({ users, currentClientId }) {
  const userList = Object.entries(users || {}).map(([id, data]) => ({
    id,
    ...data,
  }));

  return (
    <div className="flex items-center gap-2 overflow-x-auto py-1 scrollbar-none">
      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 shrink-0">
        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
        <span>{userList.length} Connected</span>
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto pl-1">
        {userList.map((user) => {
          const isSelf = user.id === currentClientId;
          return (
            <div
              key={user.id}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border shrink-0 transition ${
                isSelf
                  ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 font-medium'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {user.deviceType === 'Mobile' ? (
                <Smartphone className="w-3.5 h-3.5 opacity-70" />
              ) : (
                <Monitor className="w-3.5 h-3.5 opacity-70" />
              )}
              <span className="truncate max-w-[110px]">{user.name}</span>
              {isSelf && <UserCheck className="w-3 h-3 text-blue-500 shrink-0" />}
            </div>
          );
        })}
      </div>
    </div>
  );
}
