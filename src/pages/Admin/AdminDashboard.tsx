import { Link } from 'react-router-dom'
import { Sparkles, Plus, ExternalLink, Camera, Heart, Calendar } from 'lucide-react'
import { authService } from '../../services/auth/authService'
import { storeApi, useStore } from '../../services/wedding/store'
import { formatWeddingDate } from '../../utils'

export function AdminDashboard() {
  const session = authService.getSession()!
  const { db } = useStore()
  const weddings = db.weddings.filter((w) => w.ownerId === session.userId)
  const defaultWedding = weddings[0]

  return (
    <div className="space-y-8 font-sans">
      {/* Top Welcome & Create */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs tracking-[0.25em] uppercase text-stone-500 font-bold">Bảng Điều Khiển Quản Trị</p>
          <h1 className="serif text-3xl sm:text-4xl text-[#450b14] font-bold mt-1">Quản Lý Thiệp Cưới & Template</h1>
          <p className="text-xs text-stone-600 mt-1">Upload nội dung, ảnh cưới, album ảnh và thiết lập mẫu thiệp trực tuyến</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {defaultWedding && (
            <Link
              to={`/admin/weddings/${defaultWedding.id}/template-studio`}
              className="bg-[#450b14] text-amber-100 hover:bg-[#5c101d] px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider font-bold shadow-md flex items-center gap-2 transition-all"
            >
              <Sparkles size={15} /> Mở Template Studio
            </Link>
          )}
          <button
            className="bg-amber-100 text-[#450b14] border border-amber-300 hover:bg-amber-200 px-4 py-2.5 rounded-xl text-xs uppercase tracking-wider font-bold shadow-xs flex items-center gap-1.5 transition-all"
            onClick={() => {
              const w = storeApi.createWedding(session.userId, {})
              window.location.href = `/admin/weddings/${w.id}/template-studio`
            }}
          >
            <Plus size={15} /> Tạo Mẫu Mới
          </button>
        </div>
      </div>

      {/* Featured Template Studio Banner Card */}
      <div className="bg-gradient-to-r from-[#450b14] via-[#5c101d] to-[#7a1c2d] text-white p-6 sm:p-8 rounded-2xl shadow-lg border border-amber-900/40 relative overflow-hidden">
        <div className="relative z-10 max-w-2xl">
          <span className="bg-amber-400/20 text-amber-200 border border-amber-300/30 text-[11px] font-bold uppercase tracking-widest px-3 py-1 rounded-full inline-flex items-center gap-1.5 mb-3">
            <Sparkles size={13} /> Trang Quản Trị Mẫu Toàn Diện
          </span>
          <h2 className="serif text-2xl sm:text-3xl text-amber-50 font-bold">
            Trang Quản Trị & Upload Nội Dung Cho Template
          </h2>
          <p className="text-xs sm:text-sm text-amber-100/80 mt-2 leading-relaxed">
            Thiết lập toàn bộ thông tin quan trọng (Cô dâu, Chú rể, Ngày giờ, Địa điểm), upload ảnh Save The Date, ảnh bìa, avatar, mã QR mừng cưới và kéo thả hàng loạt ảnh vào Album cưới chỉ trên 1 trang duy nhất!
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            {defaultWedding ? (
              <Link
                to={`/admin/weddings/${defaultWedding.id}/template-studio`}
                className="bg-amber-400 hover:bg-amber-300 text-[#450b14] px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider shadow-md flex items-center gap-2 transition-all"
              >
                <Sparkles size={15} /> Bắt đầu với Template Studio
              </Link>
            ) : (
              <button
                onClick={() => {
                  const w = storeApi.createWedding(session.userId, {})
                  window.location.href = `/admin/weddings/${w.id}/template-studio`
                }}
                className="bg-amber-400 hover:bg-amber-300 text-[#450b14] px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider shadow-md flex items-center gap-2 transition-all"
              >
                <Plus size={15} /> Tạo Template Đầu Tiên
              </button>
            )}
            {defaultWedding && (
              <Link
                to={`/w/${defaultWedding.slug}`}
                target="_blank"
                className="bg-white/10 hover:bg-white/20 text-white border border-white/20 px-4 py-2.5 rounded-xl text-xs font-semibold tracking-wider uppercase flex items-center gap-1.5 transition-all"
              >
                <ExternalLink size={14} /> Xem Thiệp Mẫu Demo
              </Link>
            )}
          </div>
        </div>
        <div className="hidden lg:block absolute -right-6 -bottom-8 opacity-15 pointer-events-none text-[180px]">
          💒
        </div>
      </div>

      {/* List of Wedding Templates */}
      <div>
        <h3 className="serif text-2xl text-[#450b14] font-bold mb-4">Danh Sách Mẫu Thiệp Đã Tạo</h3>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {weddings.map((w) => {
            const guests = db.guests.filter((g) => g.weddingId === w.id)
            const rsvps = db.rsvps.filter((r) => r.weddingId === w.id)
            const photos = db.photos.filter((p) => p.weddingId === w.id)
            return (
              <div
                key={w.id}
                className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
              >
                {/* Image Cover Preview */}
                <div className="relative h-40 bg-stone-200 overflow-hidden">
                  <img
                    src={w.coverImage || w.heroImage || '/hero-wedding.jpg'}
                    alt={w.groom.shortName}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent flex items-end p-4">
                    <div>
                      <span className="bg-[#450b14] text-amber-100 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
                        {w.status}
                      </span>
                      <h4 className="serif text-xl font-bold text-white mt-1">
                        {w.groom.shortName} & {w.bride.shortName}
                      </h4>
                    </div>
                  </div>
                </div>

                {/* Details */}
                <div className="p-4 space-y-2.5 text-xs text-stone-600 flex-1">
                  <div className="flex items-center gap-1.5">
                    <Calendar size={14} className="text-[#450b14]" />
                    <span>Ngày cưới: <strong>{formatWeddingDate(w.weddingDate)}</strong></span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Camera size={14} className="text-[#450b14]" />
                    <span>Album: <strong>{photos.length}</strong> ảnh</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Heart size={14} className="text-[#450b14]" />
                    <span>Template: <strong className="text-stone-800">{w.templateId}</strong> · Theme: <strong className="capitalize">{w.themeId}</strong></span>
                  </div>
                  <div className="text-[11px] text-stone-400 pt-1 border-t">
                    {guests.length} khách mời · {rsvps.length} xác nhận RSVP
                  </div>
                </div>

                {/* Card Actions */}
                <div className="p-3 bg-stone-50 border-t border-stone-100 flex items-center justify-between gap-2">
                  <Link
                    to={`/admin/weddings/${w.id}/template-studio`}
                    className="flex-1 bg-[#450b14] hover:bg-[#5c101d] text-amber-100 py-2 px-3 rounded-xl text-xs font-semibold text-center tracking-wider uppercase transition-colors"
                  >
                    ⚡ Template Studio
                  </Link>
                  <Link
                    to={`/w/${w.slug}`}
                    target="_blank"
                    className="border border-stone-300 bg-white hover:bg-stone-100 text-stone-700 py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center transition-colors"
                    title="Xem thiệp công khai"
                  >
                    <ExternalLink size={14} />
                  </Link>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
