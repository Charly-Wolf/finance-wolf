/**
 * Takes the user to the first field with a message, which a screen reader then reads out. The
 * forms turn off the browser's own checks, which did this.
 */
export function focusFirstInvalid(root: HTMLElement | null | undefined): void {
  const field = root?.querySelector<HTMLElement>('[data-invalid]')
  field?.focus({ preventScroll: true })
  // Missing in the test DOM.
  field?.scrollIntoView?.({ block: 'center' })
}
