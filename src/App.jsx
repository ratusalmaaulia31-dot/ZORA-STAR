import React, { useState, useEffect, useMemo } from 'react';

const SUPABASE_URL = 'https://orjqrywkjtwjofnmfsnx.supabase.co';
const SUPABASE_KEY = (
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  'sb_publishable_maejq-J_HzNxggCMtx0g1Q_Bj5Aj'
).trim();

async function sbFetch(path, options = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...options,
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...(options.headers || {}),
    },
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText || `HTTP ${res.status}`);
  }
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

const rp = (num) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(num || 0);

const todayStr = () => new Date().toISOString().slice(0, 10);

const ITEMS_PREFIX = '__ZORA_ITEMS__:';
const PHOTO_STORAGE_KEY = 'ZORA_STAR_PRODUCT_PHOTOS_V1';

function loadProductPhotos() {
  try {
    const raw = localStorage.getItem(PHOTO_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveProductPhotos(map) {
  try {
    localStorage.setItem(PHOTO_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Abaikan jika kuota storage penuh
  }
}

function compressImageFile(file, maxSize = 720, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak valid'));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width || 1, img.height || 1));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function encodeOrderPayloadMeta(items, noteText, ongkir) {
  const cleanItems = (items || []).map((it) => ({
    kode_produk: it.is_custom ? 'CUSTOM' : it.kode_produk || 'CUSTOM',
    nama_produk: (it.nama_produk || '').trim(),
    is_custom: !!it.is_custom,
    hpp_satuan: Number(it.hpp_satuan || 0),
    harga_satuan: Number(it.harga_satuan || 0),
    jumlah: Math.max(1, Number(it.jumlah || 1)),
    warna: (it.warna || '').trim(),
    catatan: (it.catatan || '').trim(),
  }));
  return (
    ITEMS_PREFIX +
    JSON.stringify({
      v: 1,
      ongkir: Math.max(0, Number(ongkir || 0)),
      note: (noteText || '').trim(),
      items: cleanItems,
    })
  );
}

function parseOrderMeta(order) {
  const raw = String(order?.note_custom || '');
  if (raw.startsWith(ITEMS_PREFIX)) {
    try {
      const parsed = JSON.parse(raw.slice(ITEMS_PREFIX.length));
      const items = Array.isArray(parsed.items) && parsed.items.length > 0 ? parsed.items : null;
      if (items) {
        return {
          items,
          note: String(parsed.note || ''),
          ongkir: Math.max(0, Number(parsed.ongkir || 0)),
          isStructured: true,
        };
      }
    } catch {
      // fallback ke format biasa
    }
  }

  return {
    items: [
      {
        kode_produk: order?.kode_produk || 'CUSTOM',
        nama_produk: order?.nama_produk || 'Produk',
        is_custom: !!order?.is_custom || order?.kode_produk === 'CUSTOM',
        hpp_satuan: Number(order?.hpp_satuan || 0),
        harga_satuan: Number(order?.harga_satuan || 0),
        jumlah: Math.max(1, Number(order?.jumlah || 1)),
        warna: order?.warna || '',
        catatan: '',
      },
    ],
    note: raw,
    ongkir: Math.max(0, Number(order?.ongkir || 0)),
    isStructured: false,
  };
}

function computeOrderTotals(order) {
  const meta = parseOrderMeta(order);
  const diskon = Number(order?.potongan || 0);
  if (meta.isStructured) {
    const subtotal = meta.items.reduce(
      (sum, it) => sum + Number(it.harga_satuan || 0) * Number(it.jumlah || 1),
      0
    );
    const hppTotal = meta.items.reduce(
      (sum, it) => sum + Number(it.hpp_satuan || 0) * Number(it.jumlah || 1),
      0
    );
    const tagihan = subtotal - diskon;
    return { subtotal, hppTotal, tagihan, ongkir: meta.ongkir, meta };
  }

  const jumlah = Number(order?.jumlah || 1);
  const subtotal = Number(order?.harga_satuan || 0) * jumlah;
  const hppTotal = Number(order?.hpp_satuan || 0) * jumlah;
  const tagihan = subtotal - diskon;
  return { subtotal, hppTotal, tagihan, ongkir: meta.ongkir, meta };
}

function buildOrderCodeMap(orders) {
  const sortedAsc = [...orders].sort((a, b) => {
    const da = String(a.tanggal_pemesanan || '');
    const db = String(b.tanggal_pemesanan || '');
    if (da !== db) return da.localeCompare(db);
    return Number(a.id || 0) - Number(b.id || 0);
  });

  const map = {};
  sortedAsc.forEach((o, idx) => {
    map[o.id] = o.kode_pesanan || `ORD-${String(idx + 1).padStart(4, '0')}`;
  });
  return map;
}

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [settings, setSettings] = useState({ gaji_diri_persen: 40, brand_persen: 60 });
  const [packaging, setPackaging] = useState([]);
  const [products, setProducts] = useState([]);
  const [productPhotos, setProductPhotos] = useState(() => loadProductPhotos());
  const [orders, setOrders] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSetProductPhoto = (productKey, dataUrl) => {
    setProductPhotos((prev) => {
      const next = { ...prev };
      if (dataUrl) {
        next[productKey] = dataUrl;
      } else {
        delete next[productKey];
      }
      saveProductPhotos(next);
      return next;
    });
  };

  const fetchAll = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const [setData, pkgData, prodData, ordData, expData] = await Promise.all([
        sbFetch('app_settings?select=*&limit=1'),
        sbFetch('packaging_items?select=*&order=id.asc'),
        sbFetch('products?select=*&order=kode_produk.asc'),
        sbFetch('orders?select=*&order=tanggal_pemesanan.desc,id.desc'),
        sbFetch('expenses?select=*&order=tanggal.desc,id.desc'),
      ]);

      if (setData && setData[0]) setSettings(setData[0]);
      if (pkgData) setPackaging(pkgData);
      if (prodData) setProducts(prodData);
      if (ordData) setOrders(ordData);
      if (expData) setExpenses(expData);
    } catch (err) {
      setErrorMsg(err.message || 'Gagal mengambil data dari Supabase');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const orderCodeMap = useMemo(() => buildOrderCodeMap(orders), [orders]);

  const financeSummary = useMemo(() => {
    let omzet = 0, uangMasuk = 0, gajiDiri = 0, danaBrand = 0, totalHpp = 0;
    const gPersen = settings.gaji_diri_persen / 100;
    const bPersen = settings.brand_persen / 100;

    orders.forEach((o) => {
      const { tagihan, hppTotal } = computeOrderTotals(o);
      const masuk = Number(o.uang_masuk || 0);
      const ongkosBantu = Number(o.ongkos_jasa_bantu || 0);

      omzet += tagihan;
      uangMasuk += masuk;
      totalHpp += hppTotal;

      const marginMasuk = masuk - hppTotal - ongkosBantu;
      if (marginMasuk > 0) {
        gajiDiri += marginMasuk * gPersen;
        danaBrand += marginMasuk * bPersen;
      }
    });

    const totalPengeluaran = expenses.reduce((acc, e) => acc + Number(e.nominal || 0), 0);
    return { omzet, uangMasuk, gajiDiri, danaBrand, totalHpp, totalPengeluaran };
  }, [orders, expenses, settings]);

  if (loading) {
    return (
      <div className="min-h-screen bg-rose-50/50 flex flex-col items-center justify-center text-rose-800">
        <p className="text-2xl mb-2">🧶</p>
        <p className="font-medium text-sm">Memuat Data ZORA STAR...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-stone-50 text-stone-800 pb-24">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,600;0,700;1,600&family=Oswald:wght@500;600;700&family=Space+Mono:wght@400;700&display=swap');

        .receipt-check-card {
          background-color: #f7f5f2;
          color: #b84255;
          font-family: 'Space Mono', monospace;
          border: 1.5px solid rgba(184, 66, 85, 0.45);
          box-shadow: 0 20px 45px rgba(0, 0, 0, 0.25);
        }
        .receipt-check-title {
          font-family: 'Oswald', Impact, sans-serif;
          color: #b84255;
          letter-spacing: 0.05em;
        }
        .receipt-check-boxes {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          border: 1.5px solid #c95b6c;
          background-color: #f7f5f2;
        }
        .receipt-check-box {
          border-right: 1.5px solid #c95b6c;
          padding: 6px 6px;
          text-align: center;
        }
        .receipt-check-box:last-child {
          border-right: none;
        }
        .receipt-check-label-blue {
          color: #184f9c;
        }
        .receipt-check-value-red {
          font-family: 'Cormorant Garamond', Georgia, serif;
          font-style: italic;
          color: #b84255;
        }
        .receipt-check-subbar {
          border-left: 1.5px solid #c95b6c;
          border-right: 1.5px solid #c95b6c;
          border-bottom: 1.5px solid #c95b6c;
          padding: 4px 8px;
          text-align: center;
          font-size: 9px;
          font-weight: 700;
          letter-spacing: 0.16em;
          text-transform: uppercase;
          color: #184f9c;
          background-color: #f7f5f2;
        }
        .receipt-check-ledger {
          background-color: #fdf5f7;
          background-image: repeating-linear-gradient(
            to bottom,
            transparent 0px,
            transparent 24px,
            rgba(201, 91, 108, 0.22) 24px,
            rgba(201, 91, 108, 0.22) 25.2px
          );
          border: 1.5px solid #c95b6c;
          border-top: none;
        }
        .receipt-product-red {
          font-family: 'Cormorant Garamond', Georgia, serif;
          font-style: italic;
          color: #b84255;
        }
        .receipt-ledger-red {
          color: #b84255;
        }
        .receipt-blue-stamp {
          width: 84px;
          height: 84px;
          border-radius: 9999px;
          border: 2.5px solid #184f9c;
          color: #184f9c;
          display: flex;
          align-items: center;
          justify-content: center;
          transform: rotate(-12deg);
          background: rgba(247, 245, 242, 0.88);
          position: relative;
        }
        .receipt-blue-stamp::before {
          content: '';
          position: absolute;
          inset: 4px;
          border-radius: 9999px;
          border: 1.5px dashed rgba(24, 79, 156, 0.8);
        }
        .receipt-blue-footer {
          color: #184f9c;
          border-top: 1.5px solid #c95b6c;
          background-color: #f7f5f2;
        }
        @media print {
          @page {
            size: 80mm 250mm;
            margin: 3mm;
          }
          body {
            background: #ffffff !important;
          }
          .struk-print-sheet {
            width: 74mm !important;
            max-width: 74mm !important;
            margin: 0 auto !important;
          }
          .receipt-check-card,
          .receipt-check-ledger,
          .receipt-blue-stamp,
          .receipt-blue-footer {
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
        }
      `}</style>

      <header className="w-full bg-gradient-to-r from-rose-500 to-pink-500 text-white px-5 md:px-8 py-4 sticky top-0 z-20 shadow-sm print:hidden">
        <div className="w-full flex justify-between items-center">
          <div>
            <h1 className="font-bold text-lg md:text-xl tracking-wide">✨ ZORA STAR</h1>
            <p className="text-xs text-rose-100">Crochet Studio & HPP Manager</p>
          </div>
          <div className="text-right text-xs bg-white/15 px-3.5 py-1.5 rounded-full font-medium">
            Split {settings.gaji_diri_persen}% : {settings.brand_persen}%
          </div>
        </div>
      </header>

      {errorMsg && (
        <div className="m-4 md:mx-8 p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 print:hidden">
          <b>Info Database:</b> {errorMsg}
        </div>
      )}

      <main className="w-full p-4 md:px-8 md:py-6">
        {activeTab === 'dashboard' && (
          <DashboardTab
            orders={orders}
            orderCodeMap={orderCodeMap}
            summary={financeSummary}
            settings={settings}
            onRefresh={fetchAll}
          />
        )}
        {activeTab === 'hpp' && (
          <HppTab
            products={products}
            productPhotos={productPhotos}
            onSetProductPhoto={handleSetProductPhoto}
            packaging={packaging}
            settings={settings}
            onRefresh={fetchAll}
          />
        )}
        {activeTab === 'transaksi' && (
          <TransaksiTab
            orders={orders}
            orderCodeMap={orderCodeMap}
            expenses={expenses}
            products={products}
            onRefresh={fetchAll}
          />
        )}
        {activeTab === 'laporan' && (
          <LaporanTab
            orders={orders}
            expenses={expenses}
            summary={financeSummary}
            settings={settings}
            onUpdateSettings={async (newGaji) => {
              try {
                const newBrand = 100 - newGaji;
                await sbFetch('app_settings?id=eq.1', {
                  method: 'PATCH',
                  body: JSON.stringify({ gaji_diri_persen: newGaji, brand_persen: newBrand }),
                });
                fetchAll();
              } catch (err) {
                alert('Gagal update pengaturan:\n' + (err.message || err));
              }
            }}
          />
        )}
      </main>

      <nav className="fixed bottom-0 left-0 right-0 w-full bg-white border-t border-stone-200 flex justify-around py-2.5 px-2 md:px-8 z-30 shadow-lg print:hidden">
        {[
          { id: 'dashboard', label: 'Dashboard', icon: '📊' },
          { id: 'hpp', label: 'Katalog HPP', icon: '🧮' },
          { id: 'transaksi', label: 'Transaksi', icon: '🛍️' },
          { id: 'laporan', label: 'Laba Rugi', icon: '📑' },
        ].map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex flex-col md:flex-row md:gap-2 items-center justify-center py-1.5 px-4 md:px-6 rounded-xl transition ${
                active
                  ? 'text-rose-600 bg-rose-50 font-semibold'
                  : 'text-stone-400 hover:text-stone-600'
              }`}
            >
              <span className="text-base mb-0.5 md:mb-0">{tab.icon}</span>
              <span className="text-[11px] md:text-sm">{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

function DashboardTab({ orders, orderCodeMap, summary, settings, onRefresh }) {
  const antrian = orders.filter((o) => o.status_pengerjaan !== 'Selesai');
  const belumLunas = orders.filter((o) => o.status_pelunasan === 'DP');

  const updateStatusKerja = async (id, nextStatus) => {
    try {
      const patchBody = {
        status_pengerjaan: nextStatus,
        tanggal_selesai: nextStatus === 'Selesai' ? todayStr() : null,
      };
      await sbFetch(`orders?id=eq.${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patchBody),
      });
      onRefresh();
    } catch (err) {
      alert('Gagal update status:\n' + (err.message || err));
    }
  };

  const lunasiOrder = async (order) => {
    try {
      const { tagihan } = computeOrderTotals(order);
      await sbFetch(`orders?id=eq.${order.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status_pelunasan: 'Lunas',
          uang_masuk: tagihan,
          tanggal_pelunasan: todayStr(),
        }),
      });
      onRefresh();
    } catch (err) {
      alert('Gagal melunasi order:\n' + (err.message || err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 md:gap-4">
        <div className="bg-white p-4 rounded-2xl border border-stone-100 shadow-sm">
          <p className="text-xs text-stone-400">Perkiraan Omzet</p>
          <p className="text-base md:text-lg font-bold text-stone-800 mt-1">{rp(summary.omzet)}</p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-stone-100 shadow-sm">
          <p className="text-xs text-stone-400">Uang Masuk / DP</p>
          <p className="text-base md:text-lg font-bold text-emerald-600 mt-1">{rp(summary.uangMasuk)}</p>
        </div>
        <div className="bg-stone-100 p-4 rounded-2xl border border-stone-200 col-span-2 md:col-span-1">
          <p className="text-xs text-stone-600 font-medium">Total HPP</p>
          <p className="text-base md:text-lg font-bold text-stone-800 mt-1">{rp(summary.totalHpp)}</p>
        </div>
        <div className="bg-rose-50 p-4 rounded-2xl border border-rose-100">
          <p className="text-xs text-rose-600 font-medium">
            Gaji Diri ({settings.gaji_diri_persen}%)
          </p>
          <p className="text-base md:text-lg font-bold text-rose-700 mt-1">{rp(summary.gajiDiri)}</p>
        </div>
        <div className="bg-amber-50 p-4 rounded-2xl border border-amber-100">
          <p className="text-xs text-amber-700 font-medium">
            Dana Brand ({settings.brand_persen}%)
          </p>
          <p className="text-base md:text-lg font-bold text-amber-800 mt-1">{rp(summary.danaBrand)}</p>
        </div>
      </div>

      <section>
        <div className="flex justify-between items-center mb-3">
          <h2 className="font-bold text-sm md:text-base text-stone-700">
            🧶 Antrian Rajutan ({antrian.length})
          </h2>
        </div>
        {antrian.length === 0 ? (
          <p className="text-xs text-stone-400 bg-white p-6 rounded-2xl border border-stone-100 text-center">
            Semua pesanan sudah selesai dirajut!
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {antrian.map((o) => {
              const meta = parseOrderMeta(o);
              const ringkasanProduk = meta.isStructured
                ? meta.items.map((it) => `${it.jumlah}x ${it.nama_produk}`).join(', ')
                : `${o.jumlah}x ${o.nama_produk}`;
              const ringkasanWarna = meta.isStructured
                ? meta.items.map((it) => it.warna).filter(Boolean).join(', ')
                : o.warna;

              return (
                <div
                  key={o.id}
                  className="bg-white p-4 rounded-2xl border border-stone-100 shadow-sm flex flex-col justify-between"
                >
                  <div>
                    <div className="flex justify-between items-start">
                      <div>
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700">
                          {orderCodeMap[o.id] || o.kode_produk || 'CUSTOM'}
                        </span>
                        <h3 className="font-bold text-sm mt-1">{ringkasanProduk}</h3>
                        <p className="text-xs text-stone-500">
                          Pembeli:{' '}
                          <span className="font-medium text-stone-700">{o.nama_pembeli}</span> (
                          {o.asal_negara})
                        </p>
                      </div>
                      <span
                        className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg ${
                          o.status_pengerjaan === 'Proses Pengerjaan'
                            ? 'bg-amber-100 text-amber-700'
                            : 'bg-stone-100 text-stone-600'
                        }`}
                      >
                        {o.status_pengerjaan}
                      </span>
                    </div>
                    {(ringkasanWarna || meta.note) && (
                      <div className="mt-2.5 text-xs bg-stone-50 p-2.5 rounded-lg text-stone-600">
                        {ringkasanWarna && (
                          <p>
                            <b>Warna:</b> {ringkasanWarna}
                          </p>
                        )}
                        {meta.note && (
                          <p>
                            <b>Note:</b> {meta.note}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="mt-3.5 flex gap-2">
                    {o.status_pengerjaan === 'Belum Dikerjakan' && (
                      <button
                        onClick={() => updateStatusKerja(o.id, 'Proses Pengerjaan')}
                        className="flex-1 bg-amber-500 text-white text-xs font-semibold py-2 rounded-xl"
                      >
                        Mulai Kerjakan
                      </button>
                    )}
                    <button
                      onClick={() => updateStatusKerja(o.id, 'Selesai')}
                      className="flex-1 bg-emerald-600 text-white text-xs font-semibold py-2 rounded-xl"
                    >
                      ✅ Tandai Selesai
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section>
        <h2 className="font-bold text-sm md:text-base text-stone-700 mb-3">
          💳 Menunggu Pelunasan ({belumLunas.length})
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {belumLunas.map((o) => {
            const { tagihan } = computeOrderTotals(o);
            const sisa = tagihan - Number(o.uang_masuk || 0);
            const meta = parseOrderMeta(o);
            const ringkasanProduk = meta.isStructured
              ? meta.items.map((it) => `${it.jumlah}x ${it.nama_produk}`).join(', ')
              : o.nama_produk;

            return (
              <div
                key={o.id}
                className="bg-white p-4 rounded-2xl border border-amber-100 flex justify-between items-center shadow-sm"
              >
                <div>
                  <p className="font-bold text-sm">{o.nama_pembeli}</p>
                  <p className="text-xs text-stone-500">{ringkasanProduk}</p>
                  <p className="text-xs text-rose-600 font-semibold mt-0.5">
                    Kurang: {rp(sisa)}
                  </p>
                </div>
                <button
                  onClick={() => lunasiOrder(o)}
                  className="bg-stone-800 text-white text-xs font-medium px-3.5 py-2 rounded-xl"
                >
                  Set Lunas
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function HppTab({ products, productPhotos, onSetProductPhoto, packaging, settings, onRefresh }) {
  const [filterCat, setFilterCat] = useState('ALL');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);

  const [kategori, setKategori] = useState('WEARABLE');
  const [kodeEdit, setKodeEdit] = useState('');
  const [namaProduk, setNamaProduk] = useState('');
  const [namaBenang, setNamaBenang] = useState('');
  const [fotoUrl, setFotoUrl] = useState('');
  const [selectedPkg, setSelectedPkg] = useState([]);
  const [biayaKemasanManual, setBiayaKemasanManual] = useState(0);
  const [biayaBenang, setBiayaBenang] = useState('');
  const [biayaHardware, setBiayaHardware] = useState('');
  const [biayaAksesoris, setBiayaAksesoris] = useState('');
  const [biayaRing, setBiayaRing] = useState('');
  const [biayaLain, setBiayaLain] = useState('');
  const [hargaJual, setHargaJual] = useState('');

  const getProductPhotoKey = (p) => String(p?.id ?? p?.kode_produk ?? '');

  const totalKemasan =
    selectedPkg.length > 0
      ? selectedPkg.reduce((sum, id) => {
          const item = packaging.find((p) => p.id === id);
          return sum + (item ? Number(item.harga) : 0);
        }, 0)
      : Number(biayaKemasanManual || 0);

  const calcTotalHpp =
    totalKemasan +
    Number(biayaBenang || 0) +
    Number(biayaHardware || 0) +
    Number(biayaAksesoris || 0) +
    Number(biayaRing || 0) +
    Number(biayaLain || 0);

  const generateNextCode = (cat) => {
    const prefix = cat === 'WEARABLE' ? 'WR-' : 'AK-';
    const count = products.filter((p) => p.kategori === cat).length + 1;
    return `${prefix}${String(count).padStart(3, '0')}`;
  };

  const resetForm = () => {
    setEditingId(null);
    setKodeEdit('');
    setKategori('WEARABLE');
    setNamaProduk('');
    setNamaBenang('');
    setFotoUrl('');
    setSelectedPkg([]);
    setBiayaKemasanManual(0);
    setBiayaBenang('');
    setBiayaHardware('');
    setBiayaAksesoris('');
    setBiayaRing('');
    setBiayaLain('');
    setHargaJual('');
  };

  const handleStartEdit = (p) => {
    const key = getProductPhotoKey(p);
    setEditingId(p.id);
    setKodeEdit(p.kode_produk);
    setKategori(p.kategori || 'WEARABLE');
    setNamaProduk(p.nama_produk || '');
    setNamaBenang(p.nama_benang || '');
    setFotoUrl(productPhotos[key] || p.foto_url || '');
    setSelectedPkg([]);
    setBiayaKemasanManual(Number(p.biaya_kemasan || 0));
    setBiayaBenang(String(p.biaya_benang || ''));
    setBiayaHardware(String(p.biaya_hardware || ''));
    setBiayaAksesoris(String(p.biaya_aksesoris || ''));
    setBiayaRing(String(p.biaya_ring || ''));
    setBiayaLain(String(p.biaya_lain || ''));
    setHargaJual(String(p.harga_jual || ''));
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleUploadFormPhoto = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      setFotoUrl(compressed);
    } catch (err) {
      alert(err.message || 'Gagal memproses foto');
    }
  };

  const handleQuickCardPhotoUpload = async (p, e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      onSetProductPhoto(getProductPhotoKey(p), compressed);
    } catch (err) {
      alert(err.message || 'Gagal memproses foto');
    }
  };

  const handleDeleteProduct = async (id, nama, key) => {
    if (!window.confirm(`Yakin ingin menghapus produk "${nama}" dari Katalog HPP?`)) return;
    try {
      await sbFetch(`products?id=eq.${id}`, { method: 'DELETE' });
      onSetProductPhoto(key, '');
      onRefresh();
    } catch (err) {
      alert('Gagal menghapus produk:\n' + (err.message || err));
    }
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    if (!namaProduk.trim()) {
      alert('Nama produk wajib diisi!');
      return;
    }
    setSaving(true);
    try {
      const kodeFinal = editingId ? kodeEdit : generateNextCode(kategori);
      const payload = {
        kode_produk: kodeFinal,
        kategori,
        nama_produk: namaProduk.trim(),
        nama_benang: namaBenang.trim(),
        biaya_kemasan: totalKemasan,
        biaya_benang: Number(biayaBenang || 0),
        biaya_hardware: Number(biayaHardware || 0),
        biaya_aksesoris: Number(biayaAksesoris || 0),
        biaya_ring: Number(biayaRing || 0),
        biaya_lain: Number(biayaLain || 0),
        harga_jual: Number(hargaJual || 0),
      };

      let savedKey = editingId ? String(editingId) : kodeFinal;
      if (editingId) {
        await sbFetch(`products?id=eq.${editingId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        const created = await sbFetch('products', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        if (Array.isArray(created) && created[0]?.id != null) {
          savedKey = String(created[0].id);
        }
      }

      onSetProductPhoto(savedKey, (fotoUrl || '').trim());
      setShowForm(false);
      resetForm();
      onRefresh();
    } catch (err) {
      alert('Gagal menyimpan produk:\n' + (err.message || err));
    } finally {
      setSaving(false);
    }
  };

  const filtered = products.filter((p) => filterCat === 'ALL' || p.kategori === filterCat);

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <div className="flex gap-1.5 bg-stone-200/70 p-1 rounded-xl text-xs font-medium">
          {['ALL', 'WEARABLE', 'AKSESORI'].map((c) => (
            <button
              key={c}
              onClick={() => setFilterCat(c)}
              className={`px-3 md:px-4 py-1.5 rounded-lg ${
                filterCat === c ? 'bg-white text-rose-600 shadow-sm' : 'text-stone-600'
              }`}
            >
              {c === 'ALL' ? 'Semua' : c}
            </button>
          ))}
        </div>
        <button
          onClick={() => {
            if (showForm) {
              setShowForm(false);
              resetForm();
            } else {
              resetForm();
              setShowForm(true);
            }
          }}
          className="bg-rose-500 text-white text-xs md:text-sm font-semibold px-4 py-2 rounded-xl shadow-sm"
        >
          {showForm ? 'Tutup Form' : '+ Produk Baru'}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSaveProduct}
          className="bg-white p-5 rounded-2xl border border-rose-200 space-y-3 shadow-sm"
        >
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-sm md:text-base text-rose-700">
              {editingId ? 'Edit Produk & HPP' : 'Tambah Produk & Hitung HPP'}
            </h3>
            <span className="text-xs font-mono bg-rose-50 text-rose-600 px-2.5 py-0.5 rounded">
              Kode: {editingId ? kodeEdit : generateNextCode(kategori)}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="text-[11px] text-stone-500">Kategori</label>
              <select
                value={kategori}
                onChange={(e) => setKategori(e.target.value)}
                className="w-full border rounded-xl p-2 text-xs mt-0.5"
              >
                <option value="WEARABLE">WEARABLE (Tas/Baju)</option>
                <option value="AKSESORI">AKSESORI (Ganci/Boneka)</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] text-stone-500">Nama Produk *</label>
              <input
                required
                value={namaProduk}
                onChange={(e) => setNamaProduk(e.target.value)}
                placeholder="Contoh: Daisy Bag"
                className="w-full border rounded-xl p-2 text-xs mt-0.5"
              />
            </div>
            <div>
              <label className="text-[11px] text-stone-500">Jenis Benang yang Dipakai</label>
              <input
                value={namaBenang}
                onChange={(e) => setNamaBenang(e.target.value)}
                placeholder="Milk cotton, messy yarn..."
                className="w-full border rounded-xl p-2 text-xs mt-0.5"
              />
            </div>
          </div>

          <div className="bg-rose-50/60 p-3.5 rounded-xl border border-rose-100 flex flex-col sm:flex-row items-start sm:items-center gap-3.5">
            <div className="w-24 h-24 rounded-xl bg-white border border-rose-200 overflow-hidden flex items-center justify-center shrink-0 p-1">
              {fotoUrl ? (
                <img
                  src={fotoUrl}
                  alt="Preview produk"
                  className="w-full h-full object-contain rounded-lg"
                />
              ) : (
                <span className="text-2xl text-rose-300">🖼️</span>
              )}
            </div>
            <div className="flex-1 w-full space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <label className="bg-white border border-rose-200 text-rose-700 text-xs font-semibold px-3 py-1.5 rounded-lg cursor-pointer hover:bg-rose-50">
                  📷 Pilih Foto dari Perangkat
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleUploadFormPhoto}
                    className="hidden"
                  />
                </label>
                {fotoUrl && (
                  <button
                    type="button"
                    onClick={() => setFotoUrl('')}
                    className="text-xs text-stone-600 bg-white border border-stone-200 px-2.5 py-1.5 rounded-lg"
                  >
                    Hapus Foto
                  </button>
                )}
              </div>
              <input
                value={fotoUrl.startsWith('data:') ? '' : fotoUrl}
                onChange={(e) => setFotoUrl(e.target.value)}
                placeholder={
                  fotoUrl.startsWith('data:')
                    ? 'Foto terunggah dari perangkat (tersimpan otomatis)'
                    : 'Atau tempel link / URL foto produk...'
                }
                className="w-full border bg-white rounded-xl p-2 text-xs"
              />
            </div>
          </div>

          <div className="bg-amber-50/70 p-3.5 rounded-xl border border-amber-100">
            <div className="flex justify-between text-xs font-semibold text-amber-900 mb-2">
              <span>Checklist Kemasan</span>
              <span>Total: {rp(totalKemasan)}</span>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              {packaging.map((pkg) => {
                const checked = selectedPkg.includes(pkg.id);
                return (
                  <label
                    key={pkg.id}
                    className="flex items-center gap-1.5 text-[11px] bg-white p-2 rounded-lg border border-amber-100 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedPkg(
                          checked
                            ? selectedPkg.filter((i) => i !== pkg.id)
                            : [...selectedPkg, pkg.id]
                        )
                      }
                    />
                    <span className="truncate flex-1">{pkg.nama}</span>
                    <span className="text-stone-400">{pkg.harga / 1000}k</span>
                  </label>
                );
              })}
            </div>
            {editingId && selectedPkg.length === 0 && biayaKemasanManual > 0 && (
              <p className="text-[10px] text-amber-700 mt-1.5">
                Menggunakan total kemasan sebelumnya ({rp(biayaKemasanManual)}). Centang ulang di atas jika ingin mengubah.
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            <div>
              <label className="text-[11px] text-stone-500">Biaya Benang (Rp)</label>
              <input
                type="number"
                value={biayaBenang}
                onChange={(e) => setBiayaBenang(e.target.value)}
                className="w-full border rounded-xl p-2 text-xs mt-0.5"
              />
            </div>
            <div>
              <label className="text-[11px] text-stone-500">
                {kategori === 'WEARABLE' ? 'Magnet (Rp)' : 'Gantungan Kunci (Rp)'}
              </label>
              <input
                type="number"
                value={biayaHardware}
                onChange={(e) => setBiayaHardware(e.target.value)}
                className="w-full border rounded-xl p-2 text-xs mt-0.5"
              />
            </div>
            <div>
              <label className="text-[11px] text-stone-500">
                {kategori === 'WEARABLE' ? 'Pouch / Puring (Rp)' : 'Aksesori Tambahan (Rp)'}
              </label>
              <input
                type="number"
                value={biayaAksesoris}
                onChange={(e) => setBiayaAksesoris(e.target.value)}
                className="w-full border rounded-xl p-2 text-xs mt-0.5"
              />
            </div>
            <div>
              <label className="text-[11px] text-stone-500">
                {kategori === 'WEARABLE' ? 'Ring D (Rp)' : 'Jump Ring (Rp)'}
              </label>
              <input
                type="number"
                value={biayaRing}
                onChange={(e) => setBiayaRing(e.target.value)}
                className="w-full border rounded-xl p-2 text-xs mt-0.5"
              />
            </div>
            <div>
              <label className="text-[11px] text-stone-500">Bahan Lain-lain (Rp)</label>
              <input
                type="number"
                value={biayaLain}
                onChange={(e) => setBiayaLain(e.target.value)}
                className="w-full border rounded-xl p-2 text-xs mt-0.5"
              />
            </div>
            <div>
              <label className="text-[11px] text-rose-600 font-semibold">Harga Jual (Rp)</label>
              <input
                type="number"
                required
                value={hargaJual}
                onChange={(e) => setHargaJual(e.target.value)}
                className="w-full border border-rose-300 rounded-xl p-2 text-xs mt-0.5"
              />
            </div>
          </div>

          <div className="bg-stone-900 text-white p-3.5 rounded-xl flex justify-between items-center text-xs">
            <div>
              <p className="text-stone-400">
                Total HPP: <b className="text-white">{rp(calcTotalHpp)}</b>
              </p>
              <p className="text-emerald-400 mt-0.5">
                Estimasi Margin: <b>{rp(Number(hargaJual || 0) - calcTotalHpp)}</b>
              </p>
            </div>
            <div className="flex gap-2">
              {editingId && (
                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false);
                    resetForm();
                  }}
                  className="bg-stone-700 px-3 py-2 rounded-xl font-bold"
                >
                  Batal
                </button>
              )}
              <button
                type="submit"
                disabled={saving}
                className="bg-rose-500 px-5 py-2 rounded-xl font-bold disabled:opacity-50"
              >
                {saving ? 'Menyimpan...' : editingId ? 'Update' : 'Simpan'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Kartu Katalog HPP Horizontal: Foto di Kiri (utuh/tidak terpotong), Nama & Rincian di Kanan */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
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
              <div className="sm:w-44 md:w-48 shrink-0 bg-rose-50/70 border-b sm:border-b-0 sm:border-r border-stone-100 p-2.5 flex flex-col justify-between gap-2">
                <div className="w-full h-36 sm:h-full min-h-[124px] rounded-xl bg-white border border-rose-100 flex items-center justify-center overflow-hidden p-1.5">
                  {photoSrc ? (
                    <img
                      src={photoSrc}
                      alt={p.nama_produk}
                      className="w-full h-full object-contain rounded-lg"
                    />
                  ) : (
                    <div className="text-center text-rose-300">
                      <p className="text-3xl">🧶</p>
                      <p className="text-[10px] text-stone-400 mt-1">Belum ada foto</p>
                    </div>
                  )}
                </div>

                <label className="w-full text-center bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-semibold py-1.5 rounded-lg cursor-pointer transition">
                  📷 {photoSrc ? 'Ganti Foto' : 'Upload Foto'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleQuickCardPhotoUpload(p, e)}
                    className="hidden"
                  />
                </label>
              </div>

              {/* Kolom Kanan: Nama Produk & Info HPP */}
              <div className="flex-1 p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-mono font-bold bg-stone-100 text-stone-600 px-2 py-0.5 rounded">
                        {p.kode_produk}
                      </span>
                      <h3 className="font-bold text-base text-stone-800 mt-1">
                        {p.nama_produk}
                      </h3>
                      {p.nama_benang && (
                        <p className="text-[11px] text-stone-400 mt-0.5">
                          Benang: {p.nama_benang}
                        </p>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-bold text-sm text-rose-600">{rp(p.harga_jual)}</p>
                      <span className="inline-block text-[10px] bg-emerald-50 text-emerald-700 font-semibold px-2 py-0.5 rounded-full mt-0.5">
                        Margin {marginPct}%
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 mt-3 pt-2.5 border-t border-stone-100 text-[11px]">
                    <div>
                      <p className="text-stone-400">Total HPP</p>
                      <p className="font-semibold">{rp(totalHpp)}</p>
                    </div>
                    <div>
                      <p className="text-stone-400">Gaji ({settings.gaji_diri_persen}%)</p>
                      <p className="font-semibold text-rose-600">{rp(gaji)}</p>
                    </div>
                    <div>
                      <p className="text-stone-400">Brand ({settings.brand_persen}%)</p>
                      <p className="font-semibold text-amber-700">{rp(brand)}</p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap justify-end gap-1.5 pt-2 border-t border-stone-100">
                  {photoSrc && (
                    <button
                      type="button"
                      onClick={() => onSetProductPhoto(photoKey, '')}
                      className="text-[11px] text-stone-500 bg-stone-50 border border-stone-200 px-2.5 py-1 rounded-lg font-medium"
                    >
                      Hapus Foto
                    </button>
                  )}
                  <button
                    onClick={() => handleStartEdit(p)}
                    className="text-[11px] text-stone-700 bg-stone-100 border border-stone-200 px-3 py-1 rounded-lg font-medium"
                  >
                    ✏️ Edit
                  </button>
                  <button
                    onClick={() => handleDeleteProduct(p.id, p.nama_produk, photoKey)}
                    className="text-[11px] text-rose-600 bg-rose-50 border border-rose-200 px-3 py-1 rounded-lg font-medium"
                  >
                    🗑️ Hapus
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const makeEmptyItem = () => ({
  is_custom: false,
  kode_produk: '',
  nama_produk: '',
  hpp_satuan: 0,
  harga_satuan: 0,
  jumlah: 1,
  warna: '',
  catatan: '',
});

function TransaksiTab({ orders, orderCodeMap, expenses, products, onRefresh }) {
  const [subTab, setSubTab] = useState('order');
  const [showOrderForm, setShowOrderForm] = useState(false);
  const [editingOrderId, setEditingOrderId] = useState(null);
  const [editingExpId, setEditingExpId] = useState(null);
  const [selectedOrderDetail, setSelectedOrderDetail] = useState(null);
  const [savingOrder, setSavingOrder] = useState(false);
  const [savingExp, setSavingExp] = useState(false);

  const [orderItems, setOrderItems] = useState([makeEmptyItem()]);
  const [namaPembeli, setNamaPembeli] = useState('');
  const [asalNegara, setAsalNegara] = useState('Indonesia');
  const [noWa, setNoWa] = useState('');
  const [alamat, setAlamat] = useState('');
  const [noteCustom, setNoteCustom] = useState('');
  const [pakaiOngkir, setPakaiOngkir] = useState(false);
  const [ongkir, setOngkir] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState('Transfer BCA');
  const [potongan, setPotongan] = useState(0);
  const [ongkosBantu, setOngkosBantu] = useState(0);
  const [uangMasuk, setUangMasuk] = useState(0);
  const [statusPelunasan, setStatusPelunasan] = useState('DP');
  const [statusPengerjaan, setStatusPengerjaan] = useState('Belum Dikerjakan');
  const [tanggalPemesanan, setTanggalPemesanan] = useState(todayStr());
  const [tanggalSelesai, setTanggalSelesai] = useState('');

  const [expTipe, setExpTipe] = useState('BAHAN_BAKU');
  const [expNama, setExpNama] = useState('');
  const [expWarna, setExpWarna] = useState('');
  const [expQty, setExpQty] = useState(1);
  const [expNominal, setExpNominal] = useState('');

  const nextAutoOrderCode = useMemo(() => {
    const nextNum = orders.length + 1;
    return `ORD-${String(nextNum).padStart(4, '0')}`;
  }, [orders.length]);

  const resetOrderForm = () => {
    setEditingOrderId(null);
    setOrderItems([makeEmptyItem()]);
    setNamaPembeli('');
    setAsalNegara('Indonesia');
    setNoWa('');
    setAlamat('');
    setNoteCustom('');
    setPakaiOngkir(false);
    setOngkir(0);
    setPaymentMethod('Transfer BCA');
    setPotongan(0);
    setOngkosBantu(0);
    setUangMasuk(0);
    setStatusPelunasan('DP');
    setStatusPengerjaan('Belum Dikerjakan');
    setTanggalPemesanan(todayStr());
    setTanggalSelesai('');
  };

  const resetExpForm = () => {
    setEditingExpId(null);
    setExpTipe('BAHAN_BAKU');
    setExpNama('');
    setExpWarna('');
    setExpQty(1);
    setExpNominal('');
  };

  const updateItemAt = (index, patch) => {
    setOrderItems((prev) =>
      prev.map((it, idx) => (idx === index ? { ...it, ...patch } : it))
    );
  };

  const handleSelectProductAt = (index, code) => {
    const found = products.find((p) => p.kode_produk === code);
    if (!found) {
      updateItemAt(index, { kode_produk: code });
      return;
    }
    const hpp =
      Number(found.biaya_kemasan) +
      Number(found.biaya_benang) +
      Number(found.biaya_hardware) +
      Number(found.biaya_aksesoris) +
      Number(found.biaya_ring) +
      Number(found.biaya_lain);

    updateItemAt(index, {
      is_custom: false,
      kode_produk: found.kode_produk,
      nama_produk: found.nama_produk,
      hpp_satuan: hpp,
      harga_satuan: Number(found.harga_jual || 0),
    });
  };

  const handleStartEditOrder = (o) => {
    const meta = parseOrderMeta(o);
    setEditingOrderId(o.id);
    setOrderItems(
      meta.items.map((it) => ({
        is_custom: !!it.is_custom || it.kode_produk === 'CUSTOM',
        kode_produk: it.kode_produk || '',
        nama_produk: it.nama_produk || '',
        hpp_satuan: Number(it.hpp_satuan || 0),
        harga_satuan: Number(it.harga_satuan || 0),
        jumlah: Math.max(1, Number(it.jumlah || 1)),
        warna: it.warna || '',
        catatan: it.catatan || '',
      }))
    );
    setNamaPembeli(o.nama_pembeli || '');
    setAsalNegara(o.asal_negara || 'Indonesia');
    setNoWa(o.no_wa || '');
    setAlamat(o.alamat || '');
    setNoteCustom(meta.note || '');
    setOngkir(meta.ongkir || 0);
    setPakaiOngkir((meta.ongkir || 0) > 0);
    setPaymentMethod(o.payment_method || 'Transfer BCA');
    setPotongan(Number(o.potongan || 0));
    setOngkosBantu(Number(o.ongkos_jasa_bantu || 0));
    setUangMasuk(Number(o.uang_masuk || 0));
    setStatusPelunasan(o.status_pelunasan || 'DP');
    setStatusPengerjaan(o.status_pengerjaan || 'Belum Dikerjakan');
    setTanggalPemesanan(o.tanggal_pemesanan || todayStr());
    setTanggalSelesai(o.tanggal_selesai || '');
    setSubTab('order');
    setShowOrderForm(true);
    setSelectedOrderDetail(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const formSubtotal = useMemo(
    () =>
      orderItems.reduce(
        (sum, it) => sum + Number(it.harga_satuan || 0) * Math.max(1, Number(it.jumlah || 1)),
        0
      ),
    [orderItems]
  );

  const formOmzet = formSubtotal - Number(potongan || 0);

  const handleSaveOrder = async (e) => {
    e.preventDefault();
    const validItems = orderItems.filter((it) => (it.nama_produk || '').trim() !== '');
    if (validItems.length === 0) {
      alert('Minimal isi 1 produk pada pesanan!');
      return;
    }

    setSavingOrder(true);
    try {
      const finalTanggalSelesai =
        statusPengerjaan === 'Selesai' ? tanggalSelesai || todayStr() : tanggalSelesai || null;

      const totalQty = validItems.reduce((s, it) => s + Math.max(1, Number(it.jumlah || 1)), 0);
      const totalHpp = validItems.reduce(
        (s, it) => s + Number(it.hpp_satuan || 0) * Math.max(1, Number(it.jumlah || 1)),
        0
      );
      const totalHarga = validItems.reduce(
        (s, it) => s + Number(it.harga_satuan || 0) * Math.max(1, Number(it.jumlah || 1)),
        0
      );

      const firstItem = validItems[0];
      const summaryProductName =
        validItems.length === 1
          ? firstItem.nama_produk.trim()
          : validItems.map((it) => `${it.jumlah}x ${it.nama_produk.trim()}`).join(' + ');

      const summaryWarna = validItems
        .map((it) => (it.warna || '').trim())
        .filter(Boolean)
        .join(' | ');

      const ongkirValue = pakaiOngkir ? Math.max(0, Number(ongkir || 0)) : 0;
      const encodedNote = encodeOrderPayloadMeta(validItems, noteCustom, ongkirValue);

      const payload = {
        nama_pembeli: namaPembeli,
        asal_negara: asalNegara,
        no_wa: noWa,
        alamat,
        kode_produk: validItems.length > 1 ? 'MULTI' : firstItem.is_custom ? 'CUSTOM' : firstItem.kode_produk,
        nama_produk: summaryProductName,
        is_custom: validItems.some((it) => it.is_custom),
        hpp_satuan: totalQty > 0 ? totalHpp / totalQty : 0,
        harga_satuan: totalQty > 0 ? totalHarga / totalQty : 0,
        jumlah: totalQty,
        warna: summaryWarna,
        note_custom: encodedNote,
        payment_method: paymentMethod,
        potongan: Number(potongan || 0),
        ongkos_jasa_bantu: Number(ongkosBantu || 0),
        uang_masuk: Number(uangMasuk || 0),
        status_pelunasan: statusPelunasan,
        status_pengerjaan: statusPengerjaan,
        tanggal_pemesanan: tanggalPemesanan || todayStr(),
        tanggal_selesai: finalTanggalSelesai,
      };

      if (editingOrderId) {
        await sbFetch(`orders?id=eq.${editingOrderId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        await sbFetch('orders', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setShowOrderForm(false);
      resetOrderForm();
      onRefresh();
    } catch (err) {
      alert('Gagal menyimpan orderan:\n' + (err.message || err));
    } finally {
      setSavingOrder(false);
    }
  };

  const handleQuickStatus = async (id, nextStatus) => {
    try {
      const newTanggalSelesai = nextStatus === 'Selesai' ? todayStr() : null;
      await sbFetch(`orders?id=eq.${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status_pengerjaan: nextStatus,
          tanggal_selesai: newTanggalSelesai,
        }),
      });
      setSelectedOrderDetail((prev) =>
        prev && prev.id === id
          ? { ...prev, status_pengerjaan: nextStatus, tanggal_selesai: newTanggalSelesai }
          : prev
      );
      onRefresh();
    } catch (err) {
      alert('Gagal mengubah status pengerjaan:\n' + (err.message || err));
    }
  };

  const handleDeleteOrder = async (id, nama) => {
    if (!window.confirm(`Yakin ingin menghapus orderan "${nama}"?`)) return;
    try {
      await sbFetch(`orders?id=eq.${id}`, { method: 'DELETE' });
      if (selectedOrderDetail && selectedOrderDetail.id === id) setSelectedOrderDetail(null);
      onRefresh();
    } catch (err) {
      alert('Gagal menghapus orderan:\n' + (err.message || err));
    }
  };

  const handleStartEditExpense = (ex) => {
    setEditingExpId(ex.id);
    setExpTipe(ex.tipe || 'BAHAN_BAKU');
    setExpNama(ex.nama_item || '');
    setExpWarna(ex.detail_warna_kode || '');
    setExpQty(Number(ex.jumlah_satuan || 1));
    setExpNominal(String(ex.nominal || ''));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveExpense = async (e) => {
    e.preventDefault();
    setSavingExp(true);
    try {
      const payload = {
        tipe: expTipe,
        nama_item: expNama,
        detail_warna_kode: expWarna,
        jumlah_satuan: Number(expQty || 1),
        nominal: Number(expNominal || 0),
      };

      if (editingExpId) {
        await sbFetch(`expenses?id=eq.${editingExpId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        await sbFetch('expenses', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      resetExpForm();
      onRefresh();
    } catch (err) {
      alert('Gagal menyimpan pengeluaran:\n' + (err.message || err));
    } finally {
      setSavingExp(false);
    }
  };

  const handleDeleteExpense = async (id, nama) => {
    if (!window.confirm(`Yakin ingin menghapus pengeluaran "${nama}"?`)) return;
    try {
      await sbFetch(`expenses?id=eq.${id}`, { method: 'DELETE' });
      onRefresh();
    } catch (err) {
      alert('Gagal menghapus pengeluaran:\n' + (err.message || err));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2 bg-stone-200/70 p-1 rounded-xl text-xs md:text-sm font-semibold print:hidden">
        <button
          onClick={() => setSubTab('order')}
          className={`flex-1 py-2.5 rounded-lg ${
            subTab === 'order' ? 'bg-white text-rose-600 shadow-sm' : 'text-stone-600'
          }`}
        >
          Catatan Penjualan ({orders.length})
        </button>
        <button
          onClick={() => setSubTab('expense')}
          className={`flex-1 py-2.5 rounded-lg ${
            subTab === 'expense' ? 'bg-white text-rose-600 shadow-sm' : 'text-stone-600'
          }`}
        >
          Pengeluaran & Benang ({expenses.length})
        </button>
      </div>

      {subTab === 'order' ? (
        <div className="space-y-3.5 print:hidden">
          <button
            onClick={() => {
              if (showOrderForm) {
                setShowOrderForm(false);
                resetOrderForm();
              } else {
                resetOrderForm();
                setShowOrderForm(true);
              }
            }}
            className="w-full bg-rose-500 text-white text-xs md:text-sm font-bold py-3 rounded-xl shadow-sm"
          >
            {showOrderForm ? 'Tutup Form Orderan' : '+ Catat Orderan Baru'}
          </button>

          {showOrderForm && (
            <form
              onSubmit={handleSaveOrder}
              className="bg-white p-5 rounded-2xl border border-rose-200 space-y-4 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 bg-stone-50 p-3 rounded-xl">
                <div>
                  <span className="font-bold text-stone-800">
                    {editingOrderId ? 'Edit Orderan' : 'Orderan Baru'}
                  </span>
                  <span className="ml-2 text-[11px] font-mono bg-rose-100 text-rose-700 px-2.5 py-0.5 rounded-full">
                    Kode Pesanan: {editingOrderId ? orderCodeMap[editingOrderId] || nextAutoOrderCode : nextAutoOrderCode}
                  </span>
                </div>
                <span className="text-[11px] text-stone-500">
                  Diurutkan otomatis dari pesanan terlama
                </span>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-stone-700">
                    Daftar Produk Pesanan ({orderItems.length})
                  </label>
                  <button
                    type="button"
                    onClick={() => setOrderItems((prev) => [...prev, makeEmptyItem()])}
                    className="bg-rose-50 text-rose-600 border border-rose-200 font-semibold px-3 py-1.5 rounded-xl hover:bg-rose-100"
                  >
                    + Tambah Produk
                  </button>
                </div>

                {orderItems.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-xl border border-stone-200 bg-stone-50/60 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-stone-700">Produk #{idx + 1}</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            updateItemAt(idx, {
                              is_custom: false,
                              kode_produk: '',
                              nama_produk: '',
                              hpp_satuan: 0,
                              harga_satuan: 0,
                            })
                          }
                          className={`px-2.5 py-1 rounded-lg ${
                            !item.is_custom ? 'bg-rose-500 text-white' : 'bg-white border'
                          }`}
                        >
                          Katalog
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateItemAt(idx, {
                              is_custom: true,
                              kode_produk: 'CUSTOM',
                              nama_produk: '',
                              hpp_satuan: 0,
                            })
                          }
                          className={`px-2.5 py-1 rounded-lg ${
                            item.is_custom ? 'bg-rose-500 text-white' : 'bg-white border'
                          }`}
                        >
                          Custom
                        </button>
                        {orderItems.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setOrderItems((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="px-2 py-1 rounded-lg bg-rose-50 text-rose-600 border border-rose-200"
                          >
                            Hapus
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                      {!item.is_custom ? (
                        <div>
                          <label className="text-stone-500">Pilih Produk Katalog *</label>
                          <select
                            required
                            value={item.kode_produk}
                            onChange={(e) => handleSelectProductAt(idx, e.target.value)}
                            className="w-full border rounded-xl p-2 mt-0.5 bg-white"
                          >
                            <option value="">-- Pilih Kode Produk --</option>
                            {products.map((p) => (
                              <option key={p.id} value={p.kode_produk}>
                                {p.kode_produk} — {p.nama_produk}
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : (
                        <div>
                          <label className="text-stone-500">Nama Produk Custom *</label>
                          <input
                            required
                            value={item.nama_produk}
                            onChange={(e) => updateItemAt(idx, { nama_produk: e.target.value })}
                            placeholder="Contoh: Tas Custom Bunga"
                            className="w-full border rounded-xl p-2 mt-0.5 bg-white"
                          />
                        </div>
                      )}

                      <div>
                        <label className="text-stone-500">Warna / Motif</label>
                        <input
                          value={item.warna}
                          onChange={(e) => updateItemAt(idx, { warna: e.target.value })}
                          placeholder="Contoh: Blush Pink"
                          className="w-full border rounded-xl p-2 mt-0.5 bg-white"
                        />
                      </div>

                      <div>
                        <label className="text-stone-500">Catatan Item (Opsional)</label>
                        <input
                          value={item.catatan}
                          onChange={(e) => updateItemAt(idx, { catatan: e.target.value })}
                          placeholder="Request tali / ukuran..."
                          className="w-full border rounded-xl p-2 mt-0.5 bg-white"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2.5">
                      <div>
                        <label className="text-stone-500">Jumlah</label>
                        <input
                          type="number"
                          min="1"
                          value={item.jumlah}
                          onChange={(e) =>
                            updateItemAt(idx, { jumlah: Math.max(1, Number(e.target.value || 1)) })
                          }
                          className="w-full border rounded-xl p-2 mt-0.5 bg-white"
                        />
                      </div>
                      <div>
                        <label className="text-stone-500">HPP Satuan</label>
                        <input
                          type="number"
                          value={item.hpp_satuan}
                          onChange={(e) => updateItemAt(idx, { hpp_satuan: e.target.value })}
                          className="w-full border rounded-xl p-2 mt-0.5 bg-white"
                        />
                      </div>
                      <div>
                        <label className="text-stone-500">Harga Jual Satuan</label>
                        <input
                          type="number"
                          value={item.harga_satuan}
                          onChange={(e) => updateItemAt(idx, { harga_satuan: e.target.value })}
                          className="w-full border rounded-xl p-2 mt-0.5 bg-white"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                <div>
                  <label className="text-stone-500">Nama Pembeli *</label>
                  <input
                    required
                    value={namaPembeli}
                    onChange={(e) => setNamaPembeli(e.target.value)}
                    className="w-full border rounded-xl p-2 mt-0.5"
                  />
                </div>
                <div>
                  <label className="text-stone-500">Asal Negara</label>
                  <input
                    value={asalNegara}
                    onChange={(e) => setAsalNegara(e.target.value)}
                    className="w-full border rounded-xl p-2 mt-0.5"
                  />
                </div>
                <div>
                  <label className="text-stone-500">No. WhatsApp</label>
                  <input
                    value={noWa}
                    onChange={(e) => setNoWa(e.target.value)}
                    className="w-full border rounded-xl p-2 mt-0.5"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="text-stone-500">Alamat Pengiriman</label>
                  <input
                    value={alamat}
                    onChange={(e) => setAlamat(e.target.value)}
                    className="w-full border rounded-xl p-2 mt-0.5"
                  />
                </div>
                <div>
                  <label className="text-stone-500">Catatan Pesanan Umum</label>
                  <input
                    value={noteCustom}
                    onChange={(e) => setNoteCustom(e.target.value)}
                    className="w-full border rounded-xl p-2 mt-0.5"
                  />
                </div>
              </div>

              <div className="bg-sky-50/70 border border-sky-200 rounded-xl p-3 space-y-2">
                <label className="flex items-center gap-2 font-semibold text-sky-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pakaiOngkir}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setPakaiOngkir(checked);
                      if (!checked) setOngkir(0);
                    }}
                  />
                  <span>Pakai Ongkir (Opsi catatan di struk, tidak mengubah omzet)</span>
                </label>
                {pakaiOngkir && (
                  <div className="max-w-xs">
                    <label className="text-sky-800">Nominal Ongkir (Rp)</label>
                    <input
                      type="number"
                      min="0"
                      value={ongkir}
                      onChange={(e) => setOngkir(e.target.value)}
                      placeholder="Contoh: 15000"
                      className="w-full border border-sky-300 bg-white rounded-xl p-2 mt-0.5"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div>
                  <label className="text-stone-500">Potongan / Diskon</label>
                  <input
                    type="number"
                    value={potongan}
                    onChange={(e) => setPotongan(e.target.value)}
                    className="w-full border rounded-xl p-2 mt-0.5"
                  />
                </div>
                <div>
                  <label className="text-stone-500">Ongkos Jasa Bantu</label>
                  <input
                    type="number"
                    value={ongkosBantu}
                    onChange={(e) => setOngkosBantu(e.target.value)}
                    className="w-full border rounded-xl p-2 mt-0.5"
                  />
                </div>
                <div>
                  <label className="text-stone-500">Uang Masuk / DP</label>
                  <input
                    type="number"
                    value={uangMasuk}
                    onChange={(e) => setUangMasuk(e.target.value)}
                    className="w-full border rounded-xl p-2 mt-0.5"
                  />
                </div>
                <div>
                  <label className="text-stone-500">Status Bayar</label>
                  <select
                    value={statusPelunasan}
                    onChange={(e) => setStatusPelunasan(e.target.value)}
                    className="w-full border rounded-xl p-2 mt-0.5"
                  >
                    <option value="DP">DP</option>
                    <option value="Lunas">Lunas</option>
                  </select>
                </div>
                <div>
                  <label className="text-stone-500">Metode Pembayaran</label>
                  <input
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full border rounded-xl p-2 mt-0.5"
                  />
                </div>
                <div>
                  <label className="text-stone-500">Tanggal Pemesanan</label>
                  <input
                    type="date"
                    value={tanggalPemesanan}
                    onChange={(e) => setTanggalPemesanan(e.target.value)}
                    className="w-full border rounded-xl p-2 mt-0.5"
                  />
                </div>
                <div>
                  <label className="text-stone-500">Tanggal Selesai</label>
                  <input
                    type="date"
                    value={tanggalSelesai}
                    onChange={(e) => setTanggalSelesai(e.target.value)}
                    className="w-full border rounded-xl p-2 mt-0.5"
                  />
                </div>
                <div>
                  <label className="text-stone-600 font-semibold">Status Pengerjaan</label>
                  <select
                    value={statusPengerjaan}
                    onChange={(e) => setStatusPengerjaan(e.target.value)}
                    className="w-full border border-rose-200 bg-rose-50/40 rounded-xl p-2 mt-0.5 font-medium"
                  >
                    <option value="Belum Dikerjakan">1. Belum Dikerjakan</option>
                    <option value="Proses Pengerjaan">2. Sedang Dikerjakan</option>
                    <option value="Selesai">3. Sudah Selesai</option>
                  </select>
                </div>
              </div>

              <div className="bg-stone-900 text-white px-4 py-3 rounded-xl flex flex-wrap justify-between items-center gap-2">
                <span>
                  Subtotal Produk: <b>{rp(formSubtotal)}</b> • Omzet (setelah diskon):{' '}
                  <b className="text-rose-300">{rp(formOmzet)}</b>
                </span>
                {pakaiOngkir && Number(ongkir || 0) > 0 && (
                  <span className="text-sky-300">
                    Catatan Ongkir (non-omzet): <b>{rp(ongkir)}</b>
                  </span>
                )}
              </div>

              <div className="flex gap-2 pt-1">
                {editingOrderId && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowOrderForm(false);
                      resetOrderForm();
                    }}
                    className="flex-1 bg-stone-200 text-stone-700 font-bold py-2.5 rounded-xl"
                  >
                    Batal
                  </button>
                )}
                <button
                  type="submit"
                  disabled={savingOrder}
                  className="flex-1 bg-rose-500 text-white font-bold py-2.5 rounded-xl disabled:opacity-50"
                >
                  {savingOrder
                    ? 'Menyimpan...'
                    : editingOrderId
                    ? 'Update Orderan'
                    : 'Simpan Orderan'}
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {orders.map((o) => {
              const { tagihan, meta } = computeOrderTotals(o);
              const ringkasanProduk = meta.isStructured
                ? meta.items.map((it) => `${it.jumlah}x ${it.nama_produk}`).join(', ')
                : `${o.jumlah}x ${o.nama_produk}`;

              return (
                <div
                  key={o.id}
                  onClick={() => setSelectedOrderDetail(o)}
                  className="bg-white p-4 rounded-2xl border border-stone-100 text-xs cursor-pointer hover:border-rose-200 transition shadow-sm"
                >
                  <div className="flex justify-between items-start gap-2">
                    <div>
                      <span className="text-[10px] font-mono font-bold bg-rose-50 text-rose-700 px-2 py-0.5 rounded">
                        {orderCodeMap[o.id] || o.kode_produk || 'CUSTOM'}
                      </span>
                      <p className="font-bold text-sm text-stone-800 mt-1">
                        {o.nama_pembeli} — {ringkasanProduk}
                      </p>
                      <p className="text-stone-500 mt-0.5">
                        {o.tanggal_pemesanan || '-'} • {o.payment_method} • {o.status_pelunasan} •{' '}
                        <span
                          className={`font-semibold ${
                            o.status_pengerjaan === 'Selesai'
                              ? 'text-emerald-600'
                              : o.status_pengerjaan === 'Proses Pengerjaan'
                              ? 'text-amber-600'
                              : 'text-rose-600'
                          }`}
                        >
                          {o.status_pengerjaan}
                        </span>
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-sm text-rose-600">{rp(tagihan)}</p>
                      <p className="text-stone-400">Masuk: {rp(o.uang_masuk)}</p>
                      {meta.ongkir > 0 && (
                        <p className="text-[10px] text-sky-700">Ongkir: {rp(meta.ongkir)}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex justify-end gap-1.5 mt-3 pt-2.5 border-t border-stone-100">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedOrderDetail(o);
                      }}
                      className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-lg font-medium"
                    >
                      👁️ Detail & Struk
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleStartEditOrder(o);
                      }}
                      className="text-[11px] text-stone-700 bg-stone-100 border border-stone-200 px-3 py-1 rounded-lg font-medium"
                    >
                      ✏️ Edit
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteOrder(o.id, `${o.nama_pembeli} (${ringkasanProduk})`);
                      }}
                      className="text-[11px] text-rose-600 bg-rose-50 border border-rose-200 px-3 py-1 rounded-lg font-medium"
                    >
                      🗑️ Hapus
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-4 print:hidden">
          <form
            onSubmit={handleSaveExpense}
            className="bg-white p-5 rounded-2xl border border-stone-200 space-y-3 text-xs"
          >
            <h3 className="font-bold text-sm text-stone-700">
              {editingExpId ? 'Edit Pengeluaran' : 'Catat Pengeluaran / Beli Benang'}
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5">
              <select
                value={expTipe}
                onChange={(e) => setExpTipe(e.target.value)}
                className="border rounded-xl p-2"
              >
                <option value="BAHAN_BAKU">Bahan Baku / Benang</option>
                <option value="KEMASAN">Kemasan</option>
                <option value="OPERASIONAL">Operasional / Lainnya</option>
              </select>
              <input
                required
                placeholder="Nama Item"
                value={expNama}
                onChange={(e) => setExpNama(e.target.value)}
                className="border rounded-xl p-2"
              />
              <input
                placeholder="Warna / Kode"
                value={expWarna}
                onChange={(e) => setExpWarna(e.target.value)}
                className="border rounded-xl p-2"
              />
              <input
                type="number"
                min="1"
                placeholder="Jumlah"
                value={expQty}
                onChange={(e) => setExpQty(e.target.value)}
                className="border rounded-xl p-2"
              />
              <input
                type="number"
                required
                placeholder="Total Nominal (Rp)"
                value={expNominal}
                onChange={(e) => setExpNominal(e.target.value)}
                className="border rounded-xl p-2 col-span-2 md:col-span-1"
              />
            </div>
            <div className="flex gap-2">
              {editingExpId && (
                <button
                  type="button"
                  onClick={resetExpForm}
                  className="flex-1 bg-stone-200 text-stone-700 font-bold py-2.5 rounded-xl"
                >
                  Batal
                </button>
              )}
              <button
                type="submit"
                disabled={savingExp}
                className="flex-1 bg-stone-800 text-white font-bold py-2.5 rounded-xl disabled:opacity-50"
              >
                {savingExp
                  ? 'Menyimpan...'
                  : editingExpId
                  ? 'Update Pengeluaran'
                  : 'Simpan Pengeluaran'}
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {expenses.map((ex) => (
              <div
                key={ex.id}
                className="bg-white p-4 rounded-2xl border border-stone-100 text-xs flex justify-between items-center gap-2 shadow-sm"
              >
                <div>
                  <p className="font-bold text-sm">{ex.nama_item}</p>
                  <p className="text-stone-500">
                    {ex.tipe} {ex.detail_warna_kode ? `• ${ex.detail_warna_kode}` : ''} ({ex.jumlah_satuan}x)
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1.5">
                  <p className="font-bold text-sm text-rose-600">{rp(ex.nominal)}</p>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => handleStartEditExpense(ex)}
                      className="text-[10px] text-stone-700 bg-stone-100 border border-stone-200 px-2.5 py-0.5 rounded-lg font-medium"
                    >
                      ✏️ Edit
                    </button>
                    <button
                      onClick={() => handleDeleteExpense(ex.id, ex.nama_item)}
                      className="text-[10px] text-rose-600 bg-rose-50 border border-rose-200 px-2.5 py-0.5 rounded-lg font-medium"
                    >
                      🗑️ Hapus
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modal Detail Transaksi & Cetak Struk */}
      {selectedOrderDetail && (() => {
        const { tagihan: total, ongkir: ongkirStruk, meta } = computeOrderTotals(selectedOrderDetail);
        const diskon = Number(selectedOrderDetail.potongan || 0);
        const masuk = Number(selectedOrderDetail.uang_masuk || 0);
        const sisa = Math.max(0, total - masuk);
        const isPaidInFull =
          selectedOrderDetail.status_pelunasan === 'Lunas' || (total > 0 && sisa <= 0);
        const noPesanan = `#${String(selectedOrderDetail.id).padStart(4, '0')}`;
        const kodePesanan = orderCodeMap[selectedOrderDetail.id] || selectedOrderDetail.kode_produk || 'CUSTOM';

        return (
          <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-3 overflow-y-auto print:static print:bg-white print:p-0">
            <div className="struk-print-sheet w-full max-w-[350px] space-y-2.5 print:max-w-[74mm]">
              <div className="receipt-check-card p-3.5 space-y-0">
                <div className="text-center pb-2">
                  <h2 className="receipt-check-title text-[46px] font-bold uppercase leading-[0.95]">
                    RECEIPT
                  </h2>
                  <p className="text-[10px] font-bold tracking-[0.2em] uppercase mt-1">
                    ZORAA.STAR CROCHET STUDIO
                  </p>
                </div>

                <div className="receipt-check-boxes">
                  <div className="receipt-check-box">
                    <span className="receipt-check-label-blue block text-[8px] font-bold uppercase">
                      NO. PESANAN
                    </span>
                    <span className="receipt-check-value-red text-[14px] font-bold block leading-tight mt-0.5">
                      {noPesanan}
                    </span>
                  </div>
                  <div className="receipt-check-box">
                    <span className="receipt-check-label-blue block text-[8px] font-bold uppercase">
                      TGL MASUK
                    </span>
                    <span className="receipt-check-value-red text-[13px] font-bold block leading-tight mt-0.5">
                      {selectedOrderDetail.tanggal_pemesanan || '-'}
                    </span>
                  </div>
                  <div className="receipt-check-box">
                    <span className="receipt-check-label-blue block text-[8px] font-bold uppercase">
                      KODE PESANAN
                    </span>
                    <span className="receipt-check-value-red text-[12px] font-bold block truncate leading-tight mt-0.5">
                      {kodePesanan}
                    </span>
                  </div>
                </div>

                <div className="receipt-check-subbar">RINCIAN PESANAN</div>

                <div className="receipt-check-ledger receipt-ledger-red p-3 min-h-[255px] flex flex-col justify-between space-y-3">
                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between items-baseline text-[11px]">
                      <span className="font-medium">Nama</span>
                      <span className="font-bold">{selectedOrderDetail.nama_pembeli}</span>
                    </div>

                    {selectedOrderDetail.asal_negara && (
                      <div className="flex justify-between text-[11px]">
                        <span className="font-medium">Negara</span>
                        <span className="font-bold">{selectedOrderDetail.asal_negara}</span>
                      </div>
                    )}

                    {selectedOrderDetail.no_wa && (
                      <div className="flex justify-between text-[11px]">
                        <span className="font-medium">No. WA</span>
                        <span className="font-bold">{selectedOrderDetail.no_wa}</span>
                      </div>
                    )}

                    {selectedOrderDetail.alamat && (
                      <div className="flex justify-between gap-2 text-[11px]">
                        <span className="font-medium shrink-0">Alamat</span>
                        <span className="text-right font-bold">
                          {selectedOrderDetail.alamat}
                        </span>
                      </div>
                    )}

                    <div className="pt-1 border-t border-[#c95b6c]/35 space-y-1.5">
                      {meta.items.map((it, idx) => {
                        const lineSub = Number(it.harga_satuan || 0) * Number(it.jumlah || 1);
                        return (
                          <div key={idx} className="space-y-0.5">
                            <div className="flex justify-between items-baseline">
                              <span className="receipt-product-red text-[20px] font-bold leading-[1.15]">
                                {it.jumlah}x {it.nama_produk}
                              </span>
                              <span className="font-bold text-[11px]">{rp(lineSub)}</span>
                            </div>
                            {it.warna && (
                              <div className="flex justify-between text-[11px]">
                                <span className="font-medium">Warna</span>
                                <span className="font-bold">{it.warna}</span>
                              </div>
                            )}
                            {it.catatan && (
                              <div className="flex justify-between gap-2 text-[10.5px]">
                                <span className="font-medium shrink-0">Note Item</span>
                                <span className="text-right font-bold">{it.catatan}</span>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {meta.note && (
                      <div className="flex justify-between gap-2 text-[11px]">
                        <span className="font-medium shrink-0">Catatan</span>
                        <span className="text-right font-bold">{meta.note}</span>
                      </div>
                    )}

                    {ongkirStruk > 0 && (
                      <div className="flex justify-between text-[11px]">
                        <span className="font-medium">Ongkir (Catatan)</span>
                        <span className="font-bold">{rp(ongkirStruk)}</span>
                      </div>
                    )}

                    <div className="flex justify-between text-[11px]">
                      <span className="font-medium">Pembayaran</span>
                      <span className="font-bold">{selectedOrderDetail.payment_method}</span>
                    </div>

                    <div className="flex justify-between text-[11px]">
                      <span className="font-medium">Status Bayar</span>
                      <span className="font-bold">{isPaidInFull ? 'Lunas' : 'DP'}</span>
                    </div>

                    {diskon > 0 && (
                      <div className="flex justify-between text-[11px]">
                        <span className="font-medium">Diskon</span>
                        <span className="font-bold">- {rp(diskon)}</span>
                      </div>
                    )}

                    <div className="flex justify-between text-[11px]">
                      <span className="font-medium">Dibayar</span>
                      <span className="font-bold">{rp(masuk)}</span>
                    </div>

                    <div className="flex justify-between text-[11px]">
                      <span className="font-medium">Sisa Tagihan</span>
                      <span className="font-bold">{rp(sisa)}</span>
                    </div>
                  </div>

                  <div className="flex items-end justify-between gap-2 pt-2">
                    {isPaidInFull ? (
                      <div className="receipt-blue-stamp shrink-0">
                        <div className="text-center leading-tight">
                          <span className="block text-[7px] font-bold tracking-[0.14em] uppercase">
                            ZORAA.STAR
                          </span>
                          <span className="block text-[13px] font-bold tracking-wider uppercase border-y border-[#184f9c]/60 my-0.5 px-1">
                            PAID
                          </span>
                          <span className="block text-[6.5px] font-bold uppercase">
                            {selectedOrderDetail.status_pengerjaan === 'Selesai' ? 'DONE' : 'ORDER'}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div />
                    )}

                    <div className="text-right space-y-1 text-[11px]">
                      <p className="font-medium">
                        Selesai: <b>{selectedOrderDetail.tanggal_selesai || '-'}</b>
                      </p>
                      <p className="text-[13px] font-bold border-t border-[#c95b6c]/60 pt-1">
                        TOTAL: {rp(total)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="receipt-blue-footer pt-2.5 mt-2 text-center">
                  <p className="text-[9.5px] font-bold tracking-[0.08em] uppercase leading-snug">
                    TERIMAKASIH TELAH MENDUKUNG KARYA RAJUT ZORAA.STAR
                  </p>
                </div>
              </div>

              <div className="bg-white rounded-2xl p-3 shadow-xl space-y-2 text-xs print:hidden">
                <div>
                  <p className="text-[10px] font-semibold text-stone-500 mb-1">
                    Ubah Status Pengerjaan:
                  </p>
                  <div className="grid grid-cols-3 gap-1 text-[10px]">
                    {[
                      { val: 'Belum Dikerjakan', label: 'Belum' },
                      { val: 'Proses Pengerjaan', label: 'Dikerjakan' },
                      { val: 'Selesai', label: 'Selesai' },
                    ].map((st) => (
                      <button
                        key={st.val}
                        type="button"
                        onClick={() => handleQuickStatus(selectedOrderDetail.id, st.val)}
                        className={`py-1.5 rounded-lg font-semibold border transition ${
                          selectedOrderDetail.status_pengerjaan === st.val
                            ? 'bg-rose-500 text-white border-rose-500'
                            : 'bg-stone-50 text-stone-600 border-stone-200 hover:bg-stone-100'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="flex-1 bg-rose-500 text-white font-bold py-2 rounded-xl"
                  >
                    🖨️ Cetak
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStartEditOrder(selectedOrderDetail)}
                    className="bg-stone-100 text-stone-700 font-bold px-3 py-2 rounded-xl"
                  >
                    ✏️
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedOrderDetail(null)}
                    className="bg-stone-800 text-white font-bold px-3 py-2 rounded-xl"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

function LaporanTab({ orders, expenses, summary, settings, onUpdateSettings }) {
  const [newGaji, setNewGaji] = useState(settings.gaji_diri_persen);
  const [modePeriode, setModePeriode] = useState('ALL');
  const [selectedBulan, setSelectedBulan] = useState(todayStr().slice(0, 7));
  const [selectedTahun, setSelectedTahun] = useState(todayStr().slice(0, 4));

  const availableMonths = useMemo(() => {
    const set = new Set([todayStr().slice(0, 7)]);
    orders.forEach((o) => {
      if (o.tanggal_pemesanan) set.add(String(o.tanggal_pemesanan).slice(0, 7));
    });
    expenses.forEach((e) => {
      if (e.tanggal) set.add(String(e.tanggal).slice(0, 7));
    });
    return Array.from(set).sort().reverse();
  }, [orders, expenses]);

  const availableYears = useMemo(() => {
    const set = new Set([todayStr().slice(0, 4)]);
    orders.forEach((o) => {
      if (o.tanggal_pemesanan) set.add(String(o.tanggal_pemesanan).slice(0, 4));
    });
    expenses.forEach((e) => {
      if (e.tanggal) set.add(String(e.tanggal).slice(0, 4));
    });
    return Array.from(set).sort().reverse();
  }, [orders, expenses]);

  const filteredSummary = useMemo(() => {
    if (modePeriode === 'ALL') return summary;

    const matchDate = (d) => {
      if (!d) return false;
      const s = String(d);
      return modePeriode === 'BULAN' ? s.startsWith(selectedBulan) : s.startsWith(selectedTahun);
    };

    const filteredOrders = orders.filter((o) => matchDate(o.tanggal_pemesanan));
    const filteredExpenses = expenses.filter((e) => matchDate(e.tanggal));

    let omzet = 0, uangMasuk = 0, gajiDiri = 0, danaBrand = 0, totalHpp = 0;
    const gPersen = settings.gaji_diri_persen / 100;
    const bPersen = settings.brand_persen / 100;

    filteredOrders.forEach((o) => {
      const { tagihan, hppTotal } = computeOrderTotals(o);
      const masuk = Number(o.uang_masuk || 0);
      const ongkosBantu = Number(o.ongkos_jasa_bantu || 0);

      omzet += tagihan;
      uangMasuk += masuk;
      totalHpp += hppTotal;

      const marginMasuk = masuk - hppTotal - ongkosBantu;
      if (marginMasuk > 0) {
        gajiDiri += marginMasuk * gPersen;
        danaBrand += marginMasuk * bPersen;
      }
    });

    const totalPengeluaran = filteredExpenses.reduce((acc, e) => acc + Number(e.nominal || 0), 0);
    return { omzet, uangMasuk, gajiDiri, danaBrand, totalHpp, totalPengeluaran };
  }, [modePeriode, selectedBulan, selectedTahun, orders, expenses, settings, summary]);

  const buildRekap = (sliceLen) => {
    const map = {};
    const bPersen = settings.brand_persen / 100;

    orders.forEach((o) => {
      const key = (o.tanggal_pemesanan || 'Tanpa Tanggal').slice(0, sliceLen);
      if (!map[key]) map[key] = { uangMasuk: 0, hpp: 0, danaBrand: 0, pengeluaran: 0 };
      const { hppTotal } = computeOrderTotals(o);
      const masuk = Number(o.uang_masuk || 0);
      const ongkosBantu = Number(o.ongkos_jasa_bantu || 0);
      const marginMasuk = masuk - hppTotal - ongkosBantu;

      map[key].uangMasuk += masuk;
      map[key].hpp += hppTotal;
      if (marginMasuk > 0) map[key].danaBrand += marginMasuk * bPersen;
    });

    expenses.forEach((e) => {
      const key = (e.tanggal || 'Tanpa Tanggal').slice(0, sliceLen);
      if (!map[key]) map[key] = { uangMasuk: 0, hpp: 0, danaBrand: 0, pengeluaran: 0 };
      map[key].pengeluaran += Number(e.nominal || 0);
    });

    return Object.entries(map)
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([periode, d]) => {
        const sisaGaji = d.uangMasuk - d.hpp - d.danaBrand;
        const sisaKas = d.hpp + d.danaBrand - d.pengeluaran;
        return { periode, ...d, sisaGaji, sisaKas };
      });
  };

  const rekapBulanan = useMemo(() => buildRekap(7), [orders, expenses, settings]);
  const rekapTahunan = useMemo(() => buildRekap(4), [orders, expenses, settings]);

  const exportBulananExcel = () => {
    const headers = [
      'Bulan',
      'Uang Masuk',
      'Total HPP',
      'Dana Brand',
      'Pengeluaran',
      'Sisa Gaji Diri',
      'Sisa Kas Brand',
    ];
    const rows = rekapBulanan.map((r) => [
      r.periode,
      r.uangMasuk,
      r.hpp,
      Math.round(r.danaBrand),
      r.pengeluaran,
      Math.round(r.sisaGaji),
      Math.round(r.sisaKas),
    ]);
    const csvContent =
      '\uFEFF' + [headers, ...rows].map((row) => row.join(';')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `ZORA-STAR-Rekap-Bulanan-${todayStr()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const uangMasuk = filteredSummary.uangMasuk;
  const totalHpp = filteredSummary.totalHpp;
  const danaBrand = filteredSummary.danaBrand;
  const totalPengeluaran = filteredSummary.totalPengeluaran;

  const sisaGajiDiri = uangMasuk - totalHpp - danaBrand;
  const modalBrandDanHpp = danaBrand + totalHpp;
  const sisaKasBrand = modalBrandDanHpp - totalPengeluaran;

  return (
    <div className="space-y-5">
      <div className="bg-white p-4 rounded-2xl border border-stone-100 flex flex-wrap items-center gap-2.5 text-xs shadow-sm">
        <span className="font-bold text-stone-700">Periode:</span>
        {[
          { id: 'ALL', label: 'Semua Waktu' },
          { id: 'BULAN', label: 'Per Bulan' },
          { id: 'TAHUN', label: 'Per Tahun' },
        ].map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setModePeriode(m.id)}
            className={`px-3.5 py-1.5 rounded-xl font-semibold ${
              modePeriode === m.id
                ? 'bg-rose-500 text-white'
                : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
            }`}
          >
            {m.label}
          </button>
        ))}

        {modePeriode === 'BULAN' && (
          <select
            value={selectedBulan}
            onChange={(e) => setSelectedBulan(e.target.value)}
            className="border rounded-xl px-3 py-1.5 font-semibold text-stone-700"
          >
            {availableMonths.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        )}

        {modePeriode === 'TAHUN' && (
          <select
            value={selectedTahun}
            onChange={(e) => setSelectedTahun(e.target.value)}
            className="border rounded-xl px-3 py-1.5 font-semibold text-stone-700"
          >
            {availableYears.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        )}

        <button
          type="button"
          onClick={exportBulananExcel}
          className="ml-auto bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-4 py-1.5 rounded-xl shadow-sm"
        >
          📥 Export Excel (.csv)
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-stone-100 space-y-3 text-sm shadow-sm">
          <h3 className="font-bold text-base text-stone-800">
            Ringkasan Laba Rugi{' '}
            <span className="text-xs font-normal text-stone-400">
              ({modePeriode === 'ALL' ? 'Semua' : modePeriode === 'BULAN' ? selectedBulan : selectedTahun})
            </span>
          </h3>
          <div className="flex justify-between">
            <span className="text-stone-500">Uang Masuk / DP</span>
            <span className="font-bold text-emerald-600">{rp(uangMasuk)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-stone-500">Dikurangi: Total HPP</span>
            <span className="font-semibold text-stone-700">- {rp(totalHpp)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-stone-500">
              Dikurangi: Dana Brand ({settings.brand_persen}%)
            </span>
            <span className="font-semibold text-amber-700">- {rp(danaBrand)}</span>
          </div>
          <div className="flex justify-between border-t pt-3 text-base">
            <span className="font-bold">Sisa Gaji Diri</span>
            <span className="font-bold text-rose-600">{rp(sisaGajiDiri)}</span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-amber-200 space-y-3 text-sm shadow-sm">
          <h3 className="font-bold text-base text-amber-900">Kas Brand & HPP (Stok)</h3>
          <div className="flex justify-between">
            <span className="text-stone-500">Total HPP</span>
            <span className="font-semibold">{rp(totalHpp)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-stone-500">Dana Brand ({settings.brand_persen}%)</span>
            <span className="font-semibold text-amber-700">+ {rp(danaBrand)}</span>
          </div>
          <div className="flex justify-between border-t pt-2">
            <span className="text-stone-600 font-medium">Total Kas Modal</span>
            <span className="font-bold">{rp(modalBrandDanHpp)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-stone-500">Dikurangi: Pengeluaran / Stok</span>
            <span className="font-semibold text-rose-600">- {rp(totalPengeluaran)}</span>
          </div>
          <div className="flex justify-between border-t pt-3 text-base">
            <span className="font-bold">Sisa Kas Brand & HPP</span>
            <span className={`font-bold ${sisaKasBrand >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
              {rp(sisaKasBrand)}
            </span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-stone-100 space-y-3 text-xs shadow-sm h-fit">
          <h3 className="font-bold text-base text-stone-800">Pengaturan Split Margin</h3>
          <p className="text-stone-500">
            Saat ini: Gaji Diri <b>{settings.gaji_diri_persen}%</b> : Dana Brand{' '}
            <b>{settings.brand_persen}%</b>
          </p>
          <div className="flex gap-2 items-center pt-1">
            <input
              type="number"
              min="0"
              max="100"
              value={newGaji}
              onChange={(e) => setNewGaji(Number(e.target.value))}
              className="border rounded-xl p-2.5 w-24 text-sm"
            />
            <button
              onClick={() => onUpdateSettings(newGaji)}
              className="bg-rose-500 text-white font-bold px-5 py-2.5 rounded-xl text-sm"
            >
              Simpan Split
            </button>
          </div>
        </div>
      </div>

      <div className="bg-white p-5 rounded-2xl border border-stone-100 shadow-sm space-y-3">
        <div className="flex justify-between items-center">
          <h3 className="font-bold text-sm md:text-base text-stone-800">
            📅 Rekap Laba Rugi Per Bulan
          </h3>
          <button
            type="button"
            onClick={exportBulananExcel}
            className="text-xs bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold px-3 py-1.5 rounded-xl hover:bg-emerald-100"
          >
            📥 Download Excel
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b text-stone-500">
                <th className="py-2 pr-3">Bulan</th>
                <th className="py-2 pr-3">Uang Masuk</th>
                <th className="py-2 pr-3">HPP</th>
                <th className="py-2 pr-3">Dana Brand</th>
                <th className="py-2 pr-3">Pengeluaran</th>
                <th className="py-2 pr-3">Sisa Gaji Diri</th>
                <th className="py-2">Sisa Kas Brand</th>
              </tr>
            </thead>
            <tbody>
              {rekapBulanan.map((row) => (
                <tr key={row.periode} className="border-b last:border-b-0">
                  <td className="py-2.5 pr-3 font-semibold">{row.periode}</td>
                  <td className="py-2.5 pr-3 text-emerald-700 font-medium">{rp(row.uangMasuk)}</td>
                  <td className="py-2.5 pr-3">{rp(row.hpp)}</td>
                  <td className="py-2.5 pr-3 text-amber-700">{rp(row.danaBrand)}</td>
                  <td className="py-2.5 pr-3 text-rose-600">{rp(row.pengeluaran)}</td>
                  <td className="py-2.5 pr-3 font-bold text-rose-600">{rp(row.sisaGaji)}</td>
                  <td className={`py-2.5 font-bold ${row.sisaKas >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {rp(row.sisaKas)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-white p-5 rounded-2xl border border-stone-100 shadow-sm space-y-3">
        <h3 className="font-bold text-sm md:text-base text-stone-800">
          📆 Rekap Laba Rugi Per Tahun
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b text-stone-500">
                <th className="py-2 pr-3">Tahun</th>
                <th className="py-2 pr-3">Uang Masuk</th>
                <th className="py-2 pr-3">HPP</th>
                <th className="py-2 pr-3">Dana Brand</th>
                <th className="py-2 pr-3">Pengeluaran</th>
                <th className="py-2 pr-3">Sisa Gaji Diri</th>
                <th className="py-2">Sisa Kas Brand</th>
              </tr>
            </thead>
            <tbody>
              {rekapTahunan.map((row) => (
                <tr key={row.periode} className="border-b last:border-b-0">
                  <td className="py-2.5 pr-3 font-semibold">{row.periode}</td>
                  <td className="py-2.5 pr-3 text-emerald-700 font-medium">{rp(row.uangMasuk)}</td>
                  <td className="py-2.5 pr-3">{rp(row.hpp)}</td>
                  <td className="py-2.5 pr-3 text-amber-700">{rp(row.danaBrand)}</td>
                  <td className="py-2.5 pr-3 text-rose-600">{rp(row.pengeluaran)}</td>
                  <td className="py-2.5 pr-3 font-bold text-rose-600">{rp(row.sisaGaji)}</td>
                  <td className={`py-2.5 font-bold ${row.sisaKas >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {rp(row.sisaKas)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
