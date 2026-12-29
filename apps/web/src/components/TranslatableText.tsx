import React, { useState, useEffect, useRef } from 'react';
import { Languages, RotateCcw } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { translateContent } from '../lib/api';

interface TranslatableTextProps {
  text: string;
  title?: string;
  titleClassName?: string;
  sourceLang?: string;
  className?: string;
  compact?: boolean;
  allowAuto?: boolean;
}

export const TranslatableText: React.FC<TranslatableTextProps> = ({
  text,
  title,
  titleClassName = '',
  sourceLang = 'auto',
  className = '',
  compact = false,
  allowAuto = true,
}) => {
  const { selectedLang, autoTranslate, t, notify } = useApp();
  const [translated, setTranslated] = useState<string | null>(null);
  const [translatedTitle, setTranslatedTitle] = useState<string | null>(null);
  const [detected, setDetected] = useState<string>(sourceLang);
  const [provider, setProvider] = useState<string>('');
  const [showTranslated, setShowTranslated] = useState(false);
  const [loading, setLoading] = useState(false);
  const userManuallyReverted = useRef(false);

  // Reset cached component state whenever target language or source text changes!
  useEffect(() => {
    setTranslated(null);
    setTranslatedTitle(null);
    setProvider('');
    setShowTranslated(false);
    setDetected(sourceLang);
    userManuallyReverted.current = false;
  }, [selectedLang, text, title, sourceLang]);

  const normalizedSource = detected !== 'auto' ? detected.toLowerCase().split('-')[0] : 'auto';
  const sameLang = normalizedSource === selectedLang;

  // Auto-translate when global Auto-Translate mode is ON and text differs from selected UI language
  useEffect(() => {
    if (!allowAuto || !autoTranslate || sameLang || !text.trim() || userManuallyReverted.current) return;
    let cancelled = false;
    setLoading(true);
    Promise.all([
      translateContent(text, selectedLang, sourceLang),
      title ? translateContent(title, selectedLang, sourceLang) : Promise.resolve(null),
    ])
      .then(([res, titleRes]) => {
        if (cancelled) return;
        setDetected(res.sourceLang);
        setProvider(res.provider);
        if (res.sourceLang !== selectedLang && res.translatedText !== text) {
          setTranslated(res.translatedText);
          if (titleRes && titleRes.translatedText !== title) {
            setTranslatedTitle(titleRes.translatedText);
          }
          setShowTranslated(true);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [allowAuto, autoTranslate, sameLang, text, title, selectedLang, sourceLang]);

  const handleToggle = async (e?: React.MouseEvent<HTMLButtonElement>) => {
    e?.preventDefault();
    e?.stopPropagation();
    if (showTranslated) {
      userManuallyReverted.current = true;
      setShowTranslated(false);
      return;
    }
    userManuallyReverted.current = false;
    if (translated) {
      setShowTranslated(true);
      return;
    }
    setLoading(true);
    try {
      const [res, titleRes] = await Promise.all([
        translateContent(text, selectedLang, sourceLang),
        title ? translateContent(title, selectedLang, sourceLang) : Promise.resolve(null),
      ]);
      if (res.provider !== 'offline-passthrough' && res.translatedText && res.translatedText !== text) {
        setTranslated(res.translatedText);
        if (titleRes && titleRes.translatedText !== title) {
          setTranslatedTitle(titleRes.translatedText);
        }
        setDetected(res.sourceLang);
        setProvider(res.provider);
        setShowTranslated(true);
      } else {
        setShowTranslated(false);
        notify(
          selectedLang === 'vi'
            ? 'Dịch vụ dịch trực tuyến đang bận — giữ nguyên nội dung gốc.'
            : 'Live translation unavailable right now — showing original text.',
          'info'
        );
      }
    } catch {
      setShowTranslated(false);
      notify(t('translateFailed'), 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-1.5" data-no-translate="true">
      {title ? <h2 className={titleClassName}>{showTranslated && translatedTitle ? translatedTitle : title}</h2> : null}
      <p className={className}>{showTranslated && translated ? translated : text}</p>
      {!sameLang && text.trim().length > 0 && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleToggle}
            disabled={loading}
            className={`inline-flex items-center gap-1.5 min-h-[34px] py-1.5 px-2.5 -ms-2.5 rounded-lg text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50/70 dark:hover:bg-indigo-950/40 hover:underline font-medium cursor-pointer ${
              compact ? 'text-xs' : 'text-[13px]'
            }`}
          >
            {showTranslated ? (
              <>
                <RotateCcw className="w-3 h-3" /> {t('showOriginal')} ({detected.toUpperCase()})
              </>
            ) : (
              <>
                <Languages className="w-3.5 h-3.5" />{' '}
                {loading
                  ? t('translating')
                  : translated
                  ? selectedLang === 'vi'
                    ? 'Xem bản dịch'
                    : `${t('translate')} → ${selectedLang.toUpperCase()}`
                  : `${t('translate')} → ${selectedLang.toUpperCase()}`}
              </>
            )}
          </button>

        </div>
      )}
    </div>
  );
};
