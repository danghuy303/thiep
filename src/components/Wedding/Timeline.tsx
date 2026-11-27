import { motion, useReducedMotion } from 'framer-motion'
import type { WeddingEvent } from '../../types'

interface TimelineProps {
  events?: WeddingEvent[]
}

const DEFAULT_TIMELINE = [
  {
    time: '08:15',
    title: 'Đón khách',
    icon: '/images/icon-don-khach.png',
    isJpg: true, 
  },
  {
    time: '09:00',
    title: 'Lễ Thành Hôn',
    icon: '/images/icon-le-thanh-hon.png',
    isJpg: false,
  },
  {
    time: '10:30',
    title: 'Khai tiệc',
    icon: '/images/icon-khai-tiec.png',
    isJpg: false,
  },
]

// Easing ease-out: cubic-bezier(0, 0, 0.58, 1)
const EASING = [0, 0, 0.58, 1] as const

function TimelineIcon({ icon, alt, isJpg }: { icon: string; alt: string; isJpg: boolean }) {
  return (
    <div
      className="relative flex items-center justify-center"
      style={{ width: 56, height: 56 }}
    >
      {/* Vòng sáng phía sau */}
      <div
        className="absolute inset-0 rounded-full border border-amber-300/50 shadow-[0_0_12px_rgba(217,170,70,0.3)]"
        style={{ background: 'radial-gradient(circle, rgba(217,170,70,0.12) 0%, rgba(69,11,20,0.0) 70%)' }}
      />
      <img
        src={icon}
        alt={alt}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'contain',
          // JPG nền đen: lighten blend loại bỏ màu tối hơn background
          mixBlendMode: isJpg ? 'lighten' : 'normal',
          filter: isJpg
            ? 'brightness(1.15) contrast(1.1) drop-shadow(0 0 6px rgba(217,170,70,0.5))'
            : 'brightness(1.05) drop-shadow(0 0 6px rgba(217,170,70,0.4))',
        }}
      />
    </div>
  )
}

export function Timeline({ events }: TimelineProps) {
  const shouldReduceMotion = useReducedMotion()

  const items = [
    {
      time: events?.[0]?.time || DEFAULT_TIMELINE[0].time,
      title: events?.[0]?.title || DEFAULT_TIMELINE[0].title,
      icon: DEFAULT_TIMELINE[0].icon,
      isJpg: DEFAULT_TIMELINE[0].isJpg,
    },
    {
      time: events?.[1]?.time || DEFAULT_TIMELINE[1].time,
      title: events?.[1]?.title || DEFAULT_TIMELINE[1].title,
      icon: DEFAULT_TIMELINE[1].icon,
      isJpg: DEFAULT_TIMELINE[1].isJpg,
    },
    {
      time: events?.[2]?.time || DEFAULT_TIMELINE[2].time,
      title: events?.[2]?.title || DEFAULT_TIMELINE[2].title,
      icon: DEFAULT_TIMELINE[2].icon,
      isJpg: DEFAULT_TIMELINE[2].isJpg,
    },
  ]

  return (
    <div className="relative w-full max-w-xs sm:max-w-sm mx-auto overflow-hidden py-2 select-none">
      <div className="space-y-10 relative z-10">
        {/* Đường line ở giữa nối từ điểm mốc đầu tiên tới điểm mốc cuối cùng */}
        <motion.div
          className="absolute left-1/2 -translate-x-1/2 top-[34px] bottom-[0px] w-[1.5px] pointer-events-none z-0"
          style={{
            background: 'rgba(240, 225, 210, 0.45)',
            boxShadow: '0 0 5px rgba(240, 225, 210, 0.25)',
            transformOrigin: 'top',
          }}
          initial={shouldReduceMotion ? { opacity: 1, scaleY: 1 } : { opacity: 0, scaleY: 0 }}
          whileInView={{ opacity: 1, scaleY: 1 }}
          viewport={{ once: true, margin: '0px 0px -12% 0px' }}
          transition={{
            duration: shouldReduceMotion ? 0 : 1.2,
            ease: EASING,
          }}
          aria-hidden="true"
        />

        {items.map((item, index) => {
          // Mốc 1 (index 0) và mốc 3 (index 2):
          //   - Icon ở cột TRÁI, trượt từ -14%
          //   - Chữ ở cột PHẢI, gạt từ mép phải +40%
          // Mốc 2 (index 1):
          //   - Chữ ở cột TRÁI, gạt từ mép trái -40%
          //   - Icon ở cột PHẢI, trượt từ +14%
          const isTextOnRight = index % 2 === 0
          const delay = index * 0.06

          return (
            <div
              key={index}
              className="relative grid grid-cols-2 items-center"
              style={{ minHeight: 68 }}
            >
              {/* CỘT TRÁI */}
              <div className="w-full">
                {isTextOnRight ? (
                  /* Mốc 1 & 3: Icon ở cột TRÁI, trượt từ bên trái, dừng cách trục 17px */
                  <motion.div
                    className="flex justify-end pr-[17px]"
                    initial={shouldReduceMotion ? { opacity: 1, x: 0 } : { opacity: 0, x: '-14%' }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true, margin: '0px 0px -12% 0px' }}
                    transition={{
                      duration: shouldReduceMotion ? 0 : 2,
                      delay: shouldReduceMotion ? 0 : delay,
                      ease: EASING,
                    }}
                  >
                    <TimelineIcon icon={item.icon} alt={item.title} isJpg={item.isJpg} />
                  </motion.div>
                ) : (
                  /* Mốc 2: Chữ ở cột TRÁI, gạt từ mép trái (-40%), căn phải, dừng cách trục 17px */
                  <motion.div
                    className="text-right pr-[17px]"
                    initial={shouldReduceMotion ? { opacity: 1, x: 0 } : { opacity: 0, x: '-40%' }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true, margin: '0px 0px -12% 0px' }}
                    transition={{
                      duration: shouldReduceMotion ? 0 : 2,
                      delay: shouldReduceMotion ? 0 : delay,
                      ease: EASING,
                    }}
                  >
                    <span className="block font-bold text-amber-200 font-sans" style={{ fontSize: 15, letterSpacing: '0.03em' }}>
                      {item.time}
                    </span>
                    <span className="block font-medium text-amber-100 font-sans mt-0.5" style={{ fontSize: 12 }}>
                      {item.title}
                    </span>
                  </motion.div>
                )}
              </div>

              {/* DOT / NODE ở chính giữa (nằm trên trục đường line dọc) */}
              <motion.div
                className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 pointer-events-none flex items-center justify-center"
                initial={shouldReduceMotion ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.6 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true, margin: '0px 0px -12% 0px' }}
                transition={{
                  duration: shouldReduceMotion ? 0 : 0.8,
                  delay: shouldReduceMotion ? 0 : delay,
                  ease: 'easeOut',
                }}
                aria-hidden="true"
              >
                {/* Vòng hào quang mờ bên ngoài */}
                <div className="absolute w-4 h-4 rounded-full bg-[#FAF6F0]/20" />
                {/* Chấm tròn đặc màu kem sáng bên trong */}
                <div className="w-2.5 h-2.5 rounded-full bg-[#FAF6F0] shadow-[0_0_8px_rgba(250,246,240,0.7)]" />
              </motion.div>

              {/* CỘT PHẢI */}
              <div className="w-full">
                {isTextOnRight ? (
                  /* Mốc 1 & 3: Chữ ở cột PHẢI, gạt từ mép phải (+40%), căn trái, dừng cách trục 17px */
                  <motion.div
                    className="text-left pl-[17px]"
                    initial={shouldReduceMotion ? { opacity: 1, x: 0 } : { opacity: 0, x: '40%' }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true, margin: '0px 0px -12% 0px' }}
                    transition={{
                      duration: shouldReduceMotion ? 0 : 2,
                      delay: shouldReduceMotion ? 0 : delay,
                      ease: EASING,
                    }}
                  >
                    <span className="block font-bold text-amber-200 font-sans" style={{ fontSize: 15, letterSpacing: '0.03em' }}>
                      {item.time}
                    </span>
                    <span className="block font-medium text-amber-100 font-sans mt-0.5" style={{ fontSize: 12 }}>
                      {item.title}
                    </span>
                  </motion.div>
                ) : (
                  /* Mốc 2: Icon ở cột PHẢI, trượt từ bên phải, dừng cách trục 17px */
                  <motion.div
                    className="flex justify-start pl-[17px]"
                    initial={shouldReduceMotion ? { opacity: 1, x: 0 } : { opacity: 0, x: '14%' }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true, margin: '0px 0px -12% 0px' }}
                    transition={{
                      duration: shouldReduceMotion ? 0 : 2,
                      delay: shouldReduceMotion ? 0 : delay,
                      ease: EASING,
                    }}
                  >
                    <TimelineIcon icon={item.icon} alt={item.title} isJpg={item.isJpg} />
                  </motion.div>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
