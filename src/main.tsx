import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { installSpotlight } from './shared/ui/spotlight';

installSpotlight();

try {
  localStorage.removeItem('lw_map_theme_v1');
} catch {
  // La apariencia clara también funciona cuando el almacenamiento está bloqueado.
}

createRoot(document.getElementById('root')!).render(<App />);
