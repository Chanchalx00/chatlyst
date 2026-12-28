import { useEffect } from 'react';

const SITE_NAME = 'Chatlyst';
const DEFAULT_DESC =
  'Chatlyst is a modern role-based team workspace featuring real-time WebSocket group chat, instant media file sharing, live online duration tracking, and last active presence.';

export default function useDocumentTitle(title, description = DEFAULT_DESC) {
  useEffect(() => {
    document.title = title ? `${title} | ${SITE_NAME}` : `${SITE_NAME} — Real-Time Group Chat & Role-Based Workspace`;

    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc && description) {
      metaDesc.setAttribute('content', description);
    }
  }, [title, description]);
}
