import { motion, useReducedMotion } from 'framer-motion'
import type { Photo } from '../../types'

interface AlbumGridProps {
  photos: Photo[]
  onOpen?: (index: number) => void
}

const EASING = [0.25, 0.46, 0.45, 0.94] as const

export function AlbumGrid({ photos, onOpen }: AlbumGridProps) {
  const shouldReduceMotion = useReducedMotion()

  if (!photos || photos.length === 0) return null

  const landscapePhoto = photos[0]
  const gridPhotos = photos.slice(1)

  // Chia ảnh lưới thành từng hàng 2 cột
  const rows: Photo[][] = []
  for (let i = 0; i < gridPhotos.length; i += 2) {
    rows.push(gridPhotos.slice(i, i + 2))
  }

  return (
    <div className="w-full">
      {/* 1 ảnh đầu tiên tự động khớp đúng tỷ lệ gốc của ảnh, chiếm ~96% bề rộng cột; lề ~2% mỗi bên */}
      {landscapePhoto && (
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.08 }}
          className="w-full px-[2%]"
        >
          <motion.div
            variants={{
              hidden: shouldReduceMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.5 },
              visible: shouldReduceMotion
                ? { opacity: 1, transition: { duration: 0.3 } }
                : {
                    opacity: 1,
                    scale: 1,
                    transition: {
                      scale: { duration: 1.4, ease: EASING },
                      opacity: { duration: 0.7, ease: EASING },
                    },
                  },
            }}
            style={{ transformOrigin: 'center' }}
            className="w-full overflow-hidden rounded-lg bg-stone-100 shadow-md cursor-pointer group"
            onClick={() => onOpen?.(0)}
            role="button"
            tabIndex={0}
            aria-label="Xem ảnh lớn"
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onOpen?.(0)
              }
            }}
          >
            <img
              src={landscapePhoto.url}
              alt={landscapePhoto.alt || 'Ảnh cưới'}
              className="w-full h-auto block transition-transform duration-500 group-hover:scale-105"
              loading="lazy"
            />
          </motion.div>
        </motion.div>
      )}

      {/* Lưới ảnh dọc tỷ lệ 2:3, 2 cột x 3 hàng (mỗi ảnh ~47% bề rộng, khoảng cách ngang ~2%, dọc ~3%, lề ~2%) */}
      {rows.length > 0 && (
        <div className="w-full px-[2%] mt-[3%] flex flex-col gap-[3%]">
          {rows.map((row, rowIndex) => {
            // Hàng sau có thêm trễ ~0.1s nếu cùng vào viewport một lúc
            const rowDelay = (rowIndex + 1) * 0.1

            return (
              <motion.div
                key={rowIndex}
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true, amount: 0.08 }}
                className="w-full flex justify-between items-center"
              >
                {row.map((photo, colIndex) => {
                  const globalIndex = 1 + rowIndex * 2 + colIndex

                  return (
                    <motion.div
                      key={photo.id}
                      variants={{
                        hidden: shouldReduceMotion
                          ? { opacity: 0 }
                          : { opacity: 0, scale: 0.3 },
                        visible: shouldReduceMotion
                          ? { opacity: 1, transition: { duration: 0.3, delay: rowDelay } }
                          : {
                              opacity: 1,
                              scale: 1,
                              transition: {
                                scale: { duration: 1.6, ease: EASING, delay: rowDelay },
                                opacity: { duration: 0.7, ease: EASING, delay: rowDelay },
                              },
                            },
                      }}
                      style={{ transformOrigin: 'center' }}
                      className="w-[48.95%] aspect-[2/3] overflow-hidden rounded-lg bg-stone-100 shadow-md cursor-pointer group"
                      onClick={() => onOpen?.(globalIndex)}
                      role="button"
                      tabIndex={0}
                      aria-label="Xem ảnh lớn"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          onOpen?.(globalIndex)
                        }
                      }}
                    >
                      <img
                        src={photo.url}
                        alt={photo.alt || 'Ảnh cưới'}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                        loading="lazy"
                      />
                    </motion.div>
                  )
                })}
              </motion.div>
            )
          })}
        </div>
      )}
    </div>
  )
}
