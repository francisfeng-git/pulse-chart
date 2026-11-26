import React, { useEffect, useState } from 'react';
import { X, KeyRound, ExternalLink, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { ApiKeys } from '../types';

interface SettingsModalProps {
  open: boolean;
  apiKeys: ApiKeys;
  onSave: (keys: ApiKeys) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ open, apiKeys, onSave, onClose }) => {
  const [form, setForm] = useState<ApiKeys>(apiKeys);

  useEffect(() => {
    if (open) setForm(apiKeys);
  }, [open, apiKeys]);

  if (!open) return null;

  const isConfigured = Boolean(apiKeys.alpacaKey && apiKeys.alpacaSecret);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      alpacaKey: form.alpacaKey.trim(),
      alpacaSecret: form.alpacaSecret.trim(),
    });
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-group">
            <KeyRound size={18} />
            <h3>Alpaca 美股数据源配置</h3>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="关闭">
            <X size={18} />
          </button>
        </div>

        <p className="modal-desc">
          加密货币默认直连 <b>Binance / OKX 公开实时行情</b>（无需配置）。美股行情使用 <b>Alpaca Markets</b> 免费模拟盘（Paper Trading）接口，保存后下次打开网页将自动生效。
        </p>

        {isConfigured && (
          <div className="modal-saved-banner">
            <CheckCircle2 size={14} />
            <span>已保存 Alpaca API 密钥（Key: {apiKeys.alpacaKey.slice(0, 6)}••••）</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="modal-form">
          <div className="form-section">
            <div className="form-label-row">
              <label>Alpaca Markets（免费 200 次/分 + 实时流）</label>
              <a href="https://app.alpaca.markets/" target="_blank" rel="noreferrer">
                前往后台获取 <ExternalLink size={12} />
              </a>
            </div>
            <input
              type="text"
              placeholder="API Key ID (APCA-API-KEY-ID，如 PK...)"
              value={form.alpacaKey}
              onChange={(e) => setForm({ ...form, alpacaKey: e.target.value })}
              autoComplete="off"
            />
            <input
              type="password"
              placeholder="Secret Key (APCA-API-SECRET-KEY)"
              value={form.alpacaSecret}
              onChange={(e) => setForm({ ...form, alpacaSecret: e.target.value })}
              autoComplete="off"
            />
          </div>

          <div className="modal-security-note">
            <ShieldCheck size={14} />
            <span>密钥已持久化保存在你的浏览器本地 localStorage，不会上传至任何第三方服务器。</span>
          </div>

          <div className="modal-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                const empty = { alpacaKey: '', alpacaSecret: '' };
                setForm(empty);
                onSave(empty);
                onClose();
              }}
            >
              清除密钥
            </button>
            <button type="submit" className="btn-primary">
              保存并连接
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
