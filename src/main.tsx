import React from 'react';
import ReactDOM from 'react-dom/client';
import { MotionConfig } from 'framer-motion';
import App from './App';
import './index.css';
import { ConsentProvider } from './analytics/ConsentProvider';
import { StorefrontErrorBoundary } from './components/StorefrontErrorBoundary';
import {
  initializeFirebaseMessaging,
  onForegroundNotification,
  registerPushSubscription,
} from './firebase/messaging';

if (
  typeof window !== 'undefined' &&
  'Notification' in window &&
  Notification.permission === 'granted'
) {
  void initializeFirebaseMessaging()
    .then((token) => {
      if (!token) return;
      void registerPushSubscription(token).catch(() => undefined);
      onForegroundNotification((payload) => {
        const title = payload.title || 'MYRKLS';
        new Notification(title, {
          body: payload.body,
          icon: '/botanical_leaf_transparent.png',
          data: payload.data,
        });
      });
    })
    .catch(() => undefined);
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <StorefrontErrorBoundary>
    <MotionConfig reducedMotion="user">
      <ConsentProvider>
        <React.StrictMode>
          <App />
        </React.StrictMode>
      </ConsentProvider>
    </MotionConfig>
  </StorefrontErrorBoundary>
);
