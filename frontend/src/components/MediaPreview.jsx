import { memo } from 'react';
import { Download, FileText, Music } from 'lucide-react';
import { formatFileSize } from '../lib/time';

const API_BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

function resolveMediaUrl(url) {
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url;
  return `${API_BASE_URL}${url.startsWith('/') ? '' : '/'}${url}`;
}

function MediaPreview({ message }) {
  if (!message?.mediaUrl) return null;
  const href = resolveMediaUrl(message.mediaUrl);

  if (message.type === 'IMAGE') {
    return (
      <a href={href} target="_blank" rel="noreferrer" className="media-image-link">
        <img src={href} alt={message.mediaName || 'Shared image'} className="media-image" />
      </a>
    );
  }

  if (message.type === 'VIDEO') {
    return (
      <video src={href} controls className="media-video" preload="metadata">
        Your browser does not support video playback.
      </video>
    );
  }

  if (message.type === 'AUDIO') {
    return (
      <div className="media-audio-wrap">
        <div className="media-file-meta">
          <Music size={15} />
          <span>{message.mediaName || 'Audio clip'}</span>
          {message.mediaSize ? <small>({formatFileSize(message.mediaSize)})</small> : null}
        </div>
        <audio src={href} controls preload="metadata" />
      </div>
    );
  }

  return (
    <a href={href} target="_blank" rel="noreferrer" download={message.mediaName} className="media-file-card">
      <FileText size={20} />
      <div className="media-file-info">
        <strong>{message.mediaName || 'Shared file'}</strong>
        <span>{formatFileSize(message.mediaSize)}</span>
      </div>
      <Download size={16} />
    </a>
  );
}

export default memo(MediaPreview);
