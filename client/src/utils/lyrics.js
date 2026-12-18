const API_BASE = (import.meta.env.VITE_API_URL || 'http://localhost:3001').replace(/\/$/, '');

// Builds realistic word-by-word start/end timestamps for any line
export function buildWeightedWords(text, lineStart, lineEnd) {
  const rawWords = text.trim().split(/\s+/).filter(Boolean);
  if (!rawWords.length) return [];

  const naturalSpan = Math.max(
    1.2,
    Math.min(6.2, text.length * 0.082 + rawWords.length * 0.11)
  );
  const available =
    lineEnd && lineEnd > lineStart ? lineEnd - lineStart : naturalSpan;

  const activeSpan =
    available <= naturalSpan * 1.45
      ? available * 0.93
      : Math.min(available * 0.93, naturalSpan * 1.22);

  const weights = rawWords.map((w) => w.length + 1.6);
  const totalWeight = weights.reduce((a, b) => a + b, 0);

  let cursor = lineStart;
  return rawWords.map((word, idx) => {
    const dur = (weights[idx] / totalWeight) * activeSpan;
    const start = cursor;
    const end = cursor + Math.max(0.08, dur);
    cursor = end;
    return { text: word, start, end };
  });
}

// Re-maps transformed (Romanized / English) lines onto original synced timestamps
export function applyTransformedSynced(syncedLines, transformedTexts) {
  return syncedLines.map((line, idx) => {
    const newText = (transformedTexts[idx] || line.text).trim();
    return {
      ...line,
      text: newText,
      words: buildWeightedWords(newText, line.time, line.endTime),
    };
  });
}

export async function transformLyricsLines(lines, mode) {
  const res = await fetch(`${API_BASE}/api/transform-lyrics`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lines, mode }),
  });
  if (!res.ok) throw new Error('Transform failed');
  const data = await res.json();
  return Array.isArray(data.lines) ? data.lines : lines;
}

function parseLRC(lrcText) {
  const lines = lrcText.split('\n');
  const rawEntries = [];
  const lineTimeRegex = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;
  const wordTimeRegex = /<(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?>/g;

  for (const rawLine of lines) {
    const matches = [...rawLine.matchAll(lineTimeRegex)];
    if (!matches.length) continue;

    const body = rawLine.replace(lineTimeRegex, '').trim();
    if (!body) continue;

    for (const m of matches) {
      const startTime =
        parseInt(m[1], 10) * 60 +
        parseInt(m[2], 10) +
        parseInt((m[3] || '0').padEnd(3, '0'), 10) / 1000;

      const wordMatches = [...body.matchAll(wordTimeRegex)];
      if (wordMatches.length >= 2) {
        const words = [];
        for (let i = 0; i < wordMatches.length; i++) {
          const wm = wordMatches[i];
          const wt =
            parseInt(wm[1], 10) * 60 +
            parseInt(wm[2], 10) +
            parseInt((wm[3] || '0').padEnd(3, '0'), 10) / 1000;
          const chunkStart = wm.index + wm[0].length;
          const chunkEnd =
            i + 1 < wordMatches.length ? wordMatches[i + 1].index : body.length;
          const wordText = body.slice(chunkStart, chunkEnd).trim();
          if (wordText) words.push({ text: wordText, start: wt, end: wt + 0.4 });
        }
        for (let i = 0; i < words.length - 1; i++) {
          words[i].end = Math.max(words[i].start + 0.08, words[i + 1].start);
        }
        rawEntries.push({
          time: startTime,
          text: words.map((w) => w.text).join(' '),
          explicitWords: words,
        });
      } else {
        const cleanText = body.replace(wordTimeRegex, '').trim();
        if (cleanText) rawEntries.push({ time: startTime, text: cleanText });
      }
    }
  }

  rawEntries.sort((a, b) => a.time - b.time);

  return rawEntries.map((entry, idx) => {
    const nextTime = rawEntries[idx + 1]?.time ?? entry.time + 4.5;
    const words =
      entry.explicitWords && entry.explicitWords.length
        ? entry.explicitWords
        : buildWeightedWords(entry.text, entry.time, nextTime);
    const endTime = words[words.length - 1]?.end ?? nextTime;

    return { time: entry.time, endTime, text: entry.text, words };
  });
}

function parseYRC(yrcText) {
  const lines = [];
  for (const raw of yrcText.split('\n')) {
    const lineMatch = raw.match(/^\[(\d+),(\d+)\](.*)$/);
    if (!lineMatch) continue;

    const lineStart = Number(lineMatch[1]) / 1000;
    const lineDur = Number(lineMatch[2]) / 1000;
    const rest = lineMatch[3];

    const wordRegex = /\((\d+),(\d+),\d+\)([^(]*)/g;
    const words = [];
    for (const m of rest.matchAll(wordRegex)) {
      const start = Number(m[1]) / 1000;
      const dur = Number(m[2]) / 1000;
      const text = m[3].trim();
      if (text) words.push({ text, start, end: start + Math.max(0.06, dur) });
    }

    if (words.length) {
      lines.push({
        time: lineStart,
        endTime: lineStart + lineDur,
        text: words.map((w) => w.text).join(' '),
        words,
      });
    }
  }
  return lines.sort((a, b) => a.time - b.time);
}

function parseTimedLines(timedLines) {
  const sorted = [...timedLines].sort((a, b) => a.time - b.time);
  return sorted.map((line, idx) => {
    const fallbackEnd = sorted[idx + 1]?.time ?? line.time + 4.5;
    const end = line.endTime > line.time ? line.endTime : fallbackEnd;
    const words = buildWeightedWords(line.text, line.time, end);
    return { time: line.time, endTime: end, text: line.text, words };
  });
}

export async function fetchSyncedLyrics({ title, artist, duration, videoId }) {
  try {
    const params = new URLSearchParams({
      title: title || '',
      artist: artist || '',
      duration: String(Math.round(duration || 0)),
      videoId: videoId || '',
    });

    const res = await fetch(`${API_BASE}/api/lyrics?${params.toString()}`);
    if (!res.ok) throw new Error('Lyrics API failed');
    const data = await res.json();

    if (data.format === 'yrc' && data.yrcRaw) {
      const synced = parseYRC(data.yrcRaw);
      if (synced.length) {
        return { synced, plain: [], status: 'synced', source: data.source };
      }
    }

    if (data.format === 'timed' && data.timedLines?.length) {
      const synced = parseTimedLines(data.timedLines);
      if (synced.length) {
        return { synced, plain: [], status: 'synced', source: data.source };
      }
    }

    if (data.format === 'lrc' && data.syncedRaw) {
      const synced = parseLRC(data.syncedRaw);
      if (synced.length) {
        return { synced, plain: [], status: 'synced', source: data.source };
      }
    }

    if (data.plainRaw) {
      return {
        synced: [],
        plain: data.plainRaw
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean),
        status: 'plain',
        source: data.source || 'Plain',
      };
    }

    return { synced: [], plain: [], status: 'not_found', source: 'None' };
  } catch {
    return { synced: [], plain: [], status: 'not_found', source: 'None' };
  }
}
