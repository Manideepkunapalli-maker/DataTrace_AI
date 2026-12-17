import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Ignore benign browser ResizeObserver loop notifications emitted by SVG chart/graph resize observers
window.addEventListener(
  'error',
  (event: ErrorEvent) => {
    if (
      typeof event.message === 'string' &&
      event.message.includes('ResizeObserver loop')
    ) {
      event.stopImmediatePropagation();
      event.preventDefault();
    }
  },
  true
);

createRoot(document.getElementById('root')!).render(<App />);
