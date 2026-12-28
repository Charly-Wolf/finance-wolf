const looks = {
  drop: { name: 'drop', tone: 'water' },
  zap: { name: 'zap', tone: 'elec' },
  building: { name: 'building', tone: 'city' },
  landmark: { name: 'landmark', tone: 'tax' },
  wrench: { name: 'wrench', tone: 'work' },
  briefcase: { name: 'briefcase', tone: 'work' },
  plane: { name: 'plane', tone: 'work' },
  sparkle: { name: 'sparkle', tone: 'doc' },
  file: { name: 'file', tone: 'doc' },
  wallet: { name: 'wallet', tone: 'work' },
  more: { name: 'more', tone: 'work' },
} as const

/** Icon and tile colour of a stored icon name, as in docs/mockups/categories.html. */
export function categoryLook(icon: string) {
  return looks[icon as keyof typeof looks] ?? looks.more
}
