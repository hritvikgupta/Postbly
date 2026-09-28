import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { Landing } from './components/Landing';
import './index.css';

const landing = window.location.pathname === '/';
if (landing) document.documentElement.classList.add('landing');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* the landing page at /, the app at /app */}
    {landing ? <Landing /> : <App />}
  </StrictMode>,
);
