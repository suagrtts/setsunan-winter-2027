import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'framer-motion';
import { TripStoreProvider } from './lib/store';
import App from './App';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <TripStoreProvider>
        <App />
      </TripStoreProvider>
    </MotionConfig>
  </StrictMode>
);
