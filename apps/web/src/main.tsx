import '@fontsource/rye/latin-400.css';
import '@fontsource/barlow-condensed/latin-500.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import './index.css';
import { RouterProvider } from '@tanstack/react-router';
import { QueryClientProvider } from '@tanstack/react-query';
import { createRoot } from 'react-dom/client';
import { queryClient } from './api.ts';
import { router } from './routes/router.tsx';

// Firefox has no style for this.
document.addEventListener('dragstart', (e) => e.preventDefault());

// StrictMode is left out on purpose: its double mount would build the WebGL scene twice.
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={queryClient}>
    <RouterProvider router={router} />
  </QueryClientProvider>,
);
