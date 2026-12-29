'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Volume2, Square, RotateCcw } from 'lucide-react';
import { useLanguage } from '@/lib/i18n';
import { useAuth } from '@/lib/authContext';
import { VoiceContextKey, WEB_VOICE_MANIFEST } from '@/lib/voiceManifest';

export function VoiceGuidanceCard({ contextKey }: { contextKey: VoiceContextKey }) {
  const { lang, t } = useLanguage();
  const { hasRole } = useAuth();
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasPlayedOnce, setHasPlayedOnce] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const hideVoiceForWebRoles = hasRole(
    'SUPERVISOR',
    'SUPER_ADMIN',
    'ADMIN',
    'DEPARTMENT_OFFICER'
  );
  const entry = WEB_VOICE_MANIFEST[lang]?.[contextKey] || WEB_VOICE_MANIFEST.en[contextKey];

  const stopAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setIsPlaying(false);
  };

  useEffect(() => {
    stopAudio();
    setHasPlayedOnce(false);
    return () => stopAudio();
  }, [lang, contextKey]);

  if (hideVoiceForWebRoles) {
    return null;
  }

  const handlePlay = () => {
    if (isPlaying) {
      stopAudio();
      return;
    }
    if (!entry.audioAssetPath) {
      return;
    }

    const audio = new Audio(entry.audioAssetPath);
    audioRef.current = audio;
    audio.onended = () => {
      setIsPlaying(false);
      setHasPlayedOnce(true);
    };
    audio.onerror = () => {
      setIsPlaying(false);
    };
    setIsPlaying(true);
    setHasPlayedOnce(true);
    audio.play().catch(() => {
      setIsPlaying(false);
    });
  };

  return (
    <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-start gap-3">
        <div
          aria-hidden="true"
          className="h-10 w-10 shrink-0 rounded-full bg-blue-100 text-blue-800 flex items-center justify-center"
        >
          <Volume2 className="w-5 h-5" />
        </div>
        <div className="space-y-1">
          <p className="text-sm font-bold text-slate-900">{t('listenTitle')}</p>
          <p className="text-xs text-slate-800">{entry.guidanceText}</p>
          {!entry.audioAssetPath && (
            <p className="text-[11px] text-amber-800 font-medium">
              {t('audioMissingNotice')} ({entry.expectedFileName})
            </p>
          )}
        </div>
      </div>

      {entry.audioAssetPath && (
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handlePlay}
            aria-label={isPlaying ? t('stopBtn') : hasPlayedOnce ? t('replayBtn') : t('listenBtn')}
            className="min-h-10 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold flex items-center gap-1.5 transition"
          >
            {isPlaying ? (
              <>
                <Square className="w-3.5 h-3.5" />
                <span>{t('stopBtn')}</span>
              </>
            ) : hasPlayedOnce ? (
              <>
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t('replayBtn')}</span>
              </>
            ) : (
              <>
                <Volume2 className="w-4 h-4" />
                <span>{t('listenBtn')}</span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
