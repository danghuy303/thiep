import { motion, useReducedMotion } from 'framer-motion'
import { Heart, Volume2, VolumeX } from 'lucide-react'
import type { Guest, Wedding, WeddingSettings } from '../../types'
import { formatWeddingDate, weekdayVi } from '../../utils'

function formatDotDate(iso: string): string {
  const parts = iso.split('-')
  if (parts.length === 3) {
    return `${parts[2]} • ${parts[1]} • ${parts[0]}`
  }
  return formatWeddingDate(iso).replaceAll('/', ' • ')
}

export function EnvelopeCover({
  wedding,
  guest,
  settings,
  onOpen,
  musicOn,
  onToggleMusic,
}: {
  wedding: Wedding
  guest?: Guest | null
  settings: WeddingSettings
  onOpen: () => void
  musicOn: boolean
  onToggleMusic: () => void
}) {
  const shouldReduceMotion = useReducedMotion()
  const guestLabel = guest?.displayName || settings.defaultGuestLabel
  const coverPhoto = wedding.coverImage || wedding.heroImage || '/hero-wedding.jpg'
  const dayOfWeek = weekdayVi(wedding.weddingDate).toUpperCase()
  const timeLabel = wedding.weddingTime ? `${wedding.weddingTime.toUpperCase()} ` : ''

  return (
    <div className="relative min-h-dvh bg-[#450b14] text-[#faf6f0] overflow-hidden flex flex-col items-center justify-center px-5 py-8 md:px-10 md:py-12">
      {/* Subtle Ambient Radial Vignette */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 28% 50%, rgba(140, 36, 50, 0.28) 0%, rgba(69, 11, 20, 0) 60%)',
        }}
      />

      {/* Background Floating Hearts Particle Effect */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden opacity-20">
        {[...Array(10)].map((_, i) => (
          <motion.div
            key={i}
            className="absolute text-amber-200/40"
            style={{
              left: `${(i * 19) % 94}%`,
              top: `${(i * 23) % 90}%`,
            }}
            animate={
              shouldReduceMotion
                ? { opacity: 0.35 }
                : {
                    y: [0, -22, 0],
                    opacity: [0.15, 0.5, 0.15],
                    scale: [0.85, 1.08, 0.85],
                  }
            }
            transition={{
              duration: 4.5 + (i % 3) * 1.8,
              repeat: Infinity,
              ease: 'easeInOut',
              delay: i * 0.4,
            }}
          >
            <Heart size={10 + (i % 4) * 5} fill="currentColor" />
          </motion.div>
        ))}
      </div>

      {/* Music Toggle Floating Button */}
      <button
        type="button"
        onClick={onToggleMusic}
        className="absolute top-5 right-5 z-30 text-amber-100/90 bg-[#2d050b]/70 hover:bg-[#2d050b] p-2.5 rounded-full border border-amber-200/30 backdrop-blur-sm transition-colors"
        aria-label="Nhạc nền"
      >
        {musicOn ? <Volume2 size={18} /> : <VolumeX size={18} />}
      </button>

      {/* Split Editorial Cover Layout (Matching Image 2 with Burgundy #450b14 theme) */}
      <motion.div
        initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: shouldReduceMotion ? 0 : 0.8, ease: 'easeOut' }}
        className="relative z-10 w-full max-w-4xl grid grid-cols-1 md:grid-cols-[1.1fr_0.9fr] items-center gap-7 md:gap-10"
      >
        {/* Left Column: Typography & Invitation Info */}
        <div className="flex flex-col items-center text-center px-2">
          <p className="text-[11px] md:text-xs uppercase tracking-[0.35em] text-[#e5c882] font-sans font-medium mb-4">
            THIỆP MỜI
          </p>

          {/* Couple Names in Script Font */}
          <div className="w-full my-1">
            <h1 className="script text-5xl sm:text-6xl md:text-[62px] text-[#faf6f0] leading-[1.1] font-normal drop-shadow-sm">
              {wedding.groom.shortName}
            </h1>
            <p className="script text-3xl md:text-4xl text-[#e5c882] my-1.5 leading-none">&amp;</p>
            <h2 className="script text-5xl sm:text-6xl md:text-[62px] text-[#faf6f0] leading-[1.1] font-normal drop-shadow-sm">
              {wedding.bride.shortName}
            </h2>
          </div>

          {/* Dot-separated Date */}
          <p className="serif text-xl sm:text-2xl md:text-[26px] font-bold tracking-[0.18em] text-[#faf6f0] mt-5 mb-2.5">
            {formatDotDate(wedding.weddingDate)}
          </p>

          {/* Ceremony Time & Venue */}
          <div className="space-y-1 text-[10px] sm:text-[11px] uppercase tracking-[0.2em] text-[#f3e7d3]/85 font-sans max-w-sm">
            <p>
              LỄ THÀNH HÔN • {timeLabel}
              {dayOfWeek}
            </p>
            {wedding.venueName && <p>{wedding.venueName}</p>}
          </div>

          {/* Personalized Guest Greeting */}
          {guestLabel && (
            <div className="mt-5 pt-4 border-t border-amber-200/20 w-full max-w-[260px]">
              <p className="text-[10px] uppercase tracking-[0.25em] text-[#e5c882] font-sans font-semibold mb-1">
                {guest?.prefix || settings.invitationPrefix || 'KÍNH MỜI'}
              </p>
              <p className="serif text-xl sm:text-2xl text-[#faf6f0] font-semibold tracking-tight leading-snug">
                {guestLabel}
              </p>
            </div>
          )}

          {/* Action Button: Mở thiệp */}
          <motion.button
            type="button"
            onClick={onOpen}
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.96 }}
            className="mt-6 bg-[#faf6f0] hover:bg-amber-50 text-[#450b14] font-semibold px-9 py-3 rounded-full text-xs tracking-[0.25em] uppercase shadow-[0_12px_30px_rgba(0,0,0,0.4)] border border-amber-200/60 transition-all flex items-center gap-2 cursor-pointer"
          >
            <span>Mở thiệp</span>
          </motion.button>
        </div>

        {/* Right Column: Framed Portrait Photo */}
        <div className="flex justify-center md:justify-end">
          <div className="relative w-full max-w-[250px] sm:max-w-[300px] md:max-w-[360px] aspect-[3/4] p-1.5 sm:p-2 border border-[#c9a24d]/45 bg-[#2d050b]/45 shadow-[0_24px_60px_rgba(0,0,0,0.55)]">
            <div className="w-full h-full overflow-hidden border border-amber-100/15 bg-[#2d050b]">
              <img
                src={coverPhoto}
                alt={`${wedding.groom.shortName} & ${wedding.bride.shortName}`}
                className="w-full h-full object-cover object-center"
              />
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  )
}
