import React from 'react';
import { Star } from 'lucide-react';

export const CHART_DONUT_COLORS = [
  '#228B22',
  '#F97316',
  '#10B981',
  '#8B5CF6',
  '#F43F5E',
  '#F59E0B',
  '#06B6D4',
  '#EC4899',
];

const FALLBACK_SWATCHES = [
  { key: 'sky', bg: 'bg-[#EAF6EB] dark:bg-[#1B2A1C]/70', accent: '#228B22', soft: '#B7E4BC', mid: '#4CAF50', deep: '#1A6E1A' },
  { key: 'violet', bg: 'bg-violet-50 dark:bg-violet-950/60', accent: '#8B5CF6', soft: '#DDD6FE', mid: '#A78BFA', deep: '#6D28D9' },
  { key: 'emerald', bg: 'bg-emerald-50 dark:bg-emerald-950/60', accent: '#10B981', soft: '#A7F3D0', mid: '#34D399', deep: '#059669' },
  { key: 'amber', bg: 'bg-amber-50 dark:bg-amber-950/60', accent: '#F59E0B', soft: '#FDE68A', mid: '#FBBF24', deep: '#D97706' },
  { key: 'rose', bg: 'bg-rose-50 dark:bg-rose-950/60', accent: '#F43F5E', soft: '#FECDD3', mid: '#FB7185', deep: '#E11D48' },
  { key: 'cyan', bg: 'bg-cyan-50 dark:bg-cyan-950/60', accent: '#06B6D4', soft: '#A5F3FC', mid: '#22D3EE', deep: '#0891B2' },
];

function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim();
}

function renderArtwork(key, palette) {
  switch (key) {
    case 'shopping':
      return (
        <svg viewBox="0 0 40 40" className="w-[70%] h-[70%]" fill="none" aria-hidden="true">
          <path d="M14 14V11a6 6 0 0 1 12 0v3" stroke="#7C3AED" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M8.5 14h23l2.1 17.6A3.2 3.2 0 0 1 30.4 35H9.6a3.2 3.2 0 0 1-3.2-3.4L8.5 14Z" fill="#8B5CF6" />
          <path d="M8.5 14h11.5v21H9.6a3.2 3.2 0 0 1-3.2-3.4L8.5 14Z" fill="#A78BFA" />
          <circle cx="15" cy="18.5" r="1.5" fill="#EDE9FE" />
          <circle cx="25" cy="18.5" r="1.5" fill="#EDE9FE" />
        </svg>
      );
    case 'coffee':
      return (
        <svg viewBox="0 0 40 40" className="w-[72%] h-[72%]" fill="none" aria-hidden="true">
          <path d="M14 8.5c0-1.5 1.3-2 1.3-3.5M20 8.5c0-1.5 1.3-2 1.3-3.5M25.5 8.5c0-1.5 1.3-2 1.3-3.5" stroke="#FB923C" strokeWidth="2" strokeLinecap="round" />
          <path d="M9 14h18v10.5a8.5 8.5 0 0 1-8.5 8.5h-1A8.5 8.5 0 0 1 9 24.5V14Z" fill="#F97316" />
          <path d="M9 14h9v19h-.5A8.5 8.5 0 0 1 9 24.5V14Z" fill="#FB923C" />
          <path d="M27 16.5h3.2a3.3 3.3 0 0 1 0 6.6H27" stroke="#EA580C" strokeWidth="2.8" strokeLinecap="round" />
          <rect x="7" y="32" width="23" height="3" rx="1.5" fill="#FDBA74" />
        </svg>
      );
    case 'breakfast':
      return (
        <svg viewBox="0 0 40 40" className="w-[72%] h-[72%]" fill="none" aria-hidden="true">
          <path d="M18 17 31 7.5M22 17 33 12" stroke="#F472B6" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M7 19h26a13 13 0 0 1-26 0Z" fill="#EC4899" />
          <path d="M7 19h13v13A13 13 0 0 1 7 19Z" fill="#F472B6" />
          <rect x="8" y="16.5" width="24" height="3" rx="1.5" fill="#FBCFE8" />
          <path d="M14 33.5h12" stroke="#DB2777" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      );
    case 'dining':
      return (
        <svg viewBox="0 0 40 40" className="w-[72%] h-[72%]" fill="none" aria-hidden="true">
          <path d="M20 8c1.2 1.6 1.8 2.8 1.2 3.8-.5.8-1.9.8-2.4 0-.6-1 0-2.2 1.2-3.8Z" fill="#F59E0B" />
          <rect x="18.6" y="12.5" width="2.8" height="6.5" rx="1" fill="#06B6D4" />
          <path d="M10 19h20v2.8H10z" fill="#22D3EE" />
          <path d="M12.5 21.8v11.5M27.5 21.8v11.5M20 21.8v11.5" stroke="#0891B2" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M7.5 24.5h3.5v8.8M32.5 24.5H29v8.8" stroke="#67E8F9" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'lunch':
      return (
        <svg viewBox="0 0 40 40" className="w-[72%] h-[72%]" fill="none" aria-hidden="true">
          <rect x="7" y="14" width="26" height="19" rx="4.5" fill="#F43F5E" />
          <rect x="10.5" y="17.5" width="9" height="6" rx="1.8" fill="#FFE4E6" />
          <rect x="21" y="17.5" width="8.5" height="12" rx="1.8" fill="#FDA4AF" />
          <rect x="10.5" y="25" width="9" height="4.5" rx="1.6" fill="#FBBF24" />
          <path d="M14 9.5v3M20 8.5v4M26 9.5v3" stroke="#FB7185" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'dinner':
      return (
        <svg viewBox="0 0 40 40" className="w-[72%] h-[72%]" fill="none" aria-hidden="true">
          <path d="M12.5 8.5a4.5 4.5 0 0 0 5.5 5.5A4.8 4.8 0 1 1 12.5 8.5Z" fill="#10B981" />
          <path d="M9 27a11 11 0 0 1 22 0H9Z" fill="#34D399" />
          <circle cx="20" cy="14.5" r="2" fill="#059669" />
          <rect x="6.5" y="27" width="27" height="3.5" rx="1.75" fill="#059669" />
        </svg>
      );
    case 'food':
      return (
        <svg viewBox="0 0 40 40" className="w-[72%] h-[72%]" fill="none" aria-hidden="true">
          <path d="M9 17c0-4.8 4.9-8 11-8s11 3.2 11 8H9Z" fill="#F59E0B" />
          <rect x="7.5" y="18.5" width="25" height="3.5" rx="1.75" fill="#10B981" />
          <rect x="8.5" y="22.8" width="23" height="3.5" rx="1.75" fill="#EF4444" />
          <path d="M9 27h22v2.2a3.8 3.8 0 0 1-3.8 3.8H12.8A3.8 3.8 0 0 1 9 29.2V27Z" fill="#FBBF24" />
        </svg>
      );
    case 'fuel':
      return (
        <svg viewBox="0 0 40 40" className="w-[72%] h-[72%]" fill="none" aria-hidden="true">
          <rect x="9" y="9" width="16" height="24" rx="3" fill="#22C55E" />
          <rect x="12" y="12.5" width="10" height="7" rx="1.5" fill="#DCFCE7" />
          <path d="M25 14h2.5a3 3 0 0 1 3 3v10.5a2.2 2.2 0 0 1-4.4 0V21H25" stroke="#16A34A" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="7" y="32" width="20" height="3" rx="1.5" fill="#15803D" />
        </svg>
      );
    case 'parking':
      return (
        <svg viewBox="0 0 40 40" className="w-[74%] h-[74%]" fill="none" aria-hidden="true">
          <circle cx="13" cy="13.5" r="5.5" fill="#F59E0B" />
          <path d="M11.3 16v-5h2.2a1.7 1.7 0 0 1 0 3.4h-2.2" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M11 23l2.6-5.2h12.8L29 23H11Z" fill="#FBBF24" />
          <rect x="8" y="22.5" width="24" height="7.5" rx="3" fill="#F59E0B" />
          <circle cx="13" cy="30" r="2.6" fill="#78350F" />
          <circle cx="27" cy="30" r="2.6" fill="#78350F" />
        </svg>
      );
    case 'carwash':
      return (
        <svg viewBox="0 0 40 40" className="w-[72%] h-[72%]" fill="none" aria-hidden="true">
          <path d="M13 8.5v3M20 7.5v3.5M27 8.5v3" stroke="#4CAF50" strokeWidth="2.3" strokeLinecap="round" />
          <path d="M11.5 21.5l2.5-5.5h12l2.5 5.5h-17Z" fill="#4CAF50" />
          <rect x="8" y="21" width="24" height="8.5" rx="3.2" fill="#228B22" />
          <circle cx="13" cy="25" r="1.8" fill="#E0F2FE" />
          <circle cx="27" cy="25" r="1.8" fill="#E0F2FE" />
          <rect x="11" y="29.5" width="4" height="3" rx="1" fill="#1A5E1A" />
          <rect x="25" y="29.5" width="4" height="3" rx="1" fill="#1A5E1A" />
        </svg>
      );
    case 'repair':
      return (
        <svg viewBox="0 0 40 40" className="w-[72%] h-[72%]" fill="none" aria-hidden="true">
          <path d="M27.5 11.5a5.5 5.5 0 0 0-7.1 7.1l-9.2 9.2a2.5 2.5 0 0 0 3.5 3.5l9.2-9.2a5.5 5.5 0 0 0 7.1-7.1l-3.1 3.1-3.5-3.5 3.1-3.1Z" fill="#9333EA" />
          <circle cx="28" cy="28" r="5.5" fill="#C084FC" />
          <circle cx="28" cy="28" r="2" fill="#FFFFFF" />
        </svg>
      );
    case 'taxi':
      return (
        <svg viewBox="0 0 40 40" className="w-[72%] h-[72%]" fill="none" aria-hidden="true">
          <rect x="16" y="9" width="8" height="3.5" rx="1.2" fill="#F472B6" />
          <path d="M10.5 20.5l2.8-6h13.4l2.8 6h-19Z" fill="#F472B6" />
          <rect x="7.5" y="20" width="25" height="9" rx="3.5" fill="#EC4899" />
          <circle cx="13" cy="24.5" r="1.8" fill="#FCE7F3" />
          <circle cx="27" cy="24.5" r="1.8" fill="#FCE7F3" />
          <rect x="11" y="29" width="4" height="3.2" rx="1" fill="#9D174D" />
          <rect x="25" y="29" width="4" height="3.2" rx="1" fill="#9D174D" />
        </svg>
      );
    case 'housing':
      return (
        <svg viewBox="0 0 40 40" className="w-[72%] h-[72%]" fill="none" aria-hidden="true">
          <path d="M6.5 20 20 8.5 33.5 20" stroke="#4F46E5" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M10 18.5V32a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V18.5L20 10 10 18.5Z" fill="#6366F1" />
          <rect x="16.5" y="22.5" width="7" height="11.5" rx="1.5" fill="#E0E7FF" />
        </svg>
      );
    case 'bills':
      return (
        <svg viewBox="0 0 40 40" className="w-[72%] h-[72%]" fill="none" aria-hidden="true">
          <rect x="9.5" y="7" width="21" height="26" rx="3.5" fill="#FBBF24" />
          <path d="M21.5 11.5 14.5 21h5l-1.5 7.5L25.5 19h-5l1-7.5Z" fill="#FFFFFF" />
        </svg>
      );
    case 'entertainment':
      return (
        <svg viewBox="0 0 40 40" className="w-[72%] h-[72%]" fill="none" aria-hidden="true">
          <rect x="6.5" y="13.5" width="27" height="16" rx="7" fill="#8B5CF6" />
          <path d="M14 18.5v6M11 21.5h6" stroke="#EDE9FE" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="25.5" cy="19.5" r="1.7" fill="#FDE047" />
          <circle cx="28.5" cy="22.5" r="1.7" fill="#34D399" />
        </svg>
      );
    case 'health':
      return (
        <svg viewBox="0 0 40 40" className="w-[72%] h-[72%]" fill="none" aria-hidden="true">
          <path d="M20 33s-11.5-6.8-11.5-15.4A6.6 6.6 0 0 1 20 13a6.6 6.6 0 0 1 11.5 4.6C31.5 26.2 20 33 20 33Z" fill="#F43F5E" />
          <path d="M20 17v7M16.5 20.5h7" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
    case 'education':
      return (
        <svg viewBox="0 0 40 40" className="w-[72%] h-[72%]" fill="none" aria-hidden="true">
          <path d="m6 17 14-6.5L34 17 20 23.5 6 17Z" fill="#228B22" />
          <path d="M12 20v7.5c0 2.2 3.6 4 8 4s8-1.8 8-4V20l-8 3.6L12 20Z" fill="#4CAF50" />
          <path d="M32 18v8" stroke="#F59E0B" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'family':
      return (
        <svg viewBox="0 0 40 40" className="w-[72%] h-[72%]" fill="none" aria-hidden="true">
          <circle cx="14.5" cy="14" r="4" fill="#FB923C" />
          <circle cx="25.5" cy="15.5" r="3.4" fill="#F59E0B" />
          <path d="M7.5 31a7 7 0 0 1 14 0H7.5Z" fill="#F97316" />
          <path d="M19.5 31a6 6 0 0 1 12 0h-12Z" fill="#FBBF24" />
        </svg>
      );
    case 'salary':
      return (
        <svg viewBox="0 0 40 40" className="w-[72%] h-[72%]" fill="none" aria-hidden="true">
          <rect x="6.5" y="11" width="27" height="18" rx="4" fill="#10B981" />
          <rect x="9.5" y="14" width="21" height="12" rx="2.2" fill="#34D399" />
          <circle cx="20" cy="20" r="4.3" fill="#ECFDF5" />
          <path d="M20 17.5v5M18.3 19h3.4" stroke="#059669" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
    case 'bonus':
      return (
        <svg viewBox="0 0 40 40" className="w-[72%] h-[72%]" fill="none" aria-hidden="true">
          <rect x="8.5" y="17.5" width="23" height="15" rx="3" fill="#F59E0B" />
          <rect x="7" y="13.5" width="26" height="5.5" rx="2" fill="#FBBF24" />
          <rect x="18" y="13.5" width="4" height="19" fill="#EF4444" />
          <path d="M20 13.5c-4.5 0-6-4-2.5-4.5 2-.3 2.5 2.5 2.5 4.5Zm0 0c4.5 0 6-4 2.5-4.5-2-.3-2.5 2.5-2.5 4.5Z" fill="#F43F5E" />
        </svg>
      );
    case 'invest':
      return (
        <svg viewBox="0 0 40 40" className="w-[72%] h-[72%]" fill="none" aria-hidden="true">
          <rect x="7.5" y="24" width="5" height="9" rx="1.5" fill="#14B8A6" />
          <rect x="15" y="19" width="5" height="14" rx="1.5" fill="#0D9488" />
          <rect x="22.5" y="14" width="5" height="19" rx="1.5" fill="#10B981" />
          <path d="m8 18 8-5 6 3 9-8m0 0h-5m5 0v5" stroke="#228B22" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'transfer':
      return (
        <svg viewBox="0 0 40 40" className="w-[72%] h-[72%]" fill="none" aria-hidden="true">
          <path d="M10 15.5h19l-4.5-4.5" stroke="#228B22" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M30 24.5H11l4.5 4.5" stroke="#10B981" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 40 40" className="w-[70%] h-[70%]" fill="none" aria-hidden="true">
          <rect x="8" y="10" width="24" height="20" rx="5" fill={palette.accent} />
          <path d="M8 16h24" stroke={palette.soft} strokeWidth="3" />
          <circle cx="25.5" cy="23.5" r="2.6" fill="#FFFFFF" />
        </svg>
      );
  }
}

const KEYWORD_RULES = [
  { key: 'shopping', match: ['di cho', 'sieu thi', 'mua sam', 'shopping', 'quanao', 'quan ao', 'thoi trang'], color: '#8B5CF6', bg: 'bg-violet-50 dark:bg-violet-950/60' },
  { key: 'coffee', match: ['ca phe', 'cafe', 'coffee', 'tra sua', 'do uong', 'nuoc uong'], color: '#F97316', bg: 'bg-orange-50 dark:bg-orange-950/60' },
  { key: 'breakfast', match: ['an sang', 'pho', 'bun', 'mi ', 'banh mi', 'xoi'], color: '#EC4899', bg: 'bg-pink-50 dark:bg-pink-950/60' },
  { key: 'lunch', match: ['an trua', 'com trua', 'lunch'], color: '#F43F5E', bg: 'bg-rose-50 dark:bg-rose-950/60' },
  { key: 'dinner', match: ['an toi', 'com toi', 'dinner'], color: '#10B981', bg: 'bg-emerald-50 dark:bg-emerald-950/60' },
  { key: 'dining', match: ['an tiem', 'nha hang', 'tiec', 'buffet', 'quan an', 'restaurant'], color: '#06B6D4', bg: 'bg-cyan-50 dark:bg-cyan-950/60' },
  { key: 'food', match: ['an uong', 'do an', 'thuc pham', 'food', 'meal'], color: '#F59E0B', bg: 'bg-amber-50 dark:bg-amber-950/60' },
  { key: 'fuel', match: ['xang', 'do xang', 'nhien lieu', 'fuel', 'gas'], color: '#22C55E', bg: 'bg-green-50 dark:bg-green-950/60' },
  { key: 'parking', match: ['gui xe', 'bai xe', 'parking', 've xe'], color: '#F59E0B', bg: 'bg-amber-50 dark:bg-amber-950/60' },
  { key: 'carwash', match: ['rua xe', 've sinh xe', 'car wash'], color: '#228B22', bg: 'bg-[#EAF6EB] dark:bg-[#1B2A1C]/70' },
  { key: 'repair', match: ['sua chua', 'bao duong', 'thay dau', 'repair', 'maintenance'], color: '#9333EA', bg: 'bg-purple-50 dark:bg-purple-950/60' },
  { key: 'taxi', match: ['taxi', 'grab', 'be ', 'xanh sm', 'di lai', 'di chuyen', 'thue xe', 'transport'], color: '#EC4899', bg: 'bg-pink-50 dark:bg-pink-950/60' },
  { key: 'housing', match: ['nha o', 'thue nha', 'tien nha', 'chung cu', 'can ho', 'housing', 'rent'], color: '#6366F1', bg: 'bg-indigo-50 dark:bg-indigo-950/60' },
  { key: 'bills', match: ['hoa don', 'dien ', 'nuoc ', 'internet', 'wifi', 'cuoc dien thoai', 'tien ich', 'bill', 'utility'], color: '#EAB308', bg: 'bg-yellow-50 dark:bg-yellow-950/60' },
  { key: 'entertainment', match: ['giai tri', 'du lich', 'xem phim', 'game', 'concert', 'travel', 'entertainment'], color: '#8B5CF6', bg: 'bg-violet-50 dark:bg-violet-950/60' },
  { key: 'health', match: ['suc khoe', 'y te', 'kham benh', 'thuoc', 'gym', 'health', 'medical'], color: '#F43F5E', bg: 'bg-rose-50 dark:bg-rose-950/60' },
  { key: 'education', match: ['hoc tap', 'hoc phi', 'sach', 'khoa hoc', 'education', 'study'], color: '#228B22', bg: 'bg-[#EAF6EB] dark:bg-[#1B2A1C]/70' },
  { key: 'family', match: ['gia dinh', 'con cai', 'cho be', 'bo me', 'family', 'kids'], color: '#F97316', bg: 'bg-orange-50 dark:bg-orange-950/60' },
  { key: 'salary', match: ['luong', 'tien luong', 'thu nhap', 'salary', 'income', 'payroll'], color: '#10B981', bg: 'bg-emerald-50 dark:bg-emerald-950/60' },
  { key: 'bonus', match: ['thuong', 'qua tang', 'li xi', 'bieu tang', 'bonus', 'gift'], color: '#F59E0B', bg: 'bg-amber-50 dark:bg-amber-950/60' },
  { key: 'invest', match: ['dau tu', 'co tuc', 'lai suat', 'tiet kiem', 'invest', 'dividend', 'stock'], color: '#0D9488', bg: 'bg-teal-50 dark:bg-teal-950/60' },
  { key: 'transfer', match: ['chuyen tien', 'chuyen khoan', 'transfer'], color: '#228B22', bg: 'bg-[#EAF6EB] dark:bg-[#1B2A1C]/70' },
];

const EMOJI_HINT_TO_KEY = {
  '🛒': 'shopping',
  '🛍️': 'shopping',
  '☕': 'coffee',
  '🧋': 'coffee',
  '🍜': 'breakfast',
  '🍔': 'food',
  '🍽️': 'dining',
  '⛽': 'fuel',
  '🅿️': 'parking',
  '🚗': 'taxi',
  '🚕': 'taxi',
  '🔧': 'repair',
  '🏠': 'housing',
  '⚡': 'bills',
  '🧾': 'bills',
  '🎬': 'entertainment',
  '✈️': 'entertainment',
  '🏥': 'health',
  '💊': 'health',
  '📚': 'education',
  '🎓': 'education',
  '👶': 'family',
  '💰': 'salary',
  '💵': 'salary',
  '🎁': 'bonus',
  '📈': 'invest',
  '🔄': 'transfer',
};

function pickFallbackSwatch(seedText) {
  let hash = 0;
  for (let i = 0; i < seedText.length; i += 1) {
    hash = (hash * 31 + seedText.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_SWATCHES[hash % FALLBACK_SWATCHES.length];
}

export function resolveCategoryVisual(categoryOrInput) {
  const input =
    typeof categoryOrInput === 'string'
      ? { name: categoryOrInput }
      : categoryOrInput || {};

  const rawName = input.name || input.categoryName || '';
  const rawIcon = input.icon || '';
  const norm = normalizeText(`${rawName} ${rawIcon}`);

  for (const rule of KEYWORD_RULES) {
    if (rule.match.some((kw) => norm.includes(kw))) {
      return {
        key: rule.key,
        color: rule.color,
        bg: rule.bg,
        palette: FALLBACK_SWATCHES[0],
        emoji: rawIcon,
      };
    }
  }

  const emojiKey = EMOJI_HINT_TO_KEY[rawIcon.trim()];
  if (emojiKey) {
    const rule = KEYWORD_RULES.find((r) => r.key === emojiKey);
    if (rule) {
      return {
        key: rule.key,
        color: rule.color,
        bg: rule.bg,
        palette: FALLBACK_SWATCHES[0],
        emoji: rawIcon,
      };
    }
  }

  const swatch = pickFallbackSwatch(norm || input.type || 'default');
  return {
    key: 'fallback',
    color: input.color || swatch.accent,
    bg: swatch.bg,
    palette: swatch,
    emoji: rawIcon,
  };
}

const SIZE_CLASSES = {
  xs: 'w-7 h-7 rounded-xl',
  sm: 'w-9 h-9 rounded-xl',
  md: 'w-11 h-11 rounded-2xl',
  lg: 'w-12 h-12 rounded-2xl',
  xl: 'w-14 h-14 rounded-2xl',
};

export function CategoryIcon({
  category,
  size = 'md',
  favorite = false,
  className = '',
  transparent = false,
}) {
  const visual = resolveCategoryVisual(category);
  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;
  const bgClass = transparent ? 'bg-transparent' : visual.bg;

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center select-none transition-transform ${sizeClass} ${bgClass} ${className}`}
    >
      {renderArtwork(visual.key, visual.palette)}
      {favorite && (
        <span
          className="absolute -top-0.5 -right-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-white dark:bg-slate-900 shadow-sm ring-1 ring-green-100 dark:ring-slate-700"
          aria-label="Hay dùng"
        >
          <Star className="h-2.5 w-2.5 fill-[#228B22] text-[#228B22]" />
        </span>
      )}
    </span>
  );
}

export function WalletIcon({ type, size = 'md', className = '' }) {
  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;
  const norm = normalizeText(type);

  let bg = 'bg-[#EAF6EB] dark:bg-[#1B2A1C]/70';
  let svg = (
    <svg viewBox="0 0 40 40" className="w-[70%] h-[70%]" fill="none" aria-hidden="true">
      <rect x="6.5" y="11" width="27" height="18" rx="4" fill="#228B22" />
      <rect x="9.5" y="14" width="21" height="12" rx="2" fill="#4CAF50" />
      <circle cx="20" cy="20" r="4.2" fill="#E0F2FE" />
      <text x="20" y="22.5" textAnchor="middle" fontSize="6.5" fontWeight="bold" fill="#1A6E1A">
        $
      </text>
    </svg>
  );

  if (norm.includes('ngan hang') || norm.includes('bank')) {
    bg = 'bg-indigo-50 dark:bg-indigo-950/60';
    svg = (
      <svg viewBox="0 0 40 40" className="w-[70%] h-[70%]" fill="none" aria-hidden="true">
        <path d="M7 15.5 20 8.5l13 7H7Z" fill="#4F46E5" />
        <rect x="9.5" y="17.5" width="3.5" height="11" rx="1" fill="#818CF8" />
        <rect x="18.2" y="17.5" width="3.5" height="11" rx="1" fill="#818CF8" />
        <rect x="27" y="17.5" width="3.5" height="11" rx="1" fill="#818CF8" />
        <rect x="6.5" y="29" width="27" height="3.5" rx="1.5" fill="#4338CA" />
      </svg>
    );
  } else if (norm.includes('the') || norm.includes('card') || norm.includes('credit')) {
    bg = 'bg-amber-50 dark:bg-amber-950/60';
    svg = (
      <svg viewBox="0 0 40 40" className="w-[70%] h-[70%]" fill="none" aria-hidden="true">
        <rect x="6.5" y="11" width="27" height="18" rx="4" fill="#F59E0B" />
        <rect x="6.5" y="15.5" width="27" height="4" fill="#B45309" />
        <rect x="10.5" y="22" width="7" height="3.5" rx="1" fill="#FEF3C7" />
      </svg>
    );
  } else if (norm.includes('vi dien tu') || norm.includes('momo') || norm.includes('ewallet')) {
    bg = 'bg-pink-50 dark:bg-pink-950/60';
    svg = (
      <svg viewBox="0 0 40 40" className="w-[70%] h-[70%]" fill="none" aria-hidden="true">
        <rect x="11" y="7.5" width="18" height="25" rx="4" fill="#EC4899" />
        <rect x="13.5" y="11" width="13" height="15" rx="2" fill="#FCE7F3" />
        <circle cx="20" cy="29.3" r="1.5" fill="#FCE7F3" />
      </svg>
    );
  } else if (norm.includes('tiet kiem') || norm.includes('saving')) {
    bg = 'bg-emerald-50 dark:bg-emerald-950/60';
    svg = (
      <svg viewBox="0 0 40 40" className="w-[70%] h-[70%]" fill="none" aria-hidden="true">
        <circle cx="20" cy="21" r="10.5" fill="#10B981" />
        <path d="M16.5 11.5h7" stroke="#F59E0B" strokeWidth="3" strokeLinecap="round" />
        <circle cx="20" cy="21" r="5" fill="#D1FAE5" />
      </svg>
    );
  }

  return (
    <span className={`inline-flex shrink-0 items-center justify-center ${sizeClass} ${bg} ${className}`}>
      {svg}
    </span>
  );
}
