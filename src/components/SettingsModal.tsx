import React, { useState } from 'react';
import { X, KeyRound, ExternalLink, ShieldCheck } from 'lucide-react';
import { ApiKeys } from '../types';

interface SettingsModalProps {
  open: boolean;
  apiKeys: ApiKeys;
  onSave: (keys: ApiKeys) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ open, apiKeys, onSave, onClose }) => {
  const [form, setForm] = useState<ApiKeys>(apiKeys);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      alpacaKey: form.alpacaKey.trim(),
      alpacaSecret: form.alpacaSecret.trim(),
      twelveDataKey: form.twelveDataKey.trim(),
      finnhubKey: form.finnhubKey.trim(),
    });
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-group">
            <KeyRound size={18} />
            <h3>免费美股数据源配置</h3>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="关闭">
            <X size={18} />
          </button>
        </div>

        <p className="modal-desc">
          加密货币默认直连 <b>Binance / OKX 公开实时行情</b>（免配置）。如需查看<b>真实美股实时/历史 K 线</b>，可填入以下任意一家免费 API Key：
        </p>

        <form onSubmit={handleSubmit} className="modal-form">
          <div className="form-section">
            <div className="form-label-row">
              <label>Alpaca Markets（推荐 · 200次/分 + 实时）</label>
              <a href="https://app.alpaca.markets/signup" target="_blank" rel="noreferrer">
                免费申请 <ExternalLink size={12} />
              </a>
            </div>
            <input
              type="text"
              placeholder="APCA-API-KEY-ID"
              value={form.alpacaKey}
              onChange={(e) => setForm({ ...form, alpacaKey: e.target.value })}
            />
            <input
              type="password"
              placeholder="APCA-API-SECRET-KEY"
              value={form.alpacaSecret}
              onChange={(e) => setForm({ ...form, alpacaSecret: e.target.value })}
            />
          </div>

          <div className="form-section">
            <div className="form-label-row">
              <label>Twelve Data（800次/天 · 完整历史 K 线）</label>
              <a href="https://twelvedata.com/apikey" target="_blank" rel="noreferrer">
                免费申请 <ExternalLink size={12} />
              </a>
            </div>
            <input
              type="text"
              placeholder="Twelve Data API Key"
              value={form.twelveDataKey}
              onChange={(e) => setForm({ ...form, twelveDataKey: e.target.value })}
            />
          </div>

          <div className="form-section">
            <div className="form-label-row">
              <label>Finnhub（永久免费 WebSocket 实时推送）</label>
              <a href="https://finnhub.io/register" target="_blank" rel="noreferrer">
                免费申请 <ExternalLink size={12} />
              </a>
            </div>
            <input
              type="text"
              placeholder="Finnhub Token"
              value={form.finnhubKey}
              onChange={(e) => setForm({ ...form, finnhubKey: e.target.value })}
            />
          </div>

          <div className="modal-security-note">
            <ShieldCheck size={14} />
            <span>所有密钥仅保存在你的浏览器本地 localStorage，不会上传至任何服务器。</span>
          </div>

          <div className="modal-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                const empty = { alpacaKey: '', alpacaSecret: '', twelveDataKey: '', finnhubKey: '' };
                setForm(empty);
                onSave(empty);
                onClose();
              }}
            >
              清空恢复模拟
            </button>
            <button type="submit" className="btn-primary">
              保存并应用
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
