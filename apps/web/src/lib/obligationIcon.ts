export type ObligationIcon = 'zap' | 'drop' | 'landmark' | 'building' | 'briefcase'

export function obligationIcon(label: string): ObligationIcon {
  const text = label.toLocaleLowerCase('es-AR')
  if (/luz|electric/.test(text)) return 'zap'
  if (/agua|sanitario|water/.test(text)) return 'drop'
  if (/arba|inmobiliario/.test(text)) return 'landmark'
  if (/abl|municipal|impuesto|tax/.test(text)) return 'building'
  return 'briefcase'
}
