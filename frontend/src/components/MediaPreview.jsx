import { Download, FileText, Music } from 'lucide-react';
import { formatFileSize } from '../lib/time';

export default function MediaPreview({ message }) {
  if (!message?.mediaUrl) return null;

  if (message.type === 'IMAGE') {
    return (
      <a href={message.mediaUrl} target="_blank" rel="noreferrer" className="media-image-link">
        <img src={message.mediaUrl} alt={message.mediaName || 'Shared image'} className="media-image" />
      </a>
    );
  }

  if (message.type === 'VIDEO') {
    return (
      <video src={message.mediaUrl} controls className="media-video" preload="metadata">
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
        <audio src={message.mediaUrl} controls preload="metadata" />
      </div>
    );
  }

  return (
    <a href={message.mediaUrl} target="_blank" rel="noreferrer" download={message.mediaName} className="media-file-card">
      <FileText size={20} />
      <div className="media-file-info">
        <strong>{message.mediaName || 'Shared file'}</strong>
        <span>{formatFileSize(message.mediaSize)}</span>
      </div>
      <Download size={16} />
    </a>
  );
}
