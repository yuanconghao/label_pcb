import { useStore } from '../store/useStore'
import clsx from 'clsx'

export function ImageList() {
  const { images, currentImageId, setCurrentImage } = useStore()
  if (images.length === 0) return null

  return (
    <div className="flex-shrink-0 h-[88px] bg-surface-panel border-t border-border flex items-center gap-2 px-3 overflow-x-auto shadow-xs">
      {images.map((img) => {
        const doneCount = img.jobs.filter(j => j.status === 'done').length
        const isActive = currentImageId === img.id
        return (
          <button
            key={img.id}
            onClick={() => setCurrentImage(img.id)}
            className={clsx(
              'flex-shrink-0 relative rounded-xl overflow-hidden border-2 h-16 w-24 transition-all',
              isActive
                ? 'border-accent shadow-card'
                : 'border-transparent hover:border-border-strong opacity-70 hover:opacity-100',
            )}
          >
            <img src={img.dataUrl} alt={img.filename} className="w-full h-full object-cover" />
            {doneCount > 0 && (
              <div className="absolute top-1 right-1 bg-ok text-white text-[10px] font-bold rounded-full w-4 h-4 flex items-center justify-center leading-none">
                {doneCount}
              </div>
            )}
            <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/60 to-transparent px-1.5 pt-2 pb-0.5">
              <p className="text-white text-[9px] truncate leading-tight">{img.filename}</p>
            </div>
          </button>
        )
      })}
    </div>
  )
}
