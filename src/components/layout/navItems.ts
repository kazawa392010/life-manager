import { BarChart3, Bot, CalendarDays, Heart, LayoutList, Settings, Sparkles, Sun } from 'lucide-react';

export const NAV_ITEMS = [
  { to: '/', label: 'Hôm nay', icon: Sun, end: true },
  { to: '/tasks', label: 'Công việc', icon: LayoutList, end: false },
  { to: '/goals', label: 'Mục tiêu', icon: Sparkles, end: false },
  { to: '/motivation', label: 'Động lực', icon: Heart, end: false },
  { to: '/assistant', label: 'Trợ lý AI', icon: Bot, end: false },
  { to: '/checkins', label: 'Tổng kết', icon: CalendarDays, end: false },
  { to: '/analytics', label: 'Phân tích', icon: BarChart3, end: false },
  { to: '/settings', label: 'Cài đặt', icon: Settings, end: false },
] as const;
