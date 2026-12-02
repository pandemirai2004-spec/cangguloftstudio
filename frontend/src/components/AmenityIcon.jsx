import {
  Wifi, Snowflake, Tv, Bath, Laptop, Shirt, Lock, Refrigerator, Sun, Waves, ChefHat,
  Car, Trees, Sparkles, Coffee, Plane, Check, Dumbbell, Utensils, Baby, Flame, Wind,
  CookingPot, ShowerHead, Sofa, Bike, Layers, Maximize, Users, Sailboat, Music, Sunset,
  CalendarDays, House, LayoutGrid, BedDouble, Building2,
} from 'lucide-react'

// Nama ikon disimpan di tabel amenities.icon & di content/site.js (lihat https://lucide.dev/icons)
const ICONS = {
  wifi: Wifi, snowflake: Snowflake, tv: Tv, bath: Bath, laptop: Laptop, shirt: Shirt, lock: Lock,
  refrigerator: Refrigerator, sun: Sun, waves: Waves, 'chef-hat': ChefHat, car: Car, trees: Trees,
  sparkles: Sparkles, coffee: Coffee, plane: Plane, dumbbell: Dumbbell, utensils: Utensils,
  baby: Baby, flame: Flame, wind: Wind, check: Check, 'cooking-pot': CookingPot, 'shower-head': ShowerHead,
  sofa: Sofa, bike: Bike, layers: Layers, maximize: Maximize, users: Users, sailboat: Sailboat,
  music: Music, sunset: Sunset, 'calendar-days': CalendarDays, house: House, 'layout-grid': LayoutGrid,
  'bed-double': BedDouble, 'building-2': Building2,
}

export default function AmenityIcon({ name, className = 'size-4', ...rest }) {
  const Icon = ICONS[name] || Check
  return <Icon className={className} aria-hidden="true" {...rest} />
}

export const ICON_NAMES = Object.keys(ICONS)
