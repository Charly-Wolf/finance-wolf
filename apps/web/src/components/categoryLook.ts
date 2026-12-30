import type { CategoryIcon } from '@finance-wolf/shared'

export type Tone = 'elec' | 'water' | 'city' | 'tax' | 'doc' | 'work' | 'logo'

/** The picker's themes, and each icon's tile colour, as in docs/mockups/categories.html. */
export const iconThemes: Record<string, Partial<Record<CategoryIcon, Tone>>> = {
  home: {
    house: 'work',
    mower: 'doc',
    leaf: 'doc',
    wrench: 'work',
    hammer: 'work',
    paint: 'city',
    sofa: 'city',
    key: 'work',
  },
  utilities: {
    drop: 'water',
    zap: 'elec',
    flame: 'tax',
    wifi: 'water',
    phone: 'city',
    tv: 'city',
    trash: 'work',
  },
  paperwork: {
    building: 'city',
    landmark: 'tax',
    file: 'doc',
    briefcase: 'work',
    receipt: 'tax',
    shield: 'water',
  },
  agencies: {
    arba: 'logo',
    arca: 'logo',
    ezeiza: 'logo',
    monotributo: 'logo',
  },
  transport: {
    plane: 'work',
    car: 'water',
    bus: 'elec',
    fuel: 'tax',
    bike: 'doc',
  },
  health: {
    heart: 'tax',
    pill: 'water',
    cross: 'tax',
  },
  shopping: {
    cart: 'doc',
    utensils: 'elec',
    coffee: 'elec',
    shirt: 'city',
    bag: 'city',
  },
  leisure: {
    sparkle: 'doc',
    gift: 'tax',
    music: 'city',
    paw: 'elec',
    book: 'water',
    dumbbell: 'work',
    wallet: 'work',
    more: 'work',
  },
}

const tones: Partial<Record<string, Tone>> = Object.assign({}, ...Object.values(iconThemes))

/** Icon and tile colour of a stored icon name. */
export function categoryLook(icon: string) {
  const tone = tones[icon]
  return tone
    ? { name: icon as CategoryIcon, tone }
    : { name: 'more' as const, tone: 'work' as const }
}
