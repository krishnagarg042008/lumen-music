import React, { memo, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

const MiniPlayerPiP = memo(function MiniPlayerPiP({
  pipWindow,
  track,
  palette,
  isPlaying,
  onTogglePlay,
  onNext,
  onPrev,
  clockRef,
  duration,
  lyricsData,
  syncOffset,
}) {
  const [liveTime, setLiveTime] = useState(0);

  // 200ms interval (5fps) is plenty for line-level lyrics & progress bar — 12x lighter than 60fps
  useEffect(() => {
    if (!pipWindow) return;
    const sync = () => {
      const c = clockRef?.current;
      if (c && c.playing) {
        setLiveTime(c.baseTime + (performance.now() - c.capturedAt) / 1000);
      } else if (c) {
        setLiveTime(c.baseTime);
      }
    };
    sync();
    const id = pipWindow.setInterval(sync, 200);
    return () => pipWindow.clearInterval(id);
  }, [pipWindow, clockRef]);

  if (!pipWindow || !track) return null;

  const effTime = liveTime + syncOffset;
  let activeLine = '';
  let nextLine = '';

  if (lyricsData?.status === 'synced' && lyricsData.synced.length) {
    let idx = -1;
    for (let i = 0; i < lyricsData.synced.length; i++) {
      if (effTime >= lyricsData.synced[i].time - 0.12) idx = i;
      else break;
    }
    if (idx >= 0) {
      activeLine = lyricsData.synced[idx]?.text || '';
      nextLine = lyricsData.synced[idx + 1]?.text || '';
    } else {
      nextLine = lyricsData.synced[0]?.text || '';
    }
  }

  const progress = duration > 0 ? Math.min(100, (liveTime / duration) * 100) : 0;

  return createPortal(
    <div
      className="pip-root"
      style={{
        background: `radial-gradient(circle at 18% 20%, rgba(${palette.primary}, 0.34), transparent 62%), radial-gradient(circle at 85% 85%, rgba(${palette.secondary}, 0.24), transparent 60%), #07060a`,
      }}
    >
      <div className="pip-top">
        <img src={track.thumbnail} alt={track.title} className="pip-cover" />
        <div className="pip-meta">
          <div className="pip-title">{track.title}</div>
          <div className="pip-artist">{track.artist}</div>
        </div>
        <div className="pip-controls">
          <button onClick={onPrev} title="Previous" className="pip-btn">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
              <path d="M6 6h2v12H6zm3.5 6l8.5 6V6z" />
            </svg>
          </button>
          <button
            onClick={onTogglePlay}
            title={isPlaying ? 'Pause' : 'Play'}
            className="pip-btn pip-play"
          >
            {isPlaying ? (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                <path d="M6 5h4v14H6zm8 0h4v14h-4z" />
              </svg>
            ) : (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                <path d="M8 5v14l11-7z" />
              </svg>
            )}
          </button>
          <button onClick={onNext} title="Next" className="pip-btn">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
              <path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z" />
            </svg>
          </button>
        </div>
      </div>

      <div className="pip-lyrics">
        <div className="pip-line-active">
          {activeLine || (isPlaying ? '♪' : 'Paused')}
        </div>
        {nextLine && <div className="pip-line-next">{nextLine}</div>}
      </div>

      <div className="pip-bar-bg">
        <div className="pip-bar-fill" style={{ width: `${progress}%` }} />
      </div>
    </div>,
    pipWindow.document.body
  );
});

export default MiniPlayerPiP;
