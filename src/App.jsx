{/* Kartu Katalog HPP Horizontal - 3 Kolom ke Bawah */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {filtered.map((p) => {
          const photoKey = getProductPhotoKey(p);
          const photoSrc = productPhotos[photoKey] || p.foto_url || '';
          const totalHpp =
            Number(p.biaya_kemasan) +
            Number(p.biaya_benang) +
            Number(p.biaya_hardware) +
            Number(p.biaya_aksesoris) +
            Number(p.biaya_ring) +
            Number(p.biaya_lain);
          const margin = Number(p.harga_jual) - totalHpp;
          const marginPct =
            p.harga_jual > 0 ? ((margin / p.harga_jual) * 100).toFixed(1) : '0.0';
          const gaji = margin > 0 ? margin * (settings.gaji_diri_persen / 100) : 0;
          const brand = margin > 0 ? margin * (settings.brand_persen / 100) : 0;

          return (
            <div
              key={p.id}
              className="bg-white rounded-2xl border border-stone-200/80 shadow-sm overflow-hidden flex flex-col sm:flex-row"
            >
              {/* Kolom Kiri: Foto Utuh */}
              <div className="sm:w-32 xl:w-36 shrink-0 bg-rose-50/70 border-b sm:border-b-0 sm:border-r border-stone-100 p-2 flex flex-col justify-between gap-1.5">
                <div className="w-full h-32 sm:h-full min-h-[112px] rounded-xl bg-white border border-rose-100 flex items-center justify-center overflow-hidden p-1">
                  {photoSrc ? (
                    <img
                      src={photoSrc}
                      alt={p.nama_produk}
                      className="w-full h-full object-contain rounded-lg"
                    />
                  ) : (
                    <div className="text-center text-rose-300">
                      <p className="text-2xl">🧶</p>
                      <p className="text-[9px] text-stone-400 mt-1">Belum ada foto</p>
                    </div>
                  )}
                </div>

                <label className="w-full text-center bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-semibold py-1 rounded-lg cursor-pointer transition">
                  📷 {photoSrc ? 'Ganti' : 'Upload'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleQuickCardPhotoUpload(p, e)}
                    className="hidden"
                  />
                </label>
              </div>

              {/* Kolom Kanan: Nama Produk & Info HPP */}
              <div className="flex-1 p-3 flex flex-col justify-between gap-2 min-w-0">
                <div>
                  <div className="flex items-start justify-between gap-1.5">
                    <div className="min-w-0">
                      <span className="text-[9px] font-mono font-bold bg-stone-100 text-stone-600 px-1.5 py-0.5 rounded">
                        {p.kode_produk}
                      </span>
                      <h3 className="font-bold text-sm text-stone-800 mt-1 leading-tight truncate">
                        {p.nama_produk}
                      </h3>
                      {p.nama_benang && (
                        <p className="text-[10px] text-stone-400 mt-0.5 truncate">
                          {p.nama_benang}
                        </p>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-bold text-xs text-rose-600">{rp(p.harga_jual)}</p>
                      <span className="inline-block text-[9px] bg-emerald-50 text-emerald-700 font-semibold px-1.5 py-0.5 rounded-full mt-0.5">
                        {marginPct}%
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1 mt-2.5 pt-2 border-t border-stone-100 text-[10px]">
                    <div>
                      <p className="text-stone-400">HPP</p>
                      <p className="font-semibold truncate">{rp(totalHpp)}</p>
                    </div>
                    <div>
                      <p className="text-stone-400">Gaji</p>
                      <p className="font-semibold text-rose-600 truncate">{rp(gaji)}</p>
                    </div>
                    <div>
                      <p className="text-stone-400">Brand</p>
                      <p className="font-semibold text-amber-700 truncate">{rp(brand)}</p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap justify-end gap-1 pt-2 border-t border-stone-100">
                  {photoSrc && (
                    <button
                      type="button"
                      onClick={() => onSetProductPhoto(photoKey, '')}
                      className="text-[10px] text-stone-500 bg-stone-50 border border-stone-200 px-2 py-0.5 rounded-lg font-medium"
                    >
                      Hapus Foto
                    </button>
                  )}
                  <button
                    onClick={() => handleStartEdit(p)}
                    className="text-[10px] text-stone-700 bg-stone-100 border border-stone-200 px-2.5 py-0.5 rounded-lg font-medium"
                  >
                    ✏️ Edit
                  </button>
                  <button
                    onClick={() => handleDeleteProduct(p.id, p.nama_produk, photoKey)}
                    className="text-[10px] text-rose-600 bg-rose-50 border border-rose-200 px-2.5 py-0.5 rounded-lg font-medium"
                  >
                    🗑️
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
