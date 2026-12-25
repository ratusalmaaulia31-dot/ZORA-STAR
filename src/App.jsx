import React, { useState, useRef, useMemo } from 'react';

const INITIAL_ORDER = {
  receiptNumber: 'ZS-20261225-001',
  orderDate: '2026-11-05',
  finishDate: '2026-12-25',
  buyerName: 'Rahma (Adelia)',
  country: 'Indonesia',
  whatsapp: '089601451083',
  address:
    'Jalan Patriot Gang Flamboyan, RT.1/RW.10, Karangpucung, KAB. BANYUMAS, PURWOKERTO SELATAN, JAWA TENGAH, ID, 53142',
  paymentMethod: 'Transfer BCA',
  paidAmount: 890000,
  discount: 0,
  shippingCost: 0,
  workStatus: 'Selesai',
  items: [
    {
      id: 1,
      name: 'Lavender Bag',
      code: 'WR-004',
      color: 'Ungu',
      note: 'Tali tas di pendekin',
      qty: 1,
      price: 890000,
    },
  ],
};

const formatRp = (num) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Number(num) || 0);

async function loadHtml2Canvas() {
  if (window.html2canvas) return window.html2canvas;
  await new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-html2canvas="true"]');
    if (existing) {
      existing.addEventListener('load', resolve, { once: true });
      existing.addEventListener('error', reject, { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js';
    script.async = true;
    script.dataset.html2canvas = 'true';
    script.onload = resolve;
    script.onerror = () => reject(new Error('Gagal memuat html2canvas'));
    document.head.appendChild(script);
  });
  return window.html2canvas;
}

function ReceiptSheet({ order, totals, receiptRef }) {
  const isPaid = totals.remaining <= 0 && totals.total > 0;

  return (
    <article
      ref={receiptRef}
      id="zora-receipt-80mm"
      className="receipt-80mm bg-white text-[#1F4E85] select-none"
      style={{
        width: '302px',
        minWidth: '302px',
        maxWidth: '302px',
        padding: '18px 14px',
        boxShadow: 'none',
        border: 'none',
        borderRadius: 0,
        transform: 'none',
      }}
    >
      {/* 1. ZORA STAR */}
      <header className="text-center pb-2.5 border-b border-dotted border-[#1F4E85]">
        <h1 className="font-brand text-[28px] leading-none tracking-tight text-[#1F4E85]">
          ZORA STAR
        </h1>
      </header>

      {/* 2. Tanggal pesan dan tanggal selesai */}
      <section className="py-2 border-b border-dotted border-[#1F4E85] font-mono text-[11px] leading-relaxed">
        <div className="flex justify-between gap-2">
          <span>TGL PESAN</span>
          <span className="font-medium">{order.orderDate || '-'}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span>TGL SELESAI</span>
          <span className="font-medium">{order.finishDate || '-'}</span>
        </div>
      </section>

      {/* 3. Pembeli, negara, nomor WA, alamat */}
      <section className="py-2 border-b border-dotted border-[#1F4E85] font-sans text-[11px] leading-snug space-y-0.5">
        <div className="flex justify-between gap-2">
          <span className="font-mono text-[10px] shrink-0">PEMBELI</span>
          <span className="text-right font-medium break-words">{order.buyerName || '-'}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="font-mono text-[10px] shrink-0">NEGARA</span>
          <span className="text-right">{order.country || '-'}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="font-mono text-[10px] shrink-0">NO. WA</span>
          <span className="text-right font-mono">{order.whatsapp || '-'}</span>
        </div>
        <div className="pt-0.5">
          <span className="font-mono text-[10px] block">ALAMAT</span>
          <p className="text-[10.5px] leading-snug break-words">{order.address || '-'}</p>
        </div>
      </section>

      {/* 4. Tabel produk: PRODUK, JUMLAH, HARGA */}
      <section className="py-2 border-b border-dotted border-[#1F4E85]">
        <div className="grid grid-cols-12 items-end font-mono text-[10px] font-bold tracking-wide pb-1.5 border-b border-dotted border-[#1F4E85]">
          <span className="col-span-6">PRODUK</span>
          <span className="col-span-2 text-center">JUMLAH</span>
          <span className="col-span-4 text-right">HARGA</span>
        </div>

        <div className="divide-y divide-dotted divide-[#1F4E85]">
          {order.items.map((item, idx) => {
            const num = String(idx + 1).padStart(2, '0');
            const lineTotal = (Number(item.qty) || 0) * (Number(item.price) || 0);
            return (
              <div key={item.id} className="py-2">
                <div className="grid grid-cols-12 items-baseline gap-1">
                  <div className="col-span-6 flex items-baseline gap-1.5 min-w-0">
                    <span className="font-mono text-[10px] shrink-0">{num}</span>
                    <span className="font-serif text-[14px] leading-tight break-words">
                      {item.name || 'Produk'}
                    </span>
                  </div>
                  <div className="col-span-2 text-center font-mono text-[11px]">
                    {Number(item.qty) || 0}
                  </div>
                  <div className="col-span-4 text-right font-mono text-[11px] font-medium">
                    {formatRp(lineTotal)}
                  </div>
                </div>

                <div className="pl-5 mt-0.5 font-sans text-[10px] leading-snug space-y-0.5">
                  {item.code && (
                    <p>
                      <span className="font-mono">Kode:</span> {item.code}
                    </p>
                  )}
                  {item.color && (
                    <p>
                      <span className="font-mono">Warna:</span> {item.color}
                    </p>
                  )}
                  {item.note && (
                    <p>
                      <span className="font-mono">Catatan:</span> {item.note}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 5. Subtotal, diskon, ongkir, total tagihan, dibayar, sisa tagihan */}
      <section className="py-2 border-b border-dotted border-[#1F4E85] font-mono text-[11px] space-y-1">
        <div className="flex justify-between gap-2">
          <span>SUBTOTAL</span>
          <span>{formatRp(totals.subtotal)}</span>
        </div>

        {totals.discount > 0 && (
          <div className="flex justify-between gap-2">
            <span>DISKON</span>
            <span>-{formatRp(totals.discount)}</span>
          </div>
        )}

        {totals.shipping > 0 && (
          <div className="flex justify-between gap-2">
            <span>ONGKIR</span>
            <span>{formatRp(totals.shipping)}</span>
          </div>
        )}

        <div className="flex justify-between gap-2 pt-1 border-t border-dotted border-[#1F4E85] text-[12px] font-bold">
          <span>TOTAL TAGIHAN</span>
          <span>{formatRp(totals.total)}</span>
        </div>

        <div className="flex justify-between gap-2">
          <span className="truncate">
            DIBAYAR ({order.paymentMethod || 'Transfer'})
          </span>
          <span className="shrink-0">{formatRp(totals.paid)}</span>
        </div>

        <div className="flex justify-between gap-2 font-semibold">
          <span>SISA TAGIHAN</span>
          <span>{formatRp(totals.remaining)}</span>
        </div>
      </section>

      {/* 6. Status pembayaran dan pengerjaan */}
      <section className="py-2 border-b border-dotted border-[#1F4E85] font-mono text-[11px] space-y-0.5">
        <div className="flex justify-between gap-2">
          <span>PEMBAYARAN</span>
          <span className="font-bold">{isPaid ? 'Lunas' : 'Belum Lunas'}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span>PENGERJAAN</span>
          <span className="font-medium">{order.workStatus || '-'}</span>
        </div>
      </section>

      {/* 7. Nomor struk */}
      <section className="py-2 border-b border-dotted border-[#1F4E85] font-mono text-[11px] flex justify-between gap-2">
        <span>NO. STRUK</span>
        <span className="font-bold">{order.receiptNumber || '-'}</span>
      </section>

      {/* 8. Ucapan terima kasih di tengah bawah */}
      <footer className="pt-3 text-center font-sans text-[11px] leading-snug">
        Terima kasih telah mendukung karya rajut zoraa.star
      </footer>
    </article>
  );
}

export default function App() {
  const [order, setOrder] = useState(INITIAL_ORDER);
  const [downloading, setDownloading] = useState(false);
  const receiptRef = useRef(null);

  const totals = useMemo(() => {
    const subtotal = order.items.reduce(
      (sum, item) => sum + (Number(item.qty) || 0) * (Number(item.price) || 0),
      0
    );
    const discount = Math.max(0, Number(order.discount) || 0);
    const shipping = Math.max(0, Number(order.shippingCost) || 0);
    const total = Math.max(0, subtotal - discount + shipping);
    const paid = Math.max(0, Number(order.paidAmount) || 0);
    const remaining = Math.max(0, total - paid);
    return { subtotal, discount, shipping, total, paid, remaining };
  }, [order]);

  const updateField = (key, value) => {
    setOrder((prev) => ({ ...prev, [key]: value }));
  };

  const updateItem = (id, key, value) => {
    setOrder((prev) => ({
      ...prev,
      items: prev.items.map((item) => (item.id === id ? { ...item, [key]: value } : item)),
    }));
  };

  const addItem = () => {
    setOrder((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          id: Date.now(),
          name: '',
          code: '',
          color: '',
          note: '',
          qty: 1,
          price: 0,
        },
      ],
    }));
  };

  const removeItem = (id) => {
    setOrder((prev) => {
      if (prev.items.length <= 1) return prev;
      return {
        ...prev,
        items: prev.items.filter((item) => item.id !== id),
      };
    });
  };

  const handleDownloadPng = async () => {
    if (!receiptRef.current) return;
    setDownloading(true);
    try {
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }
      const html2canvas = await loadHtml2Canvas();
      const canvas = await html2canvas(receiptRef.current, {
        scale: 4,
        backgroundColor: '#FFFFFF',
        useCORS: true,
        logging: false,
      });
      const url = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = url;
      link.download = `${order.receiptNumber || 'struk-zora-star'}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      alert('Gagal mengunduh PNG: ' + (err.message || err));
    } finally {
      setDownloading(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const isPaid = totals.remaining <= 0 && totals.total > 0;

  return (
    <div className="min-h-screen bg-[#F3F6FA] text-[#1F4E85]">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Grandstander:wght@600;700&family=Inter:wght@400;500;600&family=Roboto+Mono:wght@400;500;700&family=Young+Serif&display=swap');

        .font-brand { font-family: 'Grandstander', cursive, sans-serif; }
        .font-serif { font-family: 'Young Serif', Georgia, serif; }
        .font-sans { font-family: 'Inter', system-ui, sans-serif; }
        .font-mono { font-family: 'Roboto Mono', monospace; }

        @media print {
          @page {
            size: 80mm auto;
            margin: 0;
          }
          html, body {
            width: 80mm !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #FFFFFF !important;
          }
          body * {
            visibility: hidden !important;
          }
          #zora-receipt-80mm,
          #zora-receipt-80mm * {
            visibility: visible !important;
          }
          #zora-receipt-80mm {
            position: fixed !important;
            left: 0 !important;
            top: 0 !important;
            width: 80mm !important;
            min-width: 80mm !important;
            max-width: 80mm !important;
            padding: 4mm 3mm !important;
            margin: 0 !important;
            background: #FFFFFF !important;
            color: #1F4E85 !important;
            box-shadow: none !important;
            border: none !important;
            transform: none !important;
          }
        }
      `}</style>

      <div className="max-w-5xl mx-auto px-3 py-5 md:px-6 md:py-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Form Input (terpisah dari struk) */}
        <section className="lg:col-span-7 bg-white border border-[#1F4E85]/20 p-4 md:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dotted border-[#1F4E85]/40 pb-3">
            <div>
              <h2 className="font-brand text-xl">Editor Struk ZORA STAR</h2>
              <p className="font-sans text-xs text-[#1F4E85]/75">
                Status otomatis:{' '}
                <strong className="font-mono">{isPaid ? 'Lunas' : 'Belum Lunas'}</strong>
              </p>
            </div>
            <div className="flex gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={handleDownloadPng}
                disabled={downloading}
                className="flex-1 sm:flex-initial bg-[#1F4E85] text-white font-mono text-xs px-3.5 py-2 disabled:opacity-50"
              >
                {downloading ? 'Menyimpan...' : 'Download PNG'}
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className="flex-1 sm:flex-initial border border-[#1F4E85] text-[#1F4E85] font-mono text-xs px-3.5 py-2"
              >
                Cetak
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-mono text-[11px] block">Nomor Struk</span>
              <input
                value={order.receiptNumber}
                onChange={(e) => updateField('receiptNumber', e.target.value)}
                className="w-full border border-[#1F4E85]/30 px-2.5 py-2 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-mono text-[11px] block">Tanggal Pesan</span>
              <input
                type="date"
                value={order.orderDate}
                onChange={(e) => updateField('orderDate', e.target.value)}
                className="w-full border border-[#1F4E85]/30 px-2.5 py-2 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-mono text-[11px] block">Tanggal Selesai</span>
              <input
                type="date"
                value={order.finishDate}
                onChange={(e) => updateField('finishDate', e.target.value)}
                className="w-full border border-[#1F4E85]/30 px-2.5 py-2 font-mono"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-mono text-[11px] block">Pembeli</span>
              <input
                value={order.buyerName}
                onChange={(e) => updateField('buyerName', e.target.value)}
                className="w-full border border-[#1F4E85]/30 px-2.5 py-2 font-sans"
              />
            </label>
            <label className="space-y-1">
              <span className="font-mono text-[11px] block">Negara</span>
              <input
                value={order.country}
                onChange={(e) => updateField('country', e.target.value)}
                className="w-full border border-[#1F4E85]/30 px-2.5 py-2 font-sans"
              />
            </label>
            <label className="space-y-1">
              <span className="font-mono text-[11px] block">Nomor WA</span>
              <input
                value={order.whatsapp}
                onChange={(e) => updateField('whatsapp', e.target.value)}
                className="w-full border border-[#1F4E85]/30 px-2.5 py-2 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-mono text-[11px] block">Status Pengerjaan</span>
              <input
                value={order.workStatus}
                onChange={(e) => updateField('workStatus', e.target.value)}
                className="w-full border border-[#1F4E85]/30 px-2.5 py-2 font-sans"
              />
            </label>
          </div>

          <label className="space-y-1 text-xs block">
            <span className="font-mono text-[11px] block">Alamat</span>
            <textarea
              rows={2}
              value={order.address}
              onChange={(e) => updateField('address', e.target.value)}
              className="w-full border border-[#1F4E85]/30 px-2.5 py-2 font-sans"
            />
          </label>

          {/* Daftar Produk */}
          <div className="space-y-2.5 pt-2 border-t border-dotted border-[#1F4E85]/40">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-bold">Produk ({order.items.length})</span>
              <button
                type="button"
                onClick={addItem}
                className="border border-[#1F4E85] px-3 py-1 font-mono text-xs"
              >
                + Tambah Produk
              </button>
            </div>

            {order.items.map((item, idx) => (
              <div
                key={item.id}
                className="border border-[#1F4E85]/25 p-3 space-y-2 text-xs bg-[#FAFBFD]"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold">
                    Produk #{String(idx + 1).padStart(2, '0')}
                  </span>
                  {order.items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      className="font-mono text-[11px] underline"
                    >
                      Hapus
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    placeholder="Nama produk"
                    value={item.name}
                    onChange={(e) => updateItem(item.id, 'name', e.target.value)}
                    className="border border-[#1F4E85]/30 bg-white px-2.5 py-1.5 font-serif sm:col-span-2"
                  />
                  <input
                    placeholder="Kode (mis. WR-004)"
                    value={item.code}
                    onChange={(e) => updateItem(item.id, 'code', e.target.value)}
                    className="border border-[#1F4E85]/30 bg-white px-2.5 py-1.5 font-mono"
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <input
                    placeholder="Warna"
                    value={item.color}
                    onChange={(e) => updateItem(item.id, 'color', e.target.value)}
                    className="border border-[#1F4E85]/30 bg-white px-2.5 py-1.5 font-sans"
                  />
                  <input
                    placeholder="Catatan"
                    value={item.note}
                    onChange={(e) => updateItem(item.id, 'note', e.target.value)}
                    className="border border-[#1F4E85]/30 bg-white px-2.5 py-1.5 font-sans"
                  />
                  <input
                    type="number"
                    min="1"
                    placeholder="Jumlah"
                    value={item.qty}
                    onChange={(e) => updateItem(item.id, 'qty', e.target.value)}
                    className="border border-[#1F4E85]/30 bg-white px-2.5 py-1.5 font-mono"
                  />
                  <input
                    type="number"
                    min="0"
                    placeholder="Harga satuan"
                    value={item.price}
                    onChange={(e) => updateItem(item.id, 'price', e.target.value)}
                    className="border border-[#1F4E85]/30 bg-white px-2.5 py-1.5 font-mono"
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Pembayaran */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs pt-2 border-t border-dotted border-[#1F4E85]/40">
            <label className="space-y-1">
              <span className="font-mono text-[11px] block">Diskon (Rp)</span>
              <input
                type="number"
                min="0"
                value={order.discount}
                onChange={(e) => updateField('discount', e.target.value)}
                className="w-full border border-[#1F4E85]/30 px-2.5 py-2 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-mono text-[11px] block">Ongkir (Rp)</span>
              <input
                type="number"
                min="0"
                value={order.shippingCost}
                onChange={(e) => updateField('shippingCost', e.target.value)}
                className="w-full border border-[#1F4E85]/30 px-2.5 py-2 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-mono text-[11px] block">Dibayar (Rp)</span>
              <input
                type="number"
                min="0"
                value={order.paidAmount}
                onChange={(e) => updateField('paidAmount', e.target.value)}
                className="w-full border border-[#1F4E85]/30 px-2.5 py-2 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-mono text-[11px] block">Metode Bayar</span>
              <input
                value={order.paymentMethod}
                onChange={(e) => updateField('paymentMethod', e.target.value)}
                className="w-full border border-[#1F4E85]/30 px-2.5 py-2 font-sans"
              />
            </label>
          </div>

          <div className="flex flex-wrap justify-between gap-2 pt-2 border-t border-dotted border-[#1F4E85]/40 font-mono text-xs">
            <span>Subtotal: {formatRp(totals.subtotal)}</span>
            <span>Total: {formatRp(totals.total)}</span>
            <span>Sisa: {formatRp(totals.remaining)}</span>
          </div>
        </section>

        {/* Pratinjau Langsung 80 mm */}
        <section className="lg:col-span-5 flex flex-col items-center">
          <p className="font-mono text-[11px] mb-2">Pratinjau Struk (80 mm / 302 px)</p>
          <div className="overflow-x-auto max-w-full">
            <ReceiptSheet order={order} totals={totals} receiptRef={receiptRef} />
          </div>
        </section>
      </div>
    </div>
  );
}
