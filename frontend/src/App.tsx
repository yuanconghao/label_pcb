import { useEffect } from 'react'
import { Toaster } from 'react-hot-toast'
import { Toolbar } from './components/Toolbar'
import { PCBCanvas } from './canvas/PCBCanvas'
import { AugmentPanel } from './components/AugmentPanel'
import { ImageList } from './components/ImageList'
import { ResultPreview } from './components/ResultPreview'
import { getModelStatus } from './api'
import { useStore } from './store/useStore'

export default function App() {
  const setSamAvailable = useStore(s => s.setSamAvailable)

  useEffect(() => {
    getModelStatus()
      .then(s => setSamAvailable(s.sam))
      .catch(() => setSamAvailable(false))
  }, [])                               // eslint-disable-line

  return (
    <div className="h-screen w-screen bg-surface flex flex-col overflow-hidden text-ink">
      {/* 顶部标题栏 */}
      <header className="h-12 flex-shrink-0 bg-surface-panel border-b border-border flex items-center px-5 gap-3" style={{ boxShadow: '0 1px 0 #dde0eb, 0 2px 8px rgb(0 0 0 / 0.05)' }}>
        <div className="flex items-center gap-2.5">
          {/* Logo */}
          <div className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0"
            style={{ background: 'linear-gradient(135deg, #6674fa 0%, #4f5ef5 100%)', boxShadow: '0 2px 8px rgba(79,94,245,0.4)' }}>
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
              <rect x="2" y="2" width="6" height="6" rx="1.5" fill="white"/>
              <rect x="10" y="2" width="6" height="6" rx="1.5" fill="white" fillOpacity=".6"/>
              <rect x="2" y="10" width="6" height="6" rx="1.5" fill="white" fillOpacity=".6"/>
              <rect x="10" y="10" width="6" height="6" rx="1.5" fill="white"/>
            </svg>
          </div>
          <div>
            <p className="font-bold text-sm text-ink leading-none">PCB 增强工作台</p>
            <p className="text-[10px] text-ink-muted leading-none mt-0.5 hidden sm:block">Data Augmentation Workbench</p>
          </div>
        </div>

        <div className="flex-1" />

        {/* 状态指示器 */}
        <div className="hidden sm:flex items-center gap-1.5 text-xs text-ink-muted px-3 py-1.5 bg-surface-raised rounded-lg border border-border">
          <span className="w-1.5 h-1.5 rounded-full bg-ok" />
          后端已连接
        </div>

        <a
          href="http://localhost:8000/docs"
          target="_blank"
          rel="noreferrer"
          className="text-xs text-ink-secondary hover:text-accent px-3 py-1.5 rounded-lg hover:bg-accent-light font-medium border border-transparent hover:border-accent-border"
        >
          API 文档
        </a>
      </header>

      <div className="flex-1 flex overflow-hidden">
        <Toolbar />
        <div className="flex-1 flex flex-col overflow-hidden relative">
          <PCBCanvas />
          <ImageList />
          <ResultPreview />
        </div>
        <AugmentPanel />
      </div>

      <Toaster
        position="top-center"
        toastOptions={{
          style: {
            background: '#ffffff',
            color: '#1a1d2e',
            border: '1px solid #e3e6ef',
            boxShadow: '0 4px 16px rgb(0 0 0 / 0.10)',
            fontSize: '13px',
            borderRadius: '10px',
          },
          success: { iconTheme: { primary: '#16a34a', secondary: '#fff' } },
          error:   { iconTheme: { primary: '#dc2626', secondary: '#fff' } },
        }}
      />
    </div>
  )
}
