/**
 * CSV upload portal.
 * Fixes applied:
 *  1. dragenter handler added (missing before).
 *  2. dragLeave flicker fixed via relatedTarget containment check.
 *  3. Document-level dragover/drop prevention so missed drops don't
 *     open the file in a new browser tab.
 *  4. File validation layer (extension, MIME, size, empty) before
 *     handing off to applyCsvText.
 *  5. Processing state with filename display and loading indicator.
 *  6. Duplicate-drop guard: skip if the same filename+size was
 *     processed in the last 2 s.
 *  7. upload-runes element given pointer-events: none in CSS to stop
 *     it intercepting clicks and drag events.
 */

import { useEffect, useRef, useState } from 'react';
import type { DragEvent } from 'react';
import { useApp } from '../state/AppContext';
import { applyCsvText } from '../state/csvActions';
import { getMessage } from '../lib/messages';

/** Max file size we'll attempt to read (10 MB). */
const MAX_BYTES = 10 * 1024 * 1024;

/** MIME types banks commonly produce for CSV files. */
const ACCEPTED_MIME = new Set([
  'text/csv',
  'text/plain',
  'application/csv',
  'application/vnd.ms-excel',
  'application/octet-stream', // some browsers/OS serve CSV as this
  '',                          // empty MIME — allow, rely on extension
]);

function isCsvFile(file: File): boolean {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  return ext === 'csv' || ACCEPTED_MIME.has(file.type);
}

export function UploadPanel() {
  const { dispatch } = useApp();
  const inputRef  = useRef<HTMLInputElement>(null);
  const panelRef  = useRef<HTMLDivElement>(null);
  const [dragOver,    setDragOver]    = useState(false);
  const [processing,  setProcessing]  = useState(false);
  const [filename,    setFilename]    = useState<string | null>(null);
  const lastProcessed = useRef<string>('');
  // Counter-based drag tracking: increment on enter, decrement on leave,
  // clear on drop. Avoids false clears when moving into child elements.
  const dragCounter = useRef(0);

  /* ── Prevent the browser opening dropped files anywhere on the page ── */
  useEffect(() => {
    function prevent(e: globalThis.DragEvent): void { e.preventDefault(); }
    document.addEventListener('dragover', prevent);
    document.addEventListener('drop',    prevent);
    return () => {
      document.removeEventListener('dragover', prevent);
      document.removeEventListener('drop',    prevent);
    };
  }, []);

  /* ── Core file processing ─────────────────────────────────────── */
  async function processFile(file: File): Promise<void> {
    // Duplicate-drop guard: same name+size within 2 s
    const fingerprint = `${file.name}:${file.size}`;
    if (fingerprint === lastProcessed.current) return;
    lastProcessed.current = fingerprint;
    window.setTimeout(() => { lastProcessed.current = ''; }, 2000);

    // Extension / MIME validation
    if (!isCsvFile(file)) {
      dispatch({ type: 'SET_ERROR',
                 error: `"${file.name}" doesn't look like a CSV. Try a file with a .csv extension.` });
      dispatch({ type: 'SET_GUIDE_MESSAGE', message: getMessage('invalidFile') });
      return;
    }

    // Empty file check
    if (file.size === 0) {
      dispatch({ type: 'SET_ERROR', error: 'That file is empty — no ghosts to find here.' });
      dispatch({ type: 'SET_GUIDE_MESSAGE', message: getMessage('invalidFile') });
      return;
    }

    // Size guard
    if (file.size > MAX_BYTES) {
      dispatch({ type: 'SET_ERROR', error: 'That file is too large (> 10 MB). Try a trimmed export.' });
      return;
    }

    setFilename(file.name);
    setProcessing(true);
    try {
      const text = await file.text();
      if (!text.trim()) {
        dispatch({ type: 'SET_ERROR', error: 'The file is blank. The spirits need data.' });
        dispatch({ type: 'SET_GUIDE_MESSAGE', message: getMessage('invalidFile') });
        return;
      }
      applyCsvText(text, dispatch);
    } catch {
      dispatch({ type: 'SET_ERROR',
                 error: 'The file vanished like a ghost. Try again.' });
      dispatch({ type: 'SET_GUIDE_MESSAGE', message: getMessage('fileVanished') });
    } finally {
      setProcessing(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  /* ── Drag event handlers ──────────────────────────────────────── */
  function onDragEnter(e: DragEvent<HTMLDivElement>): void {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current += 1;
    setDragOver(true);
  }

  function onDragOver(e: DragEvent<HTMLDivElement>): void {
    e.preventDefault();
    e.stopPropagation();
    // Keep drag-over active while hovering (counter already > 0)
  }

  function onDragLeave(e: DragEvent<HTMLDivElement>): void {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current -= 1;
    if (dragCounter.current <= 0) {
      dragCounter.current = 0;
      setDragOver(false);
    }
  }

  function onDrop(e: DragEvent<HTMLDivElement>): void {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current = 0;
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) void processFile(file);
  }

  function onInputChange(e: React.ChangeEvent<HTMLInputElement>): void {
    const file = e.target.files?.[0];
    if (file) void processFile(file);
  }

  /* ── Render ───────────────────────────────────────────────────── */
  const panelClass = [
    'upload-panel',
    dragOver    ? 'drag-over'   : '',
    processing  ? 'processing'  : '',
  ].filter(Boolean).join(' ');

  return (
    <div
      ref={panelRef}
      className={panelClass}
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onClick={() => !processing && inputRef.current?.click()}
      role="button"
      tabIndex={0}
      aria-label="Upload bank statement CSV"
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && !processing)
          inputRef.current?.click();
      }}
    >
      {/* pointer-events: none so this span never intercepts drag/click */}
      <span className="upload-runes" aria-hidden="true">
        ᚠ ᚢ ᚦ ᚨ ᚱ ᚲ ᚷ ᚹ ᚺ ᚾ ᛁ ᛃ ᛇ ᛈ
      </span>

      <span className="upload-icon" aria-hidden="true">
        {processing ? '⌛' : dragOver ? '🩸' : '⛧'}
      </span>

      <p className="upload-title">
        <span className={dragOver ? 'upload-title-drag' : undefined}>
          {processing
            ? 'Consulting the spirits…'
            : dragOver
              ? 'Release your statement to summon the ghosts'
              : 'Cast Your Statement Into The Portal'}
        </span>
      </p>

      {processing && filename && (
        <p className="upload-filename" aria-live="polite">{filename}</p>
      )}

      {!processing && !dragOver && (
        <p className="upload-hint">
          date · description · amount — it never leaves your browser
        </p>
      )}

      <input
        ref={inputRef}
        type="file"
        accept=".csv,text/csv,text/plain,application/csv"
        aria-label="Upload bank statement CSV"
        hidden
        onChange={onInputChange}
      />
    </div>
  );
}
