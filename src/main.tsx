import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OrgProfileProvider } from './context/OrgProfileContext';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <BrowserRouter>
      <OrgProfileProvider>
        <App />
      </OrgProfileProvider>
    </BrowserRouter>
  </ErrorBoundary>
);
