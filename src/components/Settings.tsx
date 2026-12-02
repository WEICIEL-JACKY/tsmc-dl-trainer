import { useState } from 'react';
import { Disclaimer } from './ui';
import { decodePayload, encodePayload } from '../engine/codec';
import { isAppState } from '../engine/progress';
import { useStore } from '../state/Store';
import type { SyncEnvelope } from '../types';

export function Settings({ onClose }: { onClose: () => void }) {
  const { state, replaceState, reset } = useStore();
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');

  async function copyCode() {
    const envelope: SyncEnvelope = { type: 'tsmc-sync', v: 1, state };
    const next = await encodePayload(envelope);
    setCode(next);
    try {
      await navigator.clipboard.writeText(next);
      setMessage('同步碼已複製。到另一台裝置貼上即可搬移全部進度。');
    } catch {
      setMessage('無法自動複製，請手動選取下方同步碼。');
    }
  }

  async function applyCode() {
    try {
      const decoded = await decodePayload<SyncEnvelope>(code.trim());
      if (!decoded || decoded.type !== 'tsmc-sync' || !isAppState(decoded.state)) {
        setMessage('這組同步碼讀不起來。請確認貼上的是完整內容。');
        return;
      }
      if (!window.confirm('要用不這台裝置的進度，覆蓋這台手機現在的紀錄嗎？')) return;
      replaceState(decoded.state);
      setMessage('已還原進度。');
    } catch {
      setMessage('這組同步碼讀不起來。請確認貼上的是完整內容。');
    }
  }

  function exportFile() {
    const blob = new Blob([JSON.stringify({ type: 'tsmc-sync', v: 1, state }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'tsmc-trainer-backup.json';
    link.click();
    URL.revokeObjectURL(url);
    setMessage('已下載備份檔。');
  }

  async function importFile(file: File | undefined) {
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as SyncEnvelope | { state?: unknown };
      const next = parsed && typeof parsed === 'object' && 'state' in parsed ? parsed.state : parsed;
      if (!isAppState(next)) {
        setMessage('這個檔案不是本系統的備份。');
        return;
      }
      if (!window.confirm('匯入會覆蓋這台裝置目前的練習紀錄。確定要匯入嗎？')) return;
      replaceState(next);
      setMessage('備份已匯入。');
    } catch {
      setMessage('檔案無法讀取。');
    }
  }

  return (
    <div className="sheet-backdrop" role="presentation" onClick={onClose}>
      <div className="sheet" role="dialog" aria-label="設定" onClick={(event) => event.stopPropagation()}>
        <div className="split">
          <h2>設定與備份</h2>
          <button className="btn-text" type="button" onClick={onClose}>關閉</button>
        </div>
        <p className="muted">每次作答都會自動存在這台裝置。換手機或電腦時，用同步碼或備份檔把進度帶走。不需要帳號，也不會上傳。</p>
        <button className="btn-primary" type="button" onClick={copyCode}>複製同步碼</button>
        <textarea className="field area" value={code} placeholder="在這裡貼上另一台裝置的同步碼" onChange={(event) => setCode(event.target.value)} />
        <button className="btn-ghost" type="button" onClick={applyCode}>貼上並還原</button>
        <button className="btn-ghost" type="button" onClick={exportFile}>匯出 JSON 備份</button>
        <label className="btn-ghost file-btn">
          匯入 JSON 備份
          <input type="file" accept="application/json" onChange={(event) => importFile(event.target.files?.[0])} />
        </label>
        <button className="btn-warn" type="button" onClick={() => { if (window.confirm('要清除這台裝置上的全部練習紀錄嗎？')) { reset(); setMessage('已清除。'); } }}>
          清除這台裝置的紀錄
        </button>
        {message ? <p>{message}</p> : null}
        <Disclaimer />
      </div>
    </div>
  );
}
