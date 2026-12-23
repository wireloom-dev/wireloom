import { ReactFlow } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { createRoot } from 'react-dom/client';

const root = document.getElementById('root');
if (root) {
  root.style.height = '100vh';
  createRoot(root).render(<ReactFlow nodes={[]} edges={[]} />);
}
