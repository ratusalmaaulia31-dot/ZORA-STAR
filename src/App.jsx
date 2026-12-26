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
      Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json', Prefer: 'return=representation', ...(options.headers \vert{}\vert{} {}), }, }); if (!res.ok) { const errText = await res.text(); throw new Error(errText \vert{}\vert{} `HTTP ${res.status}`);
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

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [settings, setSettings] = useState({ gaji_diri_persen: 40, brand_persen: 60 });
  const [packaging, setPackaging] = useState([]);
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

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

  const financeSummary = useMemo(() => {
    let omzet = 0, uangMasuk = 0, gajiDiri = 0, danaBrand = 0, totalHpp = 0;
    const gPersen = settings.gaji_diri_persen / 100;
    const bPersen = settings.brand_persen / 100;

    orders.forEach((o) => {
      const tagihan =
        Number(o.harga_satuan) * Number(o.jumlah) - Number(o.potongan || 0);
      const masuk = Number(o.uang_masuk || 0);
      const ongkosBantu = Number(o.ongkos_jasa_bantu || 0);
      const hppTotal = Number(o.hpp_satuan || 0) * Number(o.jumlah);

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
        @import url('https://fonts.googleapis.com/css2?family=Caveat:wght@500;600;700&family=Playfair+Display:ital,wght@0,600;0,700;1,500;1,600&display=swap');
        .struk-recipe-card {
          background-color: #f6f7f2;
          color: #1b4d3e;
          font-family: 'Playfair Display', Georgia, serif;
          position: relative;
        }
        .struk-recipe-hand {
          font-family: 'Caveat', cursive, sans-serif;
          color: #8f3444;
        }
        .struk-recipe-line {
          border-bottom: 1px solid rgba(27, 77, 62, 0.38);
          padding-bottom: 3px;
          padding-top: 4px;
        }
        .struk-recipe-stamp {
          border: 2.5px double #9a3848;
          color: #9a3848;
          border-radius: 9999px;
          transform: rotate(-8deg);
          font-family: 'Playfair Display', Georgia, serif;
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
            max-width:
