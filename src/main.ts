import './styles.css';
import { SolariumApp } from './ui/app';

const root = document.getElementById('app');
if (root) {
  new SolariumApp(root);
}

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
