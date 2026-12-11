import { createRoot } from 'react-dom/client'
import '@excalidraw/excalidraw/index.css'
import './editor/excalidraw-branding.css'
import './index.css'
import App from './App.tsx'
import { ShareViewer } from './share/ShareViewer'

const shareMatch = /^\/share\/([^/]+)\/?$/.exec(window.location.pathname)

createRoot(document.getElementById('root')!).render(
  shareMatch ? <ShareViewer shareId={shareMatch[1]} /> : <App />,
)
