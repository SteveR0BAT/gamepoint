import {
  Briefcase, CalendarDays, Camera, Car, Coffee, Dumbbell, FileText, GraduationCap, Heart, Home, ListChecks, MapPin,
  Music, Package, Plane, ShoppingBag, Star, Stethoscope, Users, Utensils, Wrench, ClipboardCheck, Scissors, PawPrint,
  type LucideIcon,
} from "lucide-react";

export const ICONS: Record<string, LucideIcon> = {
  briefcase: Briefcase, calendar: CalendarDays, check: ListChecks, users: Users, note: FileText, star: Star,
  pin: MapPin, school: GraduationCap, inspect: ClipboardCheck, home: Home, heart: Heart, coffee: Coffee,
  food: Utensils, gym: Dumbbell, shop: ShoppingBag, health: Stethoscope, plane: Plane, car: Car, camera: Camera,
  music: Music, parcel: Package, tools: Wrench, hair: Scissors, pet: PawPrint,
};

export function Icon({ name, size = 18, className }: { name: string; size?: number; className?: string }) {
  const C = ICONS[name] ?? MapPin;
  return <C size={size} className={className} aria-hidden strokeWidth={2.3} />;
}
