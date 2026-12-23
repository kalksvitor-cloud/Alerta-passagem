import { BadgeDollarSign, Baby, Book, Briefcase, Bus, CalendarDays, Car, Coins, CreditCard, Dumbbell, Fuel, Gamepad2, Gift, GraduationCap, HeartPulse, House, PartyPopper, PawPrint, PiggyBank, Plane, Receipt, Repeat, Shield, Shirt, ShoppingBag, ShoppingCart, Smartphone, Sparkles, Tag, Target, Utensils, Wifi, Wrench, type LucideIcon } from 'lucide-react'

export const ICONS: Record<string, LucideIcon> = {
  tag: Tag, utensils: Utensils, 'shopping-cart': ShoppingCart, car: Car, fuel: Fuel, bus: Bus, house: House, 'heart-pulse': HeartPulse, dumbbell: Dumbbell, party: PartyPopper, game: Gamepad2,
  'shopping-bag': ShoppingBag, shirt: Shirt, repeat: Repeat, wifi: Wifi, phone: Smartphone, wrench: Wrench, book: Book, school: GraduationCap, plane: Plane, gift: Gift, pet: PawPrint, baby: Baby,
  briefcase: Briefcase, sparkles: Sparkles, coins: Coins, money: BadgeDollarSign, piggy: PiggyBank, shield: Shield, target: Target, receipt: Receipt, 'credit-card': CreditCard, calendar: CalendarDays,
}
export const CATEGORY_ICONS = ['tag', 'utensils', 'shopping-cart', 'car', 'fuel', 'bus', 'house', 'heart-pulse', 'dumbbell', 'party', 'game', 'shopping-bag', 'shirt', 'repeat', 'wifi', 'phone', 'wrench', 'book', 'plane', 'gift', 'pet', 'baby', 'briefcase', 'sparkles', 'coins', 'piggy']
export const GOAL_ICONS = ['target', 'house', 'car', 'plane', 'shield', 'school', 'gift', 'phone', 'baby', 'piggy']
/** Sugere um ícone de meta pelo nome. */
export const goalIcon = (name: string) => {
  const n = name.toLowerCase()
  return /casa|apart|im[óo]vel|terreno/.test(n) ? 'house' : /carro|moto|ve[íi]culo/.test(n) ? 'car' : /viag|viaj|f[ée]rias/.test(n) ? 'plane' : /reserva|emerg/.test(n) ? 'shield' : /curso|faculdade|estud/.test(n) ? 'school' : /celular|notebook|computador/.test(n) ? 'phone' : 'target'
}
export function IconBadge({ icon, tone = 'sage', size = 40 }: { icon: string; tone?: 'sage' | 'coral'; size?: number }) {
  const I = ICONS[icon] ?? Tag
  return <span aria-hidden className={`grid shrink-0 place-items-center rounded-xl ${tone === 'sage' ? 'bg-sage-50 text-brand' : 'bg-coral-50 text-coral'}`} style={{ width: size, height: size }}><I size={size * 0.48} strokeWidth={1.8} /></span>
}
